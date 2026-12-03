import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
function load(path, mocks = {}, globals = {}) {
  const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', '__DEV__', 'process', 'Date', code)(name => {
    if (name in mocks) return mocks[name];
    throw Error('Unexpected import ' + name);
  }, module, module.exports, globals.dev ?? false, globals.process ?? process, globals.Date ?? Date);
  return module.exports;
}

test('starter collection is free; known advanced modules require access; invalid IDs never unlock', () => {
  const access = load('lib/performanceAccess.ts');
  for (const id of access.FREE_LAB_MODULES) assert.equal(access.canAccessPerformanceModule('lab', id, false), true);
  for (const id of access.FREE_REASONING_MODULES) assert.equal(access.canAccessPerformanceModule('reasoning', id, false), true);
  for (const [area, ids] of [['lab', ['spatial','inhibition','dual']], ['reasoning',['b','c','expert','construction','visual-advanced']]]) {
    for (const id of ids) {
      assert.equal(access.canAccessPerformanceModule(area,id,false),false);
      assert.equal(access.canAccessPerformanceModule(area,id,true),true);
      assert.equal(access.canAccessPerformanceModule(area,id,false,true),true);
    }
  }
  assert.equal(access.canAccessPerformanceModule('lab','typo',true,true),false);
});

function adsFixture({ dev = false, loaded = true, initialization } = {}) {
  const user = { isPremium: false }, admin = { isAdmin: false };
  const appState = { currentState: 'active' };
  const instances = { interstitial: [], rewarded: [] };
  const failCreate = { interstitial: false, rewarded: false };
  const failLoad = { interstitial: false, rewarded: false };
  let now = 100_000, initialized = 0;
  class Ad {
    constructor(kind) { this.kind = kind; this.listeners = new Map(); this.shown = 0; this.throwOnShow = false; }
    addAdEventListener(event, fn) {
      const set = this.listeners.get(event) ?? new Set(); set.add(fn); this.listeners.set(event,set);
      return () => set.delete(fn);
    }
    emit(event, value) { for (const fn of [...(this.listeners.get(event) ?? [])]) fn(value); }
    load() { if (failLoad[this.kind]) throw Error('native preload failed'); if (loaded) this.emit('loaded'); }
    show() { this.shown++; if (this.throwOnShow) throw Error('native state changed'); return Promise.resolve(); }
  }
  const create = kind => ({ createForAdRequest() {
    if (failCreate[kind]) throw Error('native ad creation failed');
    const ad = new Ad(kind); instances[kind].push(ad); return ad;
  } });
  const sdk = { __esModule: true, default: () => ({ async initialize() { initialized++; if (initialization) await initialization; } }),
    AdEventType: { LOADED:'loaded', CLOSED:'closed', ERROR:'error' }, RewardedAdEventType: { LOADED:'loaded', EARNED_REWARD:'reward' },
    InterstitialAd:create('interstitial'), RewardedAd:create('rewarded') };
  const api = load('lib/ads.native.ts', {
    'react-native': { AppState:appState, Platform: { OS:'ios', select: value => value.ios } },
    'react-native-google-mobile-ads': sdk,
    '../utils/logger': { logger: { warn() {} } },
    '../store/userStore': { useUserStore: { getState: () => user } },
    '../store/adminStore': { useAdminStore: { getState: () => admin } },
  }, { dev, Date: class extends Date { static now() { return now; } }, process: { env: {
    EXPO_PUBLIC_ADMOB_IOS_BANNER_AD_UNIT_ID: 'production-banner', EXPO_PUBLIC_ADMOB_IOS_INTERSTITIAL_AD_UNIT_ID: 'production-interstitial', EXPO_PUBLIC_ADMOB_IOS_REWARDED_AD_UNIT_ID: 'production-rewarded',
  } } });
  return { api,user,admin,appState,instances,failCreate,failLoad,advance: ms => { now += ms; },initializations: () => initialized };
}

