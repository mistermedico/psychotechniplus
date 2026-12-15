import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), ts = require('typescript');
function load(path, mocks = {}, globals = {}) {
  const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', ...Object.keys(globals), code)(name => {
    if (name in mocks) return mocks[name];
    throw Error('Unexpected import ' + name);
  }, module, module.exports, ...Object.values(globals));
  return module.exports;
}
const rules = load('supabase/functions/_shared/purchaseEntitlements.ts');
const ready = load('supabase/functions/_shared/purchaseReadiness.ts', { './purchaseEntitlements.ts': rules });
const catalog = load('lib/iqPurchaseCatalog.ts');
const now = Date.parse('2026-12-07T12:00:00Z');
const entitlement = (product, extra = {}) => ({ product_identifier: product, purchase_date: '2026-12-01T12:00:00Z', expires_date: null, ...extra });
const payload = entitlements => ({ subscriber: { entitlements } });
const grants = value => rules.parseVerifiedGrants(value, now);
const active = value => grants(value).filter(g => g.active).map(g => g.entitlement_key);
const info = (userId = 'alice', ownedTests = [], extra = {}) => ({ userId, ownedTests, isPremium: false, purchasableTests: ['logic', 'sequences', 'spatial'], ...extra });
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return { promise, resolve, reject }; };

test('individual ownership grants only the matching IQ test, never premium', () => {
  assert.deepEqual(active(payload({ iq_logic: entitlement(catalog.IQ_PRODUCT_IDS.logic) })), ['iq_logic']);
  assert.deepEqual(active(payload({ premium: entitlement(catalog.IQ_PRODUCT_IDS.logic), iq_spatial: entitlement(catalog.IQ_PRODUCT_IDS.logic) })), []);
});
test('historical non-consumable purchases without current entitlement never grant', () => {
  assert.deepEqual(active({ subscriber: { entitlements: {}, non_subscriptions: { [catalog.IQ_PRODUCT_IDS.logic]: [{ purchase_date: '2026-12-01' }], 'com.psychotechniplus.premium.lifetime': [{}] } } }), []);
});
test('refund/revocation, invalid dates, expired grants and null-expiry subscriptions are rejected', () => {
  for (const extra of [{refunded_at:'2026-12-06'}, {revoked_at:'2026-12-06'}, {purchase_date:'bad'}, {purchase_date:'2027-01-01'}, {expires_date:undefined}, {expires_date:'2026-12-06'}, {expires_date:'bad'}]) {
    assert.deepEqual(active(payload({ iq_logic: entitlement(catalog.IQ_PRODUCT_IDS.logic, extra) })), []);
  }
  assert.deepEqual(active(payload({ premium: entitlement('com.psychotechniplus.premium.monthly') })), []);
});
test('premium lifetime and active billing grace work; revoked rows explicitly replace old grants', () => {
  assert.deepEqual(active(payload({ premium: entitlement('com.psychotechniplus.premium.lifetime') })), ['premium']);
  assert.deepEqual(active(payload({ premium: entitlement('com.psychotechniplus.premium.monthly', {expires_date:'2026-12-06',grace_period_expires_date:'2026-12-08'}) })), ['premium']);
  const revoked = grants(payload({}));
  assert.equal(revoked.length,4); assert.ok(revoked.every(g=>g.active===false && g.product_id===null));
  assert.throws(()=>grants({subscriber:{}}),/Malformed/);
});
test('readiness requires one exact product mapped exclusively to its matching IQ entitlement', () => {
  const entry = { product_identifier: catalog.IQ_PRODUCT_IDS.logic, entitlements: ['iq_logic'] };
  assert.deepEqual(ready.configuredIQTests({product_entitlement_mapping:{logic:entry}}),['logic']);
  for (const entitlements of [[],['iq_spatial'],['iq_logic','premium'],['iq_logic','iq_spatial'],['iq_logic','iq_logic'],null]) {
    assert.deepEqual(ready.configuredIQTests({product_entitlement_mapping:{logic:{...entry,entitlements}}}),[]);
  }
  assert.deepEqual(ready.configuredIQTests({product_entitlement_mapping:{a:entry,b:entry}}),[]);
  for (const value of [null,{}, {product_entitlement_mapping:[]}]) assert.deepEqual(ready.configuredIQTests(value),[]);
});

