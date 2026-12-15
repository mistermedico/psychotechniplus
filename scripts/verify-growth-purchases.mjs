import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(file,mocks={},globals={}){const code=ts.transpileModule(readFileSync(new URL('../'+file,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;const module={exports:{}};new Function('require','module','exports',...Object.keys(globals),code)(id=>{if(id in mocks)return mocks[id];throw Error('Unexpected import '+id);},module,module.exports,...Object.values(globals));return module.exports;}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const defer=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return{resolve,promise};};
const productId='com.psychotechniplus.premium.monthly';
const premium={entitlements:{active:{premium:{productIdentifier:productId,isSandbox:true}}},activeSubscriptions:[productId]};
function fixture(platform='ios'){
 let auth='alice',sdkUser='anonymous',failLogin=false,ignoreLogin=false,charges=0,restores=0,eligibility=2,anonymous=false;
 const product={identifier:productId,price:99.9,priceString:'₪99.90',introPrice:{price:0,priceString:'₪0.00',cycles:1,periodUnit:'DAY',periodNumberOfUnits:7}};
 const pkg={identifier:'monthly',productIdentifier:productId};
 const sdk={setLogLevel(){},configure(c){sdkUser=c.appUserID??'anonymous';},addCustomerInfoUpdateListener(){},getAppUserID:async()=>sdkUser,
 logIn:async id=>{if(failLogin)throw Error('SDK login unavailable');if(!ignoreLogin)sdkUser=id;return{customerInfo:premium};},logOut:async()=>{sdkUser='anonymous';},
 getCustomerInfo:async()=>premium,getOfferings:async()=>({current:{availablePackages:[{identifier:'monthly',product}]},all:{}}),getProducts:async()=>[product],checkTrialOrIntroductoryPriceEligibility:async()=>({[productId]:{status:eligibility}}),
 purchasePackage:async()=>{charges++;return{customerInfo:premium,transaction:{transactionIdentifier:'123456789'}};},restorePurchases:async()=>{restores++;return premium;}};
 const api=load('lib/purchases.ts',{'react-native':{Platform:{OS:platform}},'react-native-purchases':{__esModule:true,default:sdk,LOG_LEVEL:{},INTRO_ELIGIBILITY_STATUS:{INTRO_ELIGIBILITY_STATUS_ELIGIBLE:2}},'react-native-purchases-ui':{__esModule:true,default:{},PAYWALL_RESULT:{}},'./purchaseOperation':load('lib/purchaseOperation.ts'),'./supabase':{supabase:{auth:{getSession:async()=>({data:{session:auth?{user:{id:auth,is_anonymous:anonymous}}:null}})},functions:{invoke:async()=>({data:{isPremium:true}})}}}},{__DEV__:false,process:{env:{EXPO_PUBLIC_REVENUECAT_IOS_API_KEY:'fixture',EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY:'fixture'}}});
 return{api,sdk,product,pkg,get charges(){return charges;},get restores(){return restores;},get sdkUser(){return sdkUser;},set auth(v){auth=v;},set failLogin(v){failLogin=v;},set ignoreLogin(v){ignoreLogin=v;},set eligibility(v){eligibility=v;},set anonymous(v){anonymous=v;}};
}
test('failed RevenueCat login never charges; next payment retries identity and carries exact transaction evidence',async()=>{
 const f=fixture();await f.api.initializePurchases();f.failLogin=true;
 assert.equal((await f.api.purchasePackage(f.pkg,'alice')).success,false);assert.equal(f.charges,0);
 f.failLogin=false;const result=await f.api.purchasePackage(f.pkg,'alice');assert.equal(result.success,true);assert.equal(result.transactionId,'123456789');assert.equal(result.sandbox,true);assert.equal(f.sdkUser,'alice');assert.equal(f.charges,1);
});
test('guest, stale account and SDK identity mismatch all fail before opening store UI',async()=>{
 for(const change of [f=>{f.auth='bob';},f=>{f.anonymous=true;},f=>{f.ignoreLogin=true;}]){
  const f=fixture();await f.api.initializePurchases();change(f);assert.equal((await f.api.purchasePackage(f.pkg,'alice')).success,false);assert.equal(f.charges,0);
  assert.equal((await f.api.restorePurchases('alice')).isPremium,false);assert.equal(f.restores,0);
 }
});
test('SDK identity cannot change under the sheet; changed auth rejects completion and releases queue',async()=>{
 const f=fixture(),pending=defer();let opened=false;f.sdk.purchasePackage=async()=>{opened=true;return pending.promise;};
 const payment=f.api.purchasePackage(f.pkg,'alice');await tick();assert.equal(opened,true);
 f.auth='bob';const switchUser=f.api.initializePurchases('bob');await tick();assert.equal(f.sdkUser,'alice');
 pending.resolve({customerInfo:premium,transaction:{transactionIdentifier:'123'}});assert.equal((await payment).success,false);await switchUser;assert.equal(f.sdkUser,'bob');
 assert.equal((await f.api.restorePurchases('bob')).isPremium,true);
});
test('restore cancellation stays distinct and does not fabricate premium',async()=>{
 const f=fixture();f.sdk.restorePurchases=async()=>{throw{userCancelled:true};};assert.deepEqual(await f.api.restorePurchases('alice'),{isPremium:false,cancelled:true});
});
test('intro offer shows only confirmed eligible iOS price and actual duration/cycles',async()=>{
 const f=fixture();assert.equal(await f.api.getEligibleIntro('monthly'),'ללא תשלום למשך 7 ימים');
 f.product.introPrice={price:9.9,priceString:'₪9.90',cycles:3,periodUnit:'MONTH',periodNumberOfUnits:1};assert.equal(await f.api.getEligibleIntro('monthly'),'₪9.90 לכל תקופה של חודש אחד, למשך 3 תקופות');
 for(const status of [0,1,3]){f.eligibility=status;assert.equal(await f.api.getEligibleIntro('monthly'),null);}
 assert.equal(await fixture('android').api.getEligibleIntro('monthly'),null);assert.equal(await f.api.getEligibleIntro('lifetime'),null);
 f.eligibility=2;f.product.introPrice.cycles=0;assert.equal(await f.api.getEligibleIntro('monthly'),null);
 f.product.introPrice.cycles=1;f.sdk.checkTrialOrIntroductoryPriceEligibility=async()=>{f.sdk.getAppUserID=async()=> 'bob';return{[productId]:{status:2}};};assert.equal(await f.api.getEligibleIntro('monthly'),null);
});
function storeFixture(){
 let user={userId:'alice',isGuest:false,isPremium:true,email:'private@example.test',name:'Private name',setPremium(value){user={...user,isPremium:value};}};
 const events=[],legacy=[];let rejectAnalytics=false;
 const service={purchasePackage:async()=>({success:true,customerInfo:premium,transactionId:'98765',sandbox:true}),restorePurchases:async()=>({isPremium:false,cancelled:true}),getCustomerInfo:async()=>premium};
 const store=load('store/purchaseStore.ts',{'zustand':require('zustand'),'../lib/purchases':service,'../utils/logger':{logger:{success(){},error(){},info(){}}},'./userStore':{useUserStore:{getState:()=>user}},'../lib/adminEmail':{notifyPurchase:p=>legacy.push(p)},'../lib/premiumFunnel':{createFunnelJourney:()=> 'purchase_fixture',reportPurchaseOutcome:async e=>{events.push(e);if(rejectAnalytics)throw Error('offline');}}}).usePurchaseStore;
 return{store,service,events,legacy,get user(){return user;},set rejectAnalytics(v){rejectAnalytics=v;},switchUser(){user={...user,userId:'bob',isPremium:false};}};
}
test('premium reporting omits PII, preserves transaction/sandbox and never blocks access on telemetry failure',async()=>{
 const f=storeFixture();f.rejectAnalytics=true;assert.equal((await f.store.getState().purchase({identifier:'monthly',productIdentifier:productId})).success,true);await tick();
 assert.equal(f.events[0].evidence.transactionId,'98765');assert.equal(f.events[0].evidence.sandbox,true);assert.equal(f.user.isPremium,true);
 const body=JSON.stringify([...f.events,...f.legacy]);for(const text of ['private@example.test','Private name','customerInfo'])assert.ok(!body.includes(text));assert.equal(f.legacy.length,1);
});
test('cancelled restore preserves premium and cross-account payment cannot apply or report',async()=>{
 const f=storeFixture();await f.store.getState().restore();await tick();assert.equal(f.user.isPremium,true);assert.equal(f.events[0].outcome,'cancelled');
 const pending=defer();f.service.purchasePackage=()=>pending.promise;const payment=f.store.getState().purchase({identifier:'monthly',productIdentifier:productId});f.switchUser();pending.resolve({success:true,transactionId:'987'});assert.equal((await payment).success,false);await tick();assert.equal(f.user.isPremium,false);assert.equal(f.events.length,1);
});

test('legacy admin notification strips historical PII/customer-info arguments',async()=>{
 const sent=[];const api=load('lib/adminEmail.ts',{'react-native':{Platform:{OS:'ios'}},'@react-native-async-storage/async-storage':{__esModule:true,default:{}},'expo-constants':{__esModule:true,default:{expoConfig:{version:'1.3.0'}}},'./supabase':{supabase:{functions:{invoke:async(_name,request)=>{sent.push(request.body);return{data:{ok:true}};}}}},'../utils/logger':{logger:{warn(){}}}});
 api.notifyPurchase({userId:'alice',email:'private@example.test',name:'Private name',customerInfo:{secret:'raw receipt'},packageId:'monthly',productIdentifier:productId,transactionId:'123'});await tick();
 assert.equal(sent.length,1);assert.deepEqual(sent[0].details,{packageId:'monthly',productIdentifier:productId,transactionId:'123'});for(const key of ['userId','email','name'])assert.equal(sent[0][key],undefined);
});