test('development builds use test ads even when production IDs are configured', () => {
  const { api } = adsFixture({ dev:true });
  for (const getId of [api.getBannerAdUnitId, api.getInterstitialAdUnitId, api.getRewardedAdUnitId]) assert.match(getId(), /^ca-app-pub-3940256099942544\//);
});
test('late SDK initialization never displays an ad over the next screen', async () => {
  let release;
  const f = adsFixture({ initialization:new Promise(resolve => { release = resolve; }) });
  assert.equal(await f.api.showInterstitialAfterSession(),false);
  const ready = f.api.initializeAds();
  assert.equal(f.initializations(),1);
  release(); await ready;
  assert.equal(f.instances.interstitial[0].shown,0);
});
test('full-screen ads are exclusive, await close, and respect 90 second cooldown', async () => {
  const f=adsFixture(); await f.api.initializeAds();
  let settled=false;
  const shown=f.api.showInterstitialAfterSession().then(v=>{settled=true;return v;});
  await Promise.resolve(); assert.equal(settled,false);
  assert.equal(await f.api.showInterstitialAfterSession(),false);
  assert.equal(await f.api.showRewardedAdForBonus(),false);
  f.instances.interstitial[0].emit('closed'); assert.equal(await shown,true);
  assert.equal(await f.api.showInterstitialAfterSession(),false);
  f.advance(90_000);
  const next=f.api.showInterstitialAfterSession();
  assert.equal(f.instances.interstitial[1].shown,1);
  f.instances.interstitial[1].emit('closed'); assert.equal(await next,true);
});
test('premium/admin changes and background state suppress already preloaded ads', async () => {
  const f=adsFixture(); await f.api.initializeAds();
  f.user.isPremium=true; assert.equal(await f.api.showInterstitialAfterSession(),false);
  f.user.isPremium=false; f.admin.isAdmin=true; assert.equal(await f.api.showInterstitialAfterSession(),false);
  f.admin.isAdmin=false; f.appState.currentState='background'; assert.equal(await f.api.showInterstitialAfterSession(),false);
  assert.equal(f.instances.interstitial[0].shown,0);
});
test('premium and admin startup do not initialize or preload the advertising SDK', async () => {
  const f=adsFixture();
  f.user.isPremium=true; await f.api.initializeAds();
  f.user.isPremium=false; f.admin.isAdmin=true; await f.api.initializeAds();
  assert.equal(f.initializations(),0);
  assert.equal(f.instances.interstitial.length,0);
  assert.equal(f.instances.rewarded.length,0);
});
test('synchronous native show failure releases the ad lock and allows recovery', async () => {
  const f=adsFixture(); await f.api.initializeAds();
  f.instances.interstitial[0].throwOnShow=true;
  assert.equal(await f.api.showInterstitialAfterSession(),false);
  const next=f.api.showInterstitialAfterSession();
  assert.equal(f.instances.interstitial[1].shown,1);
  f.instances.interstitial[1].emit('closed'); assert.equal(await next,true);
});
test('reward is granted only after earned event and close; following interstitial is suppressed', async () => {
  const f=adsFixture(); await f.api.initializeAds();
  const skipped=f.api.showRewardedAdForBonus(); f.instances.rewarded[0].emit('closed'); assert.equal(await skipped,false);
  const earned=f.api.showRewardedAdForBonus(); f.instances.rewarded[1].emit('reward'); f.instances.rewarded[1].emit('closed'); assert.equal(await earned,true);
  assert.equal(await f.api.showInterstitialAfterSession(),false);
});

test('synchronous ad creation and load failures clean up and allow the next preload to recover', async () => {
  for (const kind of ['interstitial','rewarded']) {
    for (const fault of ['failCreate','failLoad']) {
      const f=adsFixture();
      f[fault][kind]=true;
      await assert.doesNotReject(f.api.initializeAds());
      assert.equal(f.api.isAdsReady(),true);
      const failed=f.instances[kind].at(-1);
      if (failed) assert.ok([...failed.listeners.values()].every(set=>set.size===0));
      const other=kind==='interstitial'?'rewarded':'interstitial';
      assert.equal(f.instances[other].length,1,'one preload failure must not block the other format');
      f[fault][kind]=false;
      const show=kind==='interstitial'?f.api.showInterstitialAfterSession:f.api.showRewardedAdForBonus;
      assert.equal(await show(),false,'recovery only preloads; it must not display a late ad');
      const current=f.instances[kind].at(-1);
      const shown=show();
      assert.equal(current.shown,1);
      if (kind==='rewarded') current.emit('reward');
      current.emit('closed');
      assert.equal(await shown,true);
    }
  }
});

test('preload failure on close never strands the presentation promise or full-screen lock', async () => {
  for (const kind of ['interstitial','rewarded']) {
    for (const fault of ['failCreate','failLoad']) {
      const f=adsFixture(); await f.api.initializeAds();
      const show=kind==='interstitial'?f.api.showInterstitialAfterSession:f.api.showRewardedAdForBonus;
      const current=f.instances[kind][0];
      const shown=show();
      if (kind==='rewarded') current.emit('reward');
      f[fault][kind]=true;
      assert.doesNotThrow(()=>current.emit('closed'));
      assert.equal(await shown,true,'completed ad still resolves when its replacement fails');
      assert.ok([...current.listeners.values()].every(set=>set.size===0));
      f[fault][kind]=false;
      f.advance(90_000);
      assert.equal(await show(),false);
      const next=f.instances[kind].at(-1);
      const recovered=show();
      assert.equal(next.shown,1,'full-screen lock must be released after close');
      if (kind==='rewarded') next.emit('reward');
      next.emit('closed');
      assert.equal(await recovered,true);
    }
  }
});

function reportFixture(writer) {
  let owner='guest-1', seq=0;
  const statuses=[], cleanups=[];
  const hook=load('hooks/useSpecialTrainingReport.ts', {
    react: { useRef: current => ({current}), useState: initial => [initial,v=>statuses.push(v)], useCallback: fn=>fn, useEffect: fn=>cleanups.push(fn()) },
    '../store/userStore': { useUserStore: {getState:()=>({userId:owner})} },
    '../lib/trainingReports': { makeTrainingId:()=>`attempt-${++seq}`, saveTrainingReport:writer },
  }).useSpecialTrainingReport('cognitive');
  return {hook,statuses,setOwner:v=>{owner=v;},unmount:()=>cleanups.forEach(fn=>fn?.())};
}
const summary={title:'זיכרון עבודה',total:10,correct:8,skipped:0,score:80,durationMs:35000};
test('failed report saves retry identical frozen result instead of silently discarding it', async () => {
  const calls=[];
  const f=reportFixture(async report=>{calls.push(report);return calls.length>1;});
  f.hook.begin(); assert.equal(await f.hook.save(summary),false);
  assert.equal(f.statuses.at(-1),'error');
  assert.equal(await f.hook.retry(),true);
  assert.deepEqual(calls[0],calls[1]); assert.equal(f.statuses.at(-1),'saved');
  await f.hook.save({...summary,score:0}); assert.equal(calls.length,2);
});
test('repeated report submit shares the pending write; completion does not alter a new attempt', async () => {
  let release, count=0;
  const f=reportFixture(async()=>{count++;return new Promise(resolve=>{release=resolve;});});
  f.hook.begin(); const first=f.hook.save(summary); const second=f.hook.save(summary);
  assert.equal(count,1); f.hook.begin(); release(true);
  assert.equal(await first,true); assert.equal(await second,true); assert.equal(f.statuses.at(-1),'idle');
});
test('report retry cannot cross user identity and unmount prevents late state writes', async () => {
  let release, count=0;
  const f=reportFixture(async()=>{count++;return new Promise(resolve=>{release=resolve;});});
  f.hook.begin(); const pending=f.hook.save(summary); f.unmount(); release(false); await pending;
  assert.equal(f.statuses.at(-1),'saving');
  f.setOwner('other'); assert.equal(await f.hook.retry(),false); assert.equal(count,1);
});
