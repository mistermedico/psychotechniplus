import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = fileURLToPath(new URL('../', import.meta.url));
const compiled = new Map();
const titles = {
  memory: 'זיכרון עבודה', reaction: 'זריזות תגובה', pressure: 'דיוק תחת לחץ',
  switching: 'גמישות מחשבתית', coding: 'קידוד סמלים', sequence: 'השלמת רצפים',
  scanning: 'סריקה חזותית', spatial: 'זיכרון מרחבי', inhibition: 'בקרת קשב', dual: 'קשב מפוצל',
};
const durations = { memory: 35, reaction: 30, pressure: 45, switching: 40, coding: 45, sequence: 45, scanning: 40, spatial: 45, inhibition: 40, dual: 50 };

// Run the actual screen's handlers and effects with deterministic hooks and a
// controllable clock. Native rendering, StoreKit and AdMob remain device tests.
function lab({ premium = true, admin = false, native = false, advanced } = {}) {
  let now = 1000, cursor = 0, dirty = true, tree, live = true, timerId = 0, seed = 42;
  const slots = [], pending = [], layoutPending = [], timers = new Map(), listeners = new Set(), modules = new Map();
  const user = { isPremium: premium, userId:'fixture-owner' }, administrator = { isAdmin: admin };
  const calls = { begins: 0, reports: [], ads: 0, routes: [], alerts: [], afterUnmount: 0 };
  let styles;
  const depsEqual = (a, b) => a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const React = {
    forwardRef: render => props => render(props, null),
    isValidElement: value => Boolean(value && typeof value === 'object' && value.props),
    Children: { toArray: value => [value].flat(Infinity).filter(v => v != null && typeof v !== 'boolean'), map: (value, fn) => [value].flat(Infinity).filter(v => v != null && typeof v !== 'boolean').map(fn) },
    createElement(type, props, ...children) { return { type, props: { ...props, children: children.flat(Infinity) } }; },
    Fragment: 'Fragment',
    useState(initial) {
      const i = cursor++;
      if (!slots[i]) slots[i] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[i].value, value => {
        if (!live) calls.afterUnmount++;
        const next = typeof value === 'function' ? value(slots[i].value) : value;
        if (!Object.is(next, slots[i].value)) { slots[i].value = next; dirty = true; }
      }];
    },
    useRef(value) { const i = cursor++; return slots[i] ?? (slots[i] = { current: value }); },
    useCallback(fn, deps) {
      const i = cursor++;
      if (!slots[i] || !depsEqual(slots[i].deps, deps)) slots[i] = { value: fn, deps };
      return slots[i].value;
    },
    useEffect(effect, deps) {
      const i = cursor++;
      if (!slots[i] || !depsEqual(slots[i].deps, deps)) {
        const previous = slots[i];
        slots[i] = { deps, cleanup: previous?.cleanup };
        pending.push(() => { slots[i].cleanup?.(); slots[i].cleanup = effect(); });
      }
    },
    useLayoutEffect(effect, deps) {
      const i = cursor++;
      if (!slots[i] || !depsEqual(slots[i].deps, deps)) {
        const previous = slots[i];
        slots[i] = { deps, cleanup: previous?.cleanup };
        layoutPending.push(() => { slots[i].cleanup?.(); slots[i].cleanup = effect(); });
      }
    },
  };
  const report = {
    status: 'idle', fail: false,
    begin() { calls.begins++; report.status = 'idle'; },
    async save(value) { calls.reports.push(value); report.status = report.fail ? 'error' : 'saved'; dirty = true; return !report.fail; },
    async retry() { report.status = 'saved'; dirty = true; return true; },
  };
  const appState = { currentState: 'active', addEventListener(_event, cb) { listeners.add(cb); return { remove() { listeners.delete(cb); } }; } };
  const userHook = Object.assign(() => user, { getState: () => user });
  const adminHook = Object.assign(() => administrator, { getState: () => administrator });
  const nativeMocks = {
    Alert: { alert(...args) { calls.alerts.push(args); } }, AppState: appState, Platform: { OS: native ? 'ios' : 'web' }, BackHandler:{addEventListener(){return {remove(){}};}},
    Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View',
    useWindowDimensions: () => ({ width: 320, height: 680 }),
    StyleSheet: { create(value) { styles = value; return value; }, flatten: value => Object.assign({}, ...[value].flat(Infinity).filter(Boolean)) },
  };
  const external = {
    react: React, 'react-native': nativeMocks, 'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ bottom: 0 }) },
    'expo-router': { router: { push(route) { calls.routes.push(route); }, back() { calls.routes.push('back'); } } },
    '@react-navigation/native':{usePreventRemove(){}},
  };
  const local = new Map([
    ['store/userStore.ts', { useUserStore: userHook }], ['store/adminStore.ts', { useAdminStore: adminHook }],
    ['hooks/useSpecialTrainingReport.ts', { useSpecialTrainingReport: () => report }],
    ['utils/haptics.ts', { selectionAsync() {} }],
    ['components/AdBanner.tsx', { AdBanner: 'AdBanner' }],
    ['components/PerformanceAccessCard.tsx', { PerformanceAccessCard: 'PerformanceAccessCard' }],
    ['lib/ads.ts', { async showInterstitialAfterSession() { calls.ads++; } }],
  ].map(([key, value]) => [resolve(root, key), value]));
  if(!advanced)local.set(resolve(root,'components/AdvancedLabGame.tsx'),{AdvancedLabGame:'AdvancedLabGame'});
  const FakeDate = class extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } };
  const fakeMath = Object.create(Math);
  fakeMath.random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 2 ** 32; };
  function schedule(fn, delay, interval = false) { const id = ++timerId; timers.set(id, { fn, at: now + delay, delay, interval }); return id; }
  function load(file) {
    const path = resolve(root, file);
    if (local.has(path)) return local.get(path);
    if (modules.has(path)) return modules.get(path).exports;
    const module = { exports: {} }; modules.set(path, module);
    if (!compiled.has(path)) compiled.set(path, ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText);
    const code = compiled.get(path);
    function req(specifier) {
      if (external[specifier]) return external[specifier];
      if (!specifier.startsWith('.')) return require(specifier);
      const base = resolve(dirname(path), specifier);
      const target = [base + '.ts', base + '.tsx', base].find(p => existsSync(p));
      return load(target);
    }
    new Function('require', 'module', 'exports', 'Date', 'Math', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', code)(req, module, module.exports, FakeDate, fakeMath, (fn, ms) => schedule(fn, ms), id => timers.delete(id), (fn, ms) => schedule(fn, ms, true), id => timers.delete(id));
    return module.exports;
  }
  function expand(node) {
    if (!node || typeof node !== 'object') return node;
    if (typeof node.type === 'function') return expand(node.type(node.props));
    return { ...node, props: { ...node.props, children: (node.props.children ?? []).map(expand) } };
  }
  const Screen = advanced?load('components/AdvancedLabGame.tsx').AdvancedLabGame:load('app/cognitive-lab.tsx').default;
  function flush() {
    let renders = 0;
    while (dirty && live) {
      assert.ok(++renders < 30, 'render loop');
      dirty = false; cursor = 0; tree = expand(Screen(advanced?{game:advanced,onExit(){calls.routes.push('advanced-exit');}}:undefined));
      while (layoutPending.length) layoutPending.shift()();
      while (pending.length) pending.shift()();
    }
  }
  function nodes(predicate, node = tree) {
    if (!node || typeof node !== 'object') return [];
    return [...(predicate(node) ? [node] : []), ...(node.props.children ?? []).flatMap(child => nodes(predicate, child))];
  }
  function text(node) { return typeof node === 'string' || typeof node === 'number' ? String(node).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '') : node?.props?.children?.map(text).join('') ?? ''; }
  const styleHas = (node, key) => [typeof node.props.style === 'function' ? node.props.style({ pressed: false }) : node.props.style].flat(Infinity).includes(styles[key]);
  const styled = key => nodes(node => styleHas(node, key));
  function press(node) { assert.ok(node && !node.props.disabled, 'enabled button exists'); node.props.onPress(); flush(); }
  function button(label) { return nodes(node => node.type === 'Pressable' && text(node) === label)[0]; }
  function pressText(label) { press(button(label)); }
  function open(id) { press(styled('gameCard').find(node => text(node).includes(titles[id]))); }
  function advance(ms) {
    const target = now + ms;
    for (;;) {
      const next = [...timers].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      const [id, timer] = next; now = timer.at;
      if (timer.interval) timer.at += timer.delay; else timers.delete(id);
      timer.fn(); flush();
    }
    now = target; flush();
  }
  function state(value) { appState.currentState = value; for (const callback of listeners) callback(value); flush(); }
  function unmount() { live = false; for (const slot of slots) slot?.cleanup?.(); }
  flush();
  return { calls, report, user, administrator, load, styles, styled, text, nodes, press, button, pressText, open, advance, state, unmount, styleHas, time:()=>now, run:()=>slots.find(s=>s?.current?.rounds)?.current, refresh() { dirty = true; flush(); }, commitAfter(ms) { now += ms; flush(); }, start(id) { open(id); pressText('התחל אימון'); } };
}

