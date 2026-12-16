import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

function app() {
  const memory = new Map(), inserted = [];
  let owner = 'a', network = 'ok';
  const storage = { async getItem(k) { return memory.get(k); }, async setItem(k,v){memory.set(k,v);},
    async getAllKeys(){return [...memory.keys()];},async removeItem(k){memory.delete(k);} };
  const mocks = {
    '@react-native-async-storage/async-storage':{default:storage}, 'expo-constants':{default:{expoConfig:{version:'1.3.0'}}},
    'react-native':{Platform:{OS:'ios'}},react:{},'../utils/logger':{logger:{warn(){}}},
    './supabase':{supabase:{auth:{async getSession(){return {data:{session:{user:{id:owner}}}};}},
      from: table=>({async insert(row){
        if(network==='offline') throw Error('offline');
        inserted.push({table,row});
        return {error:network==='duplicate'?{code:'23505'}:null};
      }})}}
  };
  function load(file) {
    const js=ts.transpileModule(readFileSync('lib/'+file+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
    const exports={};new Function('require','exports',js)(id=>{assert.ok(mocks[id],id);return mocks[id];},exports);return exports;
  }
  const experiment=mocks['./offerExperiment']=load('offerExperiment');
  return {...load('premiumFunnel'),experiment,inserted,memory,owner(x){owner=x;},network(x){network=x;}};
}
const sale={kind:'iq', action:'purchase',outcome:'success', productId:'com.psychotechniplus.iq.logic', expectedUserId:'a',
  operationId:'purchase_demo_123',evidence:{provider:'apple_storekit2', transactionId:'2001234567891234',sandbox:false}};
test('failed delivery is retried only for the authenticated account and carries no raw receipt',async()=>{
  const a=app();a.network('offline');
  await a.reportPurchaseOutcome({...sale,evidence:{...sale.evidence,receipt:'secret'},email:'private@example.com'});
  assert.doesNotMatch([...a.memory.values()].join(''),/secret|private@example/);
  a.network('ok');a.owner('b');await a.retryPurchaseOutcomes('a');await a.retryPurchaseOutcomes('b');
  assert.equal(a.inserted.length,0);a.owner('a');await a.retryPurchaseOutcomes('a');
  assert.equal(a.inserted.length,1);const row=a.inserted[0].row;
  assert.equal(row.user_id,'a');assert.equal(row.transaction_id,sale.evidence.transactionId);assert.equal(row.sandbox,false);
  await a.retryPurchaseOutcomes('a');assert.equal(a.inserted.length,1);
});
test('a uniqueness conflict acknowledges a retry without further duplicates',async()=>{
  const a=app();a.network('duplicate');await a.reportPurchaseOutcome(sale);await a.retryPurchaseOutcomes('a');
  assert.equal(a.inserted.length,1);
});
test('parallel reads produce a single allocation, source and event data remain bounded',async()=>{
  const a=app();const variants=await Promise.all(Array.from({length:32},()=>a.experiment.offerAssignment()));
  assert.equal(new Set(variants).size,1);
  a.trackPremiumFunnel('purchase_test_123','auth_return','/iq','logic');
  a.trackPremiumFunnel('purchase_test_124','plan_select','?private','not-a-product');
  a.trackPremiumFunnel('bad','auth_start');
  await new Promise(r=>setImmediate(r));assert.equal(a.inserted.length,2);
  assert.deepEqual(a.inserted.map(v=>[v.row.source,v.row.plan]),[['/iq','logic'],['other','']]);
  assert.ok(a.inserted.every(v=>v.row.variant===variants[0]&&v.row.app_version==='1.3.0'));
});
