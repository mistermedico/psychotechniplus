import {test} from 'node:test';
import assert from 'node:assert/strict';
import {starterQuestions,personalResult,mergePracticeHistory,dailyPracticeCount,dailyGoal} from '../utils/guidedPractice.ts';
import {compactSnapshot,expandSnapshot,resumeParams} from '../utils/trainingSafety.ts';

test('starter selects five distinct accessible candidates, easier first, without mutating the bank',()=>{
  const pool=[7,2,5,1,4,3,6].map(d=>({id:'q'+d,difficulty:d}));
  const original=JSON.stringify(pool);
  assert.deepEqual(starterQuestions([...pool,pool[1]]).map(q=>q.id),['q1','q2','q3','q4','q5']);
  assert.equal(JSON.stringify(pool),original);
  assert.equal(starterQuestions(pool,3).length,3);
  assert.equal(starterQuestions(pool,50).length,5);
  assert.deepEqual(starterQuestions([],5),[]);
  assert.equal(starterQuestions(pool.slice(0,2)).length,2);
});
test('starter presentation survives compact storage without changing normal resume identity',()=>{
  const source=['target','topic','practice','','','','','','5','user','owner'].join('|');
  const saved={questions:[{id:'a'}],guidedStarter:true,sourceKey:source};
  assert.equal(expandSnapshot(compactSnapshot(saved)).guidedStarter,true);
  assert.equal(resumeParams(source,'owner').questionLimit,'5');
  assert.equal(resumeParams(source,'other'),null);
});
test('local pending report and its remote session are counted once; account switch cannot leak progress',()=>{
  const base={id:'one',userId:'owner',totalQuestions:5,skippedQuestions:1,completedAt:'2026-12-15T10:00:00Z'};
  const local={id:'one',userId:'owner',kind:'practice',total:5,skipped:1,correct:3,score:60,durationMs:30000,startedAt:base.completedAt,completedAt:base.completedAt};
  const rows=mergePracticeHistory('owner',[base,{...base,id:'other',userId:'other'}],[local,{...local,id:'two'},{...local,id:'lab',kind:'cognitive'}]);
  assert.equal(rows.length,2);
  assert.equal(rows[1].mode,'local');
  assert.equal(dailyPracticeCount([...rows,base],'owner','2026-12-15',d=>d.toISOString().slice(0,10)),8);
  assert.equal(dailyPracticeCount(rows,'other','2026-12-15',d=>d.toISOString().slice(0,10)),0);
  assert.equal(dailyPracticeCount(rows,'owner','2026-12-16',d=>d.toISOString().slice(0,10)),0);
  assert.equal(dailyPracticeCount([{...base,totalQuestions:NaN}],'owner','2026-12-15',d=>d.toISOString().slice(0,10)),0);
});
test('result gives a concrete action from mistakes or skips and avoids unsupported ability claims',()=>{
  assert.equal(personalResult([{isCorrect:true},{isCorrect:false},{isCorrect:false,isSkipped:true}],'חשיבה כמותית').mistakes,1);
  assert.match(personalResult([{isCorrect:false,isSkipped:true}],'חשיבה כמותית').focus,/דילגתם/);
  assert.match(personalResult([{isCorrect:false}],'חשיבה כמותית').focus,/לשאלה שטעיתם בה/);
  assert.match(personalResult([{isCorrect:false},{isCorrect:false}],'חשיבה כמותית').focus,/2 השאלות/);
  assert.match(personalResult([{isCorrect:true}],'חשיבה כמותית').focus,/לשמור על הדיוק/);
});
test('daily goals validate restored values and honor the available question cap',()=>{
  assert.equal(dailyGoal(null),5);assert.equal(dailyGoal('bad'),5);
  assert.equal(dailyGoal('10'),10);assert.equal(dailyGoal(15,7),7);
  assert.equal(dailyGoal(500),5);
});