function correctReactionCell(f) {
  const cells = f.styled('reactionCell');
  return cells.find(node => cells.filter(other => f.text(other) === f.text(node)).length === 1);
}

for(const game of ['reverse-memory','n-back','go-no-go'])for(const level of [1,2,3,4])test(`new ${game} level ${level}: native handlers complete and persist split metrics; repeats cannot count`,()=>{
 const f=lab({advanced:game,native:true});f.pressText(`רמה ${level}`);f.pressText('התחלת האימון');
 for(let limit=0;!f.run().finished&&limit<35;limit++){
  let r=f.run(),q=r.rounds[r.index];
  if(r.stage==='show')f.advance(q.showMs+80);
  r=f.run();q=r.rounds[r.index];
  if(q.kind==='reverse'){
   for(const v of [...q.values].reverse()){f.advance(110);f.press(q.mode==='positions'?f.styled('cell')[Number(v)]:f.styled('token').find(n=>f.text(n)===v));}
   const submit=f.button('הגשת הרצף');f.press(submit);submit.props.onPress();f.refresh();
  }else{
   if(!q.warmup){
    f.advance(120);
    if(q.kind==='nback'||q.target){const button=f.button(q.kind==='gonogo'?'להגיב':q.target?'כן — תואם':'לא — שונה');f.press(button);button.props.onPress();f.refresh();}
   }
   f.advance(Math.max(0,f.run().deadline-f.time())+80);
  }
 }
 assert.equal(f.run().finished,true);assert.equal(f.calls.reports.length,1);
 const report=f.calls.reports[0];assert.equal(report.cognitiveMetrics.game,game);assert.equal(report.cognitiveMetrics.level,level);assert.equal(report.correct,report.total);assert.equal(report.score,100);
 assert.equal(report.total,game==='reverse-memory'?8:game==='n-back'?27-(level===4?1:level):24);
 assert.equal(f.calls.ads,0);f.advance(99999);assert.equal(f.calls.reports.length,1);
 const previous=f.run().rounds.map(q=>JSON.stringify(q));f.pressText('אימון חדש');f.pressText('התחלת האימון');assert.notDeepEqual(f.run().rounds.map(q=>JSON.stringify(q)),previous);
});
test('new lab access uses latest entitlement and all levels are selectable',()=>{
 for(const game of ['reverse-memory','n-back','go-no-go']){
  const f=lab({advanced:game,premium:false,native:true});f.pressText('רמה 4');f.pressText('התחלת האימון');assert.equal(f.calls.begins,0);assert.equal(f.calls.routes[0].params.module,game);
  f.user.isPremium=true;f.refresh();f.pressText('התחלת האימון');assert.equal(f.run().metrics.level,4);
 }
});
test('new lab pause excludes background time from already accepted response latency and deadline',()=>{
 const f=lab({advanced:'go-no-go',native:true});f.pressText('התחלת האימון');
 while(!f.run().rounds[f.run().index].target)f.advance(2400);
 f.advance(300);f.pressText('להגיב');const r=f.run(),elapsed=r.responseAt-r.stimulusAt,index=r.index;
 f.state('background');f.advance(60000);assert.equal(f.run().index,index);f.state('active');f.pressText('המשך אימון');assert.equal(f.run().responseAt-f.run().stimulusAt,elapsed);
 f.advance(2400);assert.equal(f.run().metrics.responseTimeMsTotal,elapsed);
});
test('new lab rejects stale round taps, saves no switched-account result, and retries report failure',()=>{
 const f=lab({advanced:'n-back',native:true});f.pressText('התחלת האימון');f.advance(2900);
 const old=f.button('כן — תואם');f.advance(2900);const before=f.run().response;old.props.onPress();f.refresh();assert.equal(f.run().response,before);
 f.user.userId='different-owner';f.refresh();assert.equal(f.calls.reports.length,0);assert.ok(f.button('התחלת האימון'));
 const g=lab({advanced:'go-no-go',native:true});g.report.fail=true;g.pressText('התחלת האימון');g.advance(100000);assert.equal(g.calls.reports.length,1);assert.ok(g.button('ניסיון שמירה נוסף'));g.pressText('ניסיון שמירה נוסף');assert.equal(g.calls.reports.length,1);assert.equal(g.report.status,'saved');
});
test('new reverse positions preserve a four-column LTR grid; native background blocks input',()=>{
 const f=lab({advanced:'reverse-memory',native:true});f.pressText('רמה 3');f.pressText('התחלת האימון');assert.equal(f.styled('cell').length,16);assert.equal(f.styles.grid.direction,'ltr');
 f.advance(3300);const cell=f.styled('cell')[0];f.state('background');cell.props.onPress();f.refresh();assert.deepEqual(f.run().response,[]);f.unmount();f.advance(99999);assert.equal(f.calls.afterUnmount,0);
});
test('all three advanced games are reachable from the normal menu and remain premium gated',()=>{
 for(const [id,title] of [['reverse-memory','זיכרון הפוך'],['n-back','N-Back'],['go-no-go','Go/No-Go']]){
  const f=lab();f.press(f.styled('gameCard').find(n=>f.text(n).includes(title)));assert.equal(f.nodes(n=>n.type==='AdvancedLabGame')[0]?.props.game,id);
  const locked=lab({premium:false});locked.press(locked.styled('gameCard').find(n=>locked.text(n).includes(title)));assert.equal(locked.calls.routes[0].params.module,id);assert.equal(locked.nodes(n=>n.type==='AdvancedLabGame').length,0);
 }
});

