import {test} from 'node:test';
import assert from 'node:assert/strict';
import {singleFlight,withDeadline,decodeStoredArray,pendingOldestFirst,isCompletedSnapshot,normalizedElapsed} from '../utils/trainingReliability.ts';
import {ownerOfSource} from '../utils/trainingSafety.ts';
test('same session concurrent saves share one request; other accounts are independent',async()=>{
 const run=singleFlight();
 let calls=0,release;
 const work=()=>{calls++;return new Promise(r=>{release=r;});};
 const a=run('owner:s',work),b=run('owner:s',work);
 assert.equal(a,b);
 assert.equal(await run('other:s',async()=>9),9);
 assert.equal(calls,1);release(7);assert.deepEqual(await Promise.all([a,b]),[7,7]);
 assert.equal(await run('owner:s',async()=>8),8);
});
test('failed operation releases the key for a deliberate retry',async()=>{
 const run=singleFlight();
 await assert.rejects(run('s',async()=>{throw new Error('offline');}));
 assert.equal(await run('s',async()=>true),true);
});
test('network timeout aborts the request; successful and rejected requests settle',async()=>{
 let signal;
 await assert.rejects(withDeadline(s=>{signal=s;return new Promise(()=>{});},12),/timed out/);
 assert.equal(signal.aborted,true);
 assert.equal(await withDeadline(async()=>5,100),5);
 await assert.rejects(withDeadline(async()=>{throw new Error('failure');},100),/failure/);
});
test('corrupt report data is not silently interpreted as an empty collection',()=>{
 assert.deepEqual(decodeStoredArray(null),[]);
 assert.deepEqual(decodeStoredArray('[{"id":"a"}]'),[{id:'a'}]);
 for(const raw of ['{}','null','broken',''])assert.throws(()=>decodeStoredArray(raw));
});
test('oldest unsynced reports are retried before recent writes',()=>{
 const row=(id,day,remoteSaved,pendingSession)=>({report:{id,completedAt:'2026-11-'+day},remoteSaved,pendingSession});
 const rows=[row('new','28',false),row('old','01',true,{id:'old'}),row('done','02',true),row('middle','10',false)];
 assert.deepEqual(pendingOldestFirst(rows,2).map(x=>x.report.id),['old','middle']);
});
test('completed results require owner, exact session id, finalization and all distinct answers',()=>{
 const source=['t','topic','practice','','','','','','10','user','owner'].join('|');
 const s={id:'s',sourceKey:source,questions:[{id:'a'},{id:'b'}],answers:[{questionId:'a'},{questionId:'b'}],finalizedAt:'2026-11-28'};
 assert.equal(isCompletedSnapshot(s,'s','owner',ownerOfSource),true);
 assert.equal(isCompletedSnapshot(s,'s','other',ownerOfSource),false);
 assert.equal(isCompletedSnapshot(s,'wrong','owner',ownerOfSource),false);
 assert.equal(isCompletedSnapshot({...s,finalizedAt:undefined},'s','owner',ownerOfSource),false);
 assert.equal(isCompletedSnapshot({...s,answers:[{questionId:'a'},{questionId:'a'}]},'s','owner',ownerOfSource),false);
});
test('wall clock rollback or long background sleep cannot create negative or infinite recorded response time',()=>{
 assert.equal(normalizedElapsed(1000,500),0);
 assert.equal(normalizedElapsed(0,1e12),86400000);
 assert.equal(normalizedElapsed(NaN,1),0);
 assert.equal(normalizedElapsed(0,1234),1234);
});
