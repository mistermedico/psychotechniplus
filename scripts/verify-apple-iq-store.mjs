import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(path,mocks={}){const code=ts.transpileModule(readFileSync(new URL('../'+path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;const module={exports:{}};new Function('require','module','exports',code)(name=>{if(name in mocks)return mocks[name];throw Error('Unexpected import '+name);},module,module.exports);return module.exports;}
const catalog=load('lib/iqPurchaseCatalog.ts');
const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222';
const snapshot=(owner=alice,owned=[],blocked=[])=>({ownerId:owner,verified:true,ownedProductIds:owned.map(id=>catalog.IQ_PRODUCT_IDS[id]),blockedProductIds:blocked.map(id=>catalog.IQ_PRODUCT_IDS[id]),canMakePayments:true});
function fixture(){
  let value=snapshot(),products=[{id:catalog.IQ_PRODUCT_IDS.logic,price:49.9,priceString:'₪49.90',currencyCode:'ILS'}],calls=0,status='purchased',user=alice,change,foreground;
  const native={setOwner:async()=>{},getProducts:async()=>products,currentEntitlements:async()=>value,purchase:async()=>{calls++;return{status,snapshot:snapshot(alice,['logic'])};},restore:async()=>value,addListener:(_name,fn)=>{change=fn;return{remove(){}};}};
  const apple=load('lib/appleIQStore.ts',{'react-native':{Platform:{OS:'ios'},AppState:{addEventListener:(_name,fn)=>{foreground=fn;return{remove(){}};}}},'expo-modules-core':{requireOptionalNativeModule:()=>native},'./iqPurchaseCatalog':catalog});
  const service=load('lib/iqPurchases.ts',{'react-native':{Platform:{OS:'ios'}},'react-native-purchases':{__esModule:true,default:{}},'./purchases':{initializePurchases:()=>{throw Error('Unexpected RC');},canSyncPremiumWithPurchases:()=>false},'./supabase':{supabase:{auth:{getSession:async()=>({data:{session:{user:{id:user}}}})},functions:{invoke:()=>{throw Error('Unexpected server claim');}}}},'./appleIQStore':apple,'./iqPurchaseCatalog':catalog});
  return{apple,service,native,get calls(){return calls;},set value(v){value=v;},set products(v){products=v;},set status(v){status=v;},set user(v){user=v;},update:()=>change(),foreground:()=>foreground('active')};
}
test('native verified ownership is independent of RC mappings and never asserts premium',async()=>{
  const f=fixture();f.value=snapshot(alice,['logic']);const result=await f.service.refreshVerifiedIQEntitlements(alice);
  assert.deepEqual(result.ownedTests,['logic']);assert.equal(result.isPremium,false);assert.equal(result.premiumVerified,false);assert.deepEqual(result.purchasableTests,['logic']);
  f.value=snapshot();assert.deepEqual((await f.service.refreshVerifiedIQEntitlements(alice)).ownedTests,[]);
});
test('callback ownership cannot unlock when current Apple entitlements are empty/refunded',async()=>{
  const f=fixture();const result=await f.service.buyIQTest(alice,'logic');assert.equal(f.calls,1);assert.deepEqual(result.ownedTests,[]);
});
test('account mismatch, unverifiable snapshot and unknown products never grant',async()=>{
  for(const value of [snapshot(bob,['logic']),{...snapshot(),verified:false},{...snapshot(),ownedProductIds:['com.psychotechniplus.premium.lifetime']}]){
    const f=fixture();f.value=value;await assert.rejects(f.service.refreshVerifiedIQEntitlements(alice));assert.equal(f.calls,0);
  }
  const f=fixture();f.user=bob;await assert.rejects(f.service.buyIQTest(alice,'logic'));assert.equal(f.calls,0);
});
test('ownership by another account blocks a second purchase; already owned skips purchase',async()=>{
  const f=fixture();f.value=snapshot(alice,[],['logic']);await assert.rejects(f.service.buyIQTest(alice,'logic'),/חשבון אחר/);assert.equal(f.calls,0);
  f.value=snapshot(alice,['logic']);await f.service.buyIQTest(alice,'logic');assert.equal(f.calls,0);
});
test('invalid/duplicate/low Israeli prices disable purchase while restoration still works',async()=>{
  const f=fixture();f.value=snapshot(alice,['logic']);f.products=[];assert.deepEqual((await f.service.restoreIQTests(alice)).ownedTests,['logic']);
  for(const products of [[{id:catalog.IQ_PRODUCT_IDS.logic,price:9.9,priceString:'₪9.90',currencyCode:'ILS'}],[{id:catalog.IQ_PRODUCT_IDS.logic,price:49.9,priceString:'',currencyCode:'ILS'}]]){
    f.value=snapshot();f.products=products;await assert.rejects(f.service.buyIQTest(alice,'logic'));assert.equal(f.calls,0);
  }
});
test('cancelled and pending purchase never fabricate ownership',async()=>{
  const f=fixture();f.status='cancelled';await assert.rejects(f.service.buyIQTest(alice,'logic'),e=>e.userCancelled===true);
  f.status='pending';await assert.rejects(f.service.buyIQTest(alice,'logic'),/ממתינה לאישור/);
  assert.deepEqual((await f.service.refreshVerifiedIQEntitlements(alice)).ownedTests,[]);
});
test('account change during Apple purchase rejects a completion from the old account',async()=>{
  const f=fixture();f.native.purchase=async()=>{f.user=bob;f.value=snapshot(alice,['logic']);return{status:'purchased',snapshot:snapshot(alice,['logic'])};};
  await assert.rejects(f.service.buyIQTest(alice,'logic'),/להתחבר/);
});
test('native transaction updates and foreground both request current verification',()=>{
  const f=fixture();let updates=0;f.apple.observeAppleIQChanges(()=>updates++);f.update();f.foreground();assert.equal(updates,2);
});
test('catalog outage preserves verified restore but leaves charging unavailable',async()=>{
  const f=fixture();f.value=snapshot(alice,['logic']);f.native.getProducts=async()=>{throw Error('offline');};const result=await f.service.restoreIQTests(alice);assert.deepEqual(result.ownedTests,['logic']);assert.deepEqual(result.purchasableTests,[]);
});

test('Apple restore user cancellation is distinct from verification failure',async()=>{
  const f=fixture();f.native.restore=async()=>{throw Error('IQ_USER_CANCELLED');};
  await assert.rejects(f.service.restoreIQTests(alice),e=>e.userCancelled===true);
  f.native.restore=async()=>{throw Error('offline');};
  await assert.rejects(f.service.restoreIQTests(alice),e=>e instanceof Error && !e.userCancelled);
});

test('transaction evidence includes only currently owned known products, with real IDs and optional sandbox',async()=>{
 const f=fixture();f.value={...snapshot(alice,['logic']),transactions:[{productId:catalog.IQ_PRODUCT_IDS.logic,transactionId:'12345',sandbox:true},{productId:catalog.IQ_PRODUCT_IDS.spatial,transactionId:'67890'},{productId:catalog.IQ_PRODUCT_IDS.logic,transactionId:'fake-id'}]};
 const info=await f.service.refreshVerifiedIQEntitlements(alice);assert.deepEqual(info.transactions,[{productId:catalog.IQ_PRODUCT_IDS.logic,transactionId:'12345',provider:'apple_storekit2',sandbox:true}]);
 f.value={...snapshot(alice,[],['logic']),transactions:[{productId:catalog.IQ_PRODUCT_IDS.logic,transactionId:'12345',sandbox:true}]};assert.deepEqual((await f.service.refreshVerifiedIQEntitlements(alice)).transactions,[]);
});