function assertReactionAverage(f, expected) {
  const summary = f.styled('instructions').map(f.text).find(value => value.startsWith('זמן תגובה ממוצע:'));
  assert.ok(summary?.includes(`${expected} מילישניות`), summary);
}

function answerRound(f, id, correct = true) {
  const yesNo = answer => f.pressText(answer === correct ? 'כן' : 'לא');
  const numberAnswer = answer => f.pressText(String(correct ? answer : f.styled('numberButton').map(node => Number(f.text(node))).find(value => value !== answer)));
  if (id === 'memory') {
    const sequence = f.styled('symbolCard').map(f.text); f.advance(2400);
    if (!correct) sequence[0] = sequence[0] === '●' ? '▲' : '●';
    for (const symbol of sequence) f.pressText(symbol);
  } else if (id === 'spatial') {
    const cells = f.styled('spatialCell');
    const targets = cells.flatMap((node, i) => f.styleHas(node, 'spatialCellActive') ? [i] : []);
    if (!correct) targets[0] = cells.findIndex((_node, index) => !targets.includes(index));
    f.advance(2200);
    for (const i of targets) f.press(f.styled('spatialCell')[i]);
  } else if (id === 'reaction') {
    const cells = f.styled('reactionCell');
    f.press(cells.find(node => (cells.filter(other => f.text(other) === f.text(node)).length === 1) === correct));
  } else if (id === 'pressure') {
    const [expression, shown] = f.text(f.styled('equation')[0]).split(' = ');
    yesNo(Function('return (' + expression.replaceAll('×', '*') + ')')() === Number(shown));
  } else if (id === 'switching') {
    const even = f.text(f.styled('prompt')[0]).includes('זוגי');
    const number = Number(f.text(f.styled('equation')[0]));
    yesNo(even ? number % 2 === 0 : number >= 5);
  } else if (id === 'coding') {
    const target = f.text(f.styled('codingTarget')[0]);
    const index = f.styled('codeKey').findIndex(node => f.text(node).startsWith(target));
    numberAnswer(index + 1);
  } else if (id === 'sequence') {
    const values = f.styled('sequenceNumber').map(node => Number(f.text(node)));
    numberAnswer(values.at(-1) + values[1] - values[0]);
  } else if (id === 'scanning') {
    const target = f.text(f.styled('inlineTarget')[0]);
    numberAnswer(f.styled('scanCell').filter(node => f.text(node) === target).length);
  } else if (id === 'inhibition') {
    const target = f.text(f.styled('colorWord')[0]);
    f.pressText(correct ? target : f.styled('colorButton').map(f.text).find(value => value !== target));
  }
  else {
    const number = Number(f.text(f.styled('equation')[0])), symbol = f.text(f.styled('dualSymbol')[0]);
    yesNo(number >= 5 && ['●', '■', '▲'].includes(symbol));
  }
}