function nativeFixture() {
  let currentUser = 'alice', verified = info(), calls = 0, restores = 0;
  let products = [{identifier:catalog.IQ_PRODUCT_IDS.logic,price:49.9,priceString:'₪49.90',currencyCode:'ILS'}];
  const sdk = { getAppUserID:async()=>currentUser, getProducts:async()=>products, PRODUCT_CATEGORY:{NON_SUBSCRIPTION:'NON_SUBSCRIPTION'}, purchaseStoreProduct:async product=>{calls++; assert.equal(product.identifier,catalog.IQ_PRODUCT_IDS.logic); verified=info(currentUser,['logic']);}, restorePurchases:async()=>{restores++;} };
  const api = load('lib/iqPurchases.ts', {
    'react-native':{Platform:{OS:'ios'}}, 'react-native-purchases':{__esModule:true,default:sdk},
    './purchases':{initializePurchases:async()=>{},canSyncPremiumWithPurchases:()=>true,withVerifiedPurchaseIdentity:async fn=>fn()},
    './supabase':{supabase:{auth:{getSession:async()=>({data:{session:{user:{id:currentUser}}}})},functions:{invoke:async()=>({data:{...verified,verified:true}})}}},
    './iqPurchaseCatalog':catalog,
    './appleIQStore':{hasAppleIQStore:()=>false},
  });
  return {api,sdk,get calls(){return calls;},get restores(){return restores;},set verified(v){verified=v;},set products(v){products=v;},set user(v){currentUser=v;}};
}
test('native purchase does not charge an unconfigured product, even if StoreKit lists it', async()=>{
  const f=nativeFixture(); f.verified=info('alice',[],{purchasableTests:[]});
  await assert.rejects(f.api.buyIQTest('alice','logic'),/לא בוצע חיוב/); assert.equal(f.calls,0);
});
test('native purchase uses exact StoreKit product and verifies resulting server ownership',async()=>{
  const f=nativeFixture(); const result=await f.api.buyIQTest('alice','logic');
  assert.deepEqual(result.ownedTests,['logic']); assert.equal(result.isPremium,false); assert.equal(f.calls,1);
});
test('already owned/premium never charges; mismatched user and invalid store pricing never charge',async()=>{
  const f=nativeFixture(); f.verified=info('alice',['logic']); await f.api.buyIQTest('alice','logic'); assert.equal(f.calls,0);
  f.verified=info('alice',[],{isPremium:true}); await f.api.buyIQTest('alice','logic'); assert.equal(f.calls,0);
  f.verified=info(); f.products=[{identifier:catalog.IQ_PRODUCT_IDS.spatial,price:69.9,priceString:'₪69.90',currencyCode:'ILS'}];
  await assert.rejects(f.api.buyIQTest('alice','logic')); assert.equal(f.calls,0);
  f.products=[{identifier:catalog.IQ_PRODUCT_IDS.logic,price:9.9,priceString:'₪9.90',currencyCode:'ILS'}];
  await assert.rejects(f.api.buyIQTest('alice','logic')); assert.equal(f.calls,0);
  f.user='bob'; await assert.rejects(f.api.buyIQTest('alice','logic')); assert.equal(f.calls,0);
});
test('restore works when catalog is unconfigured and never initiates purchase',async()=>{
  const f=nativeFixture(); f.verified=info('alice',['logic'],{purchasableTests:[]});
  const result=await f.api.restoreIQTests('alice'); assert.deepEqual(result.ownedTests,['logic']); assert.equal(f.restores,1); assert.equal(f.calls,0);
});

function storeFixture(overrides={}) {
  let user={userId:'alice',isGuest:false,isPremium:false,setPremium(value){user={...user,isPremium:value};}}, listeners=[];
  const userStore={getState:()=>user,subscribe:fn=>{listeners.push(fn);return()=>{};}};
  const service={fetchIQProducts:async()=>({}),refreshVerifiedIQEntitlements:async()=>info(),buyIQTest:async()=>info('alice',['logic']),restoreIQTests:async()=>info('alice',['logic']),...overrides};
  const events=[];
  const store=load('store/iqPurchaseStore.ts',{'zustand':require('zustand'),'../lib/premiumFunnel':{createFunnelJourney:()=> 'purchase_fixture',reportPurchaseOutcome:async event=>{events.push(event);}},'../lib/iqPurchases':service,'../lib/purchaseOperation':load('lib/purchaseOperation.ts'),'../lib/appleIQStore':{setAppleIQOwner:async()=>{},observeAppleIQChanges:()=>()=>{}},'../lib/iqPurchaseCatalog':catalog,'./userStore':{useUserStore:userStore}}).useIQPurchaseStore;
  return{store,service,events,get user(){return user;},switchUser(id){const old=user;user={...user,userId:id,isGuest:!id,isPremium:false};listeners.forEach(fn=>fn(user,old));}};
}
test('store account switch immediately clears ownership and rejects old async response',async()=>{
  const pending=deferred(), f=storeFixture({refreshVerifiedIQEntitlements:()=>pending.promise});
  f.store.setState({ownerId:'alice',ownedTests:['logic'],purchasableTests:['logic']});
  const run=f.store.getState().refreshEntitlements();f.switchUser('bob');
  assert.deepEqual(f.store.getState().ownedTests,[]); assert.deepEqual(f.store.getState().purchasableTests,[]);assert.equal(f.store.getState().ownerId,null);
  pending.resolve(info('alice',['logic']));await run;assert.deepEqual(f.store.getState().ownedTests,[]);assert.equal(f.user.isPremium,false);
});

