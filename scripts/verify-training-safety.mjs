import {test} from 'node:test';
import assert from 'node:assert/strict';
import {routeParam,ownerOfSource,resumeParams,trainingLimit,validExamClock,advanceExamClock,endExamBreak,examExpired,compactSnapshot,expandSnapshot,mergeReportEntry,retainReportEntries,validReportMetrics} from '../utils/trainingSafety.ts';
test('route normalization keeps real question id when challenge id is empty; account isolation',()=>{
 const source=['target','topic','practice','','qid','','','','10','user','owner'].join('|');
 assert.equal(ownerOfSource(source),'owner');
 assert.deepEqual(resumeParams(source,'owner'),{targetId:'target',topicId:'topic',mode:'practice',questionId:'qid',questionLimit:'10'});
 assert.equal(resumeParams(source,'other'),null);assert.equal(routeParam(['qid']),undefined);assert.equal(routeParam(''),undefined);assert.equal(routeParam('a|b'),undefined);
 assert.equal(trainingLimit('9999'),500);assert.equal(trainingLimit('1.5'),10);assert.equal(trainingLimit('0'),10);
});
const clock={deadlineMs:10000,sectionIndex:0,sections:[{count:2},{count:2}],passingScore:60};
test('rest advances exactly once; skipping early removes only unused break',()=>{
 assert.ok(validExamClock(clock,4));
 const rested=advanceExamClock(clock,2,4000,3);
 assert.equal(rested.deadlineMs,13000);assert.equal(rested.pausedUntilMs,7000);
 assert.deepEqual(advanceExamClock(rested,2,4500,3),rested);
 const early=endExamBreak(rested,5000);
 assert.equal(early.clock.deadlineMs,11000);assert.equal(early.questionStartedAtMs,5000);
 const late=endExamBreak(rested,9000);
 assert.equal(late.clock.deadlineMs,13000);assert.equal(late.questionStartedAtMs,7000);
 assert.equal(examExpired(late.clock,13000),true);
 assert.equal(advanceExamClock(clock,2,10000,3).deadlineMs,10000);
 assert.equal(validExamClock({...clock,sections:[{count:0}]},4),false);
});
test('compact snapshot keeps question order, answers and candidate identity without duplicating images',()=>{
 const q={id:'q',mediaUrl:'data:image/svg+xml,'+'x'.repeat(50000)};
 const b={id:'b',mediaUrl:'img'};
 const session={id:'s',questions:[q],adaptiveCandidates:[q,b],answers:[{questionId:'q'}],currentIndex:0};
 const raw=compactSnapshot(session);
 assert.ok(raw.length<51000);assert.deepEqual(expandSnapshot(raw),session);
 assert.deepEqual(expandSnapshot(JSON.stringify(session)),session);
 assert.throws(()=>expandSnapshot(JSON.stringify({storageVersion:2,questionBank:[],questionIds:['missing']})));
});
const report=(id,canonicalSaved=false)=>({id,userId:'owner',completedAt:'2026-11-28T12:00:00Z',canonicalSaved});
test('out-of-order retries cannot resurrect a confirmed canonical write or clear remote acknowledgement',()=>{
 const old={report:report('same',true),remoteSaved:true};
 const stale={report:report('same'),remoteSaved:false,pendingSession:{id:'same'}};
 assert.deepEqual(mergeReportEntry(old,stale),{report:report('same',true),remoteSaved:true,pendingSession:undefined});
});
test('offline reports survive history retention limits',()=>{
 const entries=Array.from({length:60},(_,i)=>({report:report(String(i)),remoteSaved:false,pendingSession:{id:i}}));
 entries.push({report:report('synced',true),remoteSaved:true});
 const kept=retainReportEntries(entries,50);
 assert.equal(kept.length,60);assert.ok(kept.every(e=>e.pendingSession));
});
test('invalid score, impossible counts, and invalid timestamps are rejected',()=>{
 const r={total:3,correct:2,skipped:1,durationMs:2,score:66,startedAt:'2026-11-28',completedAt:'2026-11-28'};
 assert.ok(validReportMetrics(r));assert.equal(validReportMetrics({...r,skipped:2}),false);assert.equal(validReportMetrics({...r,score:101}),false);assert.equal(validReportMetrics({...r,startedAt:'invalid'}),false);
});