for (const id of Object.keys(titles)) test(`real lab ${id}: correct scoring, expiry, save once and no active ads`, () => {
  const f = lab(); f.start(id);
  assert.equal(f.nodes(n => n.type === 'AdBanner').length, 0);
  answerRound(f, id);
  f.advance(durations[id] * 1000);
  assert.equal(f.calls.reports.length, 1);
  assert.equal(f.calls.reports[0].total, 1);
  assert.equal(f.calls.reports[0].correct, 1);
  assert.equal(f.calls.reports[0].durationMs, durations[id] * 1000);
  f.advance(5000);
  assert.equal(f.calls.reports.length, 1);
  assert.equal(f.calls.ads, 0, 'premium has no interstitial');
});

for (const id of Object.keys(titles)) test(`real lab ${id}: incorrect answer counts an attempt without credit`, () => {
  const f = lab(); f.start(id); answerRound(f, id, false); f.advance(durations[id] * 1000);
  assert.equal(f.calls.reports.length, 1);
  assert.equal(f.calls.reports[0].total, 1);
  assert.equal(f.calls.reports[0].correct, 0);
  assert.equal(f.calls.reports[0].score, 0);
});

test('repeated start only begins once; a new attempt resets the previous result', () => {
  const f = lab(); f.open('reaction'); const start = f.button('התחל אימון');
  start.props.onPress(); start.props.onPress(); f.refresh();
  assert.equal(f.calls.begins, 1);
  answerRound(f, 'reaction'); f.advance(30000); f.pressText('נסה שוב'); f.advance(30000);
  assert.equal(f.calls.begins, 2); assert.equal(f.calls.reports.length, 2);
  assert.equal(f.calls.reports[1].total, 0); assert.equal(f.calls.reports[1].score, null);
});