test('IQ purchase and restoration report the same real transaction for server deduplication without PII',async()=>{
 const owned=info('alice',['logic'],{premiumVerified:false,transactions:[{productId:catalog.IQ_PRODUCT_IDS.logic,transactionId:'12345',provider:'apple_storekit2',sandbox:true}]});
 const f=storeFixture({buyIQTest:async()=>owned,restoreIQTests:async()=>owned});await f.store.getState().purchase('logic');await f.store.getState().restore();
 await new Promise(resolve=>setImmediate(resolve));assert.equal(f.events.length,2);assert.deepEqual(f.events.map(e=>e.action),['purchase','restore']);
 for(const event of f.events){assert.equal(event.evidence.transactionId,'12345');assert.equal(event.evidence.sandbox,true);assert.equal(event.productId,catalog.IQ_PRODUCT_IDS.logic);assert.equal(event.customerInfo,undefined);assert.equal(event.email,undefined);}
 assert.equal(f.events[0].operationId,'purchase_fixture');assert.equal(f.events[1].operationId,'purchase_fixture_logic');
});

test('one multi-product restore uses separate queued records with a shared action prefix',async()=>{
 const f=storeFixture({restoreIQTests:async()=>info('alice',['logic','sequences','spatial'])});await f.store.getState().restore();await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(f.events.map(e=>e.operationId),['purchase_fixture_logic','purchase_fixture_sequences','purchase_fixture_spatial']);assert.equal(new Set(f.events.map(e=>e.operationId)).size,3);
});
test('successful restoration grants one test without global premium; refunded refresh removes it',async()=>{
  const f=storeFixture();assert.equal((await f.store.getState().restore()).success,true);
  assert.deepEqual(f.store.getState().ownedTests,['logic']);assert.equal(f.user.isPremium,false);
  await f.store.getState().refreshEntitlements();assert.deepEqual(f.store.getState().ownedTests,[]);
});

test('native IQ refresh and restore preserve existing premium; premium users cannot be charged for IQ',async()=>{
  let charged=0;const f=storeFixture({refreshVerifiedIQEntitlements:async()=>info('alice',[],{premiumVerified:false}),restoreIQTests:async()=>info('alice',['logic'],{premiumVerified:false}),buyIQTest:async()=>{charged++;return info();}});
  f.user.setPremium(true);await f.store.getState().refreshEntitlements();assert.equal(f.user.isPremium,true);
  const restored=await f.store.getState().restore();assert.equal(restored.isPremium,true);assert.equal(f.user.isPremium,true);
  assert.equal((await f.store.getState().purchase('spatial')).success,true);assert.equal(charged,0);
});

test('native ownership conflict never charges and explains original-account restoration',async()=>{
  let charged=0;const f=storeFixture({refreshVerifiedIQEntitlements:async()=>info('alice',[],{premiumVerified:false,blockedTests:['logic'],purchasableTests:[]}),buyIQTest:async()=>{charged++;return info();}});
  const result=await f.store.getState().purchase('logic');assert.equal(result.success,false);assert.match(result.error,/חשבון אחר/);assert.equal(charged,0);
});

test('cancelled Apple restore settles quietly and preserves existing access',async()=>{
  const f=storeFixture({restoreIQTests:async()=>{throw {userCancelled:true};}});
  f.user.setPremium(true);f.store.setState({ownerId:'alice',ownedTests:['logic']});
  assert.deepEqual(await f.store.getState().restore(),{success:false,cancelled:true,ownedTests:[],isPremium:true});
  assert.equal(f.store.getState().error,null);assert.deepEqual(f.store.getState().ownedTests,['logic']);assert.equal(f.store.getState().isRestoring,false);
});