test('actual menus retain all seven free games; start rechecks current entitlement; admin is allowed', () => {
  for (const id of Object.keys(titles)) {
    const f = lab({ premium: false }); f.open(id);
    const free = ['memory', 'reaction', 'pressure', 'switching', 'coding', 'scanning', 'sequence'].includes(id);
    assert.equal(Boolean(f.button('התחל אימון')), free, id);
    if (!free) assert.deepEqual(f.calls.routes[0], { pathname: '/performance-plan', params: { area: 'lab', module: id } });
  }
  const f = lab(); f.open('dual'); const staleStart = f.button('התחל אימון');
  f.user.isPremium = false; f.press(staleStart);
  assert.equal(f.calls.begins, 0); assert.equal(f.calls.routes[0].pathname, '/performance-plan');
  const admin = lab({ premium: false, admin: true }); admin.start('dual'); admin.advance(50000);
  assert.equal(admin.calls.reports.length, 1); assert.equal(admin.calls.ads, 0);
});

test('memorization pauses in background, remains hidden on return, and resumes its remaining reveal time', () => {
  const f = lab({ premium: false }); f.start('memory'); f.advance(1000);
  const original = f.styled('symbolCard').map(f.text);
  f.state('inactive'); f.state('background'); f.advance(60000); f.state('active');
  assert.ok(f.button('המשך אימון')); assert.equal(f.styled('symbolCard').length, 0);
  assert.equal(f.calls.reports.length, 0); assert.equal(f.calls.ads, 0);
  f.pressText('המשך אימון'); assert.deepEqual(f.styled('symbolCard').map(f.text), original);
  f.advance(1399); assert.equal(f.styled('symbolButton').length, 0);
  f.advance(1); for (const symbol of original) f.pressText(symbol);
  f.advance(32600);
  assert.equal(f.calls.reports.length, 1); assert.equal(f.calls.reports[0].durationMs, 35000);
  assert.equal(f.calls.reports[0].correct, 1); assert.equal(f.calls.ads, 1);
});