test('refund update arriving during a purchase is refreshed after the purchase settles',async()=>{
  const pending=deferred();let current=info();const f=storeFixture({refreshVerifiedIQEntitlements:async()=>current,buyIQTest:()=>pending.promise});
  const purchase=f.store.getState().purchase('logic');await new Promise(resolve=>setImmediate(resolve));
  await f.store.getState().refreshEntitlements();current=info();pending.resolve(info('alice',['logic']));await purchase;
  await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(f.store.getState().ownedTests,[]);
});
test('purchase invalidates older in-flight refresh so stale empty result cannot erase new ownership',async()=>{
  const old=deferred();let count=0;const f=storeFixture({refreshVerifiedIQEntitlements:()=>++count===1?old.promise:Promise.resolve(info())});
  const refresh=f.store.getState().refreshEntitlements();assert.equal((await f.store.getState().purchase('logic')).success,true);
  old.resolve(info());await refresh;assert.deepEqual(f.store.getState().ownedTests,['logic']);
});
test('failures settle in state; duplicate calls do not charge twice; cancellation stays quiet',async()=>{
  const pending=deferred();let calls=0;const f=storeFixture({buyIQTest:async()=>{calls++;return pending.promise;}});
  const first=f.store.getState().purchase('logic');await new Promise(resolve=>setImmediate(resolve));
  assert.equal((await f.store.getState().purchase('logic')).success,false);assert.equal(calls,1);
  pending.reject({userCancelled:true});assert.deepEqual(await first,{success:false,cancelled:true});assert.equal(f.store.getState().error,null);
  f.service.restoreIQTests=async()=>{throw Error('offline');};assert.equal((await f.store.getState().restore()).success,false);assert.equal(f.store.getState().error,'offline');assert.equal(f.store.getState().isRestoring,false);
});
test('missing readiness blocks charge at store boundary and refresh failure clears stale test grants',async()=>{
  let charged=0;const f=storeFixture({refreshVerifiedIQEntitlements:async()=>info('alice',[],{purchasableTests:[]}),buyIQTest:async()=>{charged++;return info('alice',['logic']);}});
  assert.equal((await f.store.getState().purchase('logic')).success,false);assert.equal(charged,0);
  f.store.setState({ownedTests:['logic']});f.service.refreshVerifiedIQEntitlements=async()=>{throw Error('offline');};
  await f.store.getState().refreshEntitlements();assert.deepEqual(f.store.getState().ownedTests,[]);
});