test('repeated taps cannot count a single-answer round twice; pause and deadline reject stale handlers', () => {
  const f = lab({ premium: false }); f.start('reaction');
  const cell = f.styled('reactionCell')[0];
  cell.props.onPress(); cell.props.onPress(); f.refresh();
  f.state('background'); f.advance(10000); cell.props.onPress(); f.state('active');
  f.pressText('המשך אימון'); f.advance(30000); cell.props.onPress(); f.refresh();
  assert.equal(f.calls.reports[0].total, 1); assert.equal(f.calls.reports.length, 1);
  assert.equal(f.calls.ads, 1);
});

test('reaction accepts the next visible board within 120ms and rejects duplicate/stale events from each consumed board', () => {
  const f = lab(); f.start('reaction'); f.advance(80);
  const first = correctReactionCell(f);
  first.props.onPress(); first.props.onPress(); f.refresh();
  first.props.onPress(); // Already committed a different board.
  f.advance(60);
  const second = correctReactionCell(f);
  second.props.onPress(); second.props.onPress(); f.refresh();
  f.advance(200); first.props.onPress(); second.props.onPress(); f.refresh();
  f.advance(30000);
  assert.equal(f.calls.reports[0].total, 2);
  assert.equal(f.calls.reports[0].correct, 2);
  assertReactionAverage(f, 70);
});

test('reaction timing starts at each board commit, excluding queued render delay on initial and following boards', () => {
  const f = lab(); f.open('reaction');
  f.button('התחל אימון').props.onPress(); f.commitAfter(40);
  f.advance(80); correctReactionCell(f).props.onPress(); f.commitAfter(40);
  f.advance(60); f.press(correctReactionCell(f)); f.advance(30000);
  assert.equal(f.calls.reports[0].total, 2);
  assert.equal(f.calls.reports[0].correct, 2);
  assertReactionAverage(f, 70);
});