function handlerFixture(options={}) {
  const requests=[],writes=[];
  const createClient=(_url,key)=>key==='anon'?{auth:{getUser:async()=>({data:{user:options.user===undefined?{id:'alice'}:options.user},error:null})}}:{from:table=>{
    if(table==='purchase_entitlements')return{upsert:async rows=>{writes.push(rows);return{error:options.writeFailure?{}:null};}};
    assert.equal(table,'user_profiles');return{select:()=>({eq:()=>({maybeSingle:async()=>({data:{is_premium:options.manualPremium??false},error:null})})})};
  }};
  const handler=load('supabase/functions/_shared/verifiedPurchaseHandler.ts',{
    'https://esm.sh/@supabase/supabase-js@2.105.4':{createClient},'./purchaseEntitlements.ts':rules,'./purchaseReadiness.ts':ready,'./revenuecatProject.ts':{PINNED_REVENUECAT_IOS_KEY:'appl_expected_project'},
  },{Deno:{env:{get:key=>({SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service'}[key])}},fetch:async(url,config)=>{
    requests.push({url,authorization:config.headers.Authorization});
    if(url.includes('product_entitlement_mapping')){
      if(options.catalogFailure)throw Error('catalog down');
      return Response.json(options.mapping??{product_entitlement_mapping:{logic:{product_identifier:catalog.IQ_PRODUCT_IDS.logic,entitlements:['iq_logic']}}});
    }
    if(options.storeFailure)return new Response('',{status:503});
    return Response.json(options.payload??payload({iq_logic:entitlement(catalog.IQ_PRODUCT_IDS.logic)}));
  }}).verifiedPurchaseHandler;
  const invoke=(headers={Authorization:'Bearer valid'},body={})=>handler(new Request('https://example.test',{method:'POST',headers,body:JSON.stringify(body)}));
  return{invoke,requests,writes};
}
test('server requires real authenticated user and rejects anonymous accounts before store or database writes',async()=>{
  for(const options of [{user:null},{user:{id:'anon',is_anonymous:true}}]){
    const f=handlerFixture(options);assert.equal((await f.invoke()).status,401);assert.equal(f.writes.length,0);assert.equal(f.requests.length,0);
  }
  const f=handlerFixture();assert.equal((await f.invoke({})).status,401);
});
test('server ignores client key/user/premium claims and persists exact current grants under authenticated owner',async()=>{
  const f=handlerFixture();const response=await f.invoke(undefined,{userId:'bob',apiKey:'appl_attacker',isPremium:true});const data=await response.json();
  assert.equal(response.status,200);assert.equal(data.userId,'alice');assert.equal(data.isPremium,false);assert.deepEqual(data.ownedTests,['logic']);assert.deepEqual(data.purchasableTests,['logic']);
  assert.ok(f.requests.every(x=>x.authorization==='Bearer appl_expected_project'));assert.ok(f.requests[0].url.endsWith('/alice'));
  assert.equal(f.writes[0].length,4);assert.ok(f.writes[0].every(x=>x.user_id==='alice'));assert.equal(f.writes[0].find(x=>x.entitlement_key==='premium').active,false);
});
test('server restores ownership with catalog failure, but never marks a new charge ready',async()=>{
  const f=handlerFixture({catalogFailure:true});const response=await f.invoke();const data=await response.json();
  assert.equal(response.status,200);assert.deepEqual(data.ownedTests,['logic']);assert.deepEqual(data.purchasableTests,[]);
});
test('server fails closed on verification/persistence failure without claiming verified ownership',async()=>{
  for(const options of [{storeFailure:true},{writeFailure:true},{payload:{subscriber:{}}}]){
    const f=handlerFixture(options), response=await f.invoke();assert.ok(response.status>=500);assert.equal((await response.json()).verified,undefined);
    if(!options.writeFailure)assert.equal(f.writes.length,0);
  }
});
test('server clears refunded ownership while preserving separate legacy/manual premium grant',async()=>{
  const f=handlerFixture({payload:payload({}),manualPremium:true});const data=await(await f.invoke()).json();
  assert.deepEqual(data.ownedTests,[]);assert.equal(data.isPremium,true);assert.ok(f.writes[0].every(x=>x.active===false));
});

function premiumFixture(customerInfo) {
  let user='alice', loginAttempts=0, failLogin=false;
  const sdk={setLogLevel(){},configure(config){user=config.appUserID??user;},addCustomerInfoUpdateListener(){},getAppUserID:async()=>user,getCustomerInfo:async()=>customerInfo,logIn:async id=>{loginAttempts++;if(failLogin)throw Error('login failed');user=id;return{customerInfo};}};
  const api=load('lib/purchases.ts',{'react-native':{Platform:{OS:'ios'}},'react-native-purchases':{__esModule:true,default:sdk,LOG_LEVEL:{ERROR:0,VERBOSE:1}},'react-native-purchases-ui':{__esModule:true,default:{},PAYWALL_RESULT:{}},'./supabase':{supabase:{functions:{invoke:async()=>({data:{isPremium:false}})}}},'./purchaseOperation':load('lib/purchaseOperation.ts')},{__DEV__:false,process:{env:{EXPO_PUBLIC_REVENUECAT_IOS_API_KEY:'appl_fixture'}}});
  return{api,get loginAttempts(){return loginAttempts;},set failLogin(v){failLogin=v;}};
}
test('shared premium detector rejects an IQ product accidentally attached to premium entitlement',async()=>{
  const f=premiumFixture({entitlements:{active:{'psychotechniplus Pro':{productIdentifier:catalog.IQ_PRODUCT_IDS.logic}}},activeSubscriptions:[],allPurchasedProductIdentifiers:['com.psychotechniplus.premium.lifetime']});
  assert.equal(await f.api.checkPremiumStatus(),false);
  const premium=premiumFixture({entitlements:{active:{'psychotechniplus Pro':{productIdentifier:'com.psychotechniplus.premium.lifetime'}}},activeSubscriptions:[]});
  assert.equal(await premium.api.checkPremiumStatus(),true);
});
test('failed RevenueCat identity switch is retryable and never marks unsuccessful login as current',async()=>{
  const f=premiumFixture({entitlements:{active:{}},activeSubscriptions:[]});
  await f.api.initializePurchases('alice');f.failLogin=true;await assert.rejects(f.api.initializePurchases('bob'),/login failed/);
  f.failLogin=false;await f.api.initializePurchases('bob');await f.api.initializePurchases('bob');assert.equal(f.loginAttempts,2);
});