test('reaction pause preserves active elapsed time on the same board without adding background duration', () => {
  const f = lab(); f.start('reaction'); f.advance(80); f.press(correctReactionCell(f));
  f.advance(40); f.state('background'); f.advance(10000); f.state('active');
  f.pressText('המשך אימון'); f.advance(20); f.press(correctReactionCell(f));
  f.advance(30000);
  assert.equal(f.calls.reports[0].total, 2);
  assert.equal(f.calls.reports[0].durationMs, 30000);
  assertReactionAverage(f, 70);
});

test('spatial duplicate selection counts once and preserves a four-column LTR board at narrow widths', () => {
  const f = lab(); f.start('spatial');
  const targets = f.styled('spatialCell').flatMap((node, i) => f.styleHas(node, 'spatialCellActive') ? [i] : []);
  f.advance(2200); f.press(f.styled('spatialCell')[targets[0]]); f.press(f.styled('spatialCell')[targets[0]]);
  for (const i of targets.slice(1)) f.press(f.styled('spatialCell')[i]);
  f.advance(45000); assert.equal(f.calls.reports[0].total, 1); assert.equal(f.calls.reports[0].correct, 1);
  assert.equal(f.styles.spatialGrid.direction, 'ltr'); assert.equal(f.styles.spatialGrid.columnGap ?? f.styles.spatialGrid.gap ?? 0, 0);
  assert.ok(4 * parseFloat(f.styles.spatialCell.width) <= 100);
});

test('unmount cancels countdown/reveal/unlock and stale callbacks cannot save or set state', () => {
  for (const id of ['memory', 'reaction']) {
    const f = lab(); f.start(id);
    const stale = f.styled('reactionCell')[0]; if (stale) f.press(stale);
    f.unmount(); f.advance(120000); stale?.props.onPress();
    assert.equal(f.calls.reports.length, 0); assert.equal(f.calls.afterUnmount, 0);
  }
});

test('a pending leave confirmation cannot discard a result after the timer expires', () => {
  const f = lab({ native: true }); f.start('reaction');
  f.press(f.nodes(n => n.props.accessibilityLabel === 'חזרה')[0]);
  const leave = f.calls.alerts[0][2].find(button => button.style === 'destructive');
  f.advance(30000); leave.onPress(); f.refresh();
  assert.ok(f.button('נסה שוב')); assert.equal(f.calls.reports.length, 1);
});

test('save failure is visible with retry and Hebrew instructions stay RTL while boards remain LTR', () => {
  const f = lab(); f.report.fail = true; f.start('sequence'); f.advance(45000);
  assert.ok(f.button('נסה לשמור שוב')); f.pressText('נסה לשמור שוב');
  assert.equal(f.button('נסה לשמור שוב'), undefined);
  for (const key of ['lead', 'heroBody', 'instructions', 'prompt', 'sequenceRule']) {
    assert.equal(f.styles[key].textAlign, 'right', key); assert.equal(f.styles[key].writingDirection, 'rtl', key);
  }
  for (const key of ['sequence', 'sequenceQuestion', 'reactionGrid', 'spatialGrid', 'scanGrid', 'codeLegend']) {
    assert.equal(f.styles[key].direction, 'ltr', key); assert.equal(f.styles[key].flexDirection, 'row', key);
  }
});

test('reaction, inhibition and dual generators retain correct answers for seeded and boundary RNGs', () => {
  const f = lab(); const g = f.load('data/cognitiveGenerators.ts');
  let seed = 1234;
  const seeded = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (const rng of [seeded, () => 0, () => 1, () => -1, () => NaN]) for (let i = 0; i < 200; i++) {
    const r = g.generateReaction(rng), symbol = r.cells[r.oddIndex];
    assert.equal(r.cells.length, 9); assert.equal(r.cells.filter(value => value === symbol).length, 1);
    const inhibition = g.generateInhibition(rng);
    assert.ok(g.LAB_COLORS.includes(inhibition.word)); assert.ok(g.LAB_COLORS.includes(inhibition.ink));
    const dual = g.generateDual(rng);
    assert.equal(dual.correct, dual.number >= 5 && ['●', '■', '▲'].includes(dual.symbol));
  }
});
