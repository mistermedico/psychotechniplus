import { test } from 'node:test';
import assert from 'node:assert/strict';
import { difficultyPool, buildTrainingPlan, prioritizeQuestions, estimateAbility, advanceAdaptive, summarizeBehavior, secondsLeft, elapsedMs, recommendTopic, personalPlanProgress, comparePracticeSamples } from '../utils/trainingEngine.ts';
const q=(id,difficulty)=>({id:String(id),difficulty,topicId:'t'});
const a=(questionId,isCorrect,difficulty=5,isSkipped=false)=>({questionId:String(questionId),isCorrect,isSkipped,questionDifficulty:difficulty,timeSpent:10});
const pool=Array.from({length:100},(_,i)=>q(i,1+i%10));
test('strict difficulty and duplicates, empty pool and shortages',()=>{
 assert.deepEqual(difficultyPool([q(1,1),q(2,7),q(2,7),q(3,NaN)],'hard').map(x=>x.id),['2']);
 assert.deepEqual(buildTrainingPlan([],30,true,5),{questions:[],candidates:[]});
 assert.equal(buildTrainingPlan([q(1,7)],30,true,5).questions.length,1);
});
test('adaptive sessions retain requested count with distinct IDs across 100 attempts and varied pool sizes',()=>{
 for(let size=1;size<=100;size++){
  const plan=buildTrainingPlan(pool.slice(0,size),30,true,5);
  let questions=plan.questions,index=0,answers=[];
  assert.equal(questions.length,Math.min(size,30));
  for(let i=0;i<questions.length;i++){
   assert.equal(index,i);
   answers.push(a(questions[index].id,i%3!==0,questions[index].difficulty,i%7===0));
   const next=advanceAdaptive(questions,plan.candidates,answers,index,5);
   if(i+1===questions.length){assert.equal(next,null);break}
   assert.ok(next);
   for(let j=0;j<=index;j++) assert.equal(next.questions[j].id,questions[j].id);
   assert.equal(new Set(next.questions.map(x=>x.id)).size,questions.length);
   assert.equal(advanceAdaptive(next.questions,plan.candidates,answers,next.index,5),null);
   questions=next.questions;index=next.index;
  }
  assert.equal(new Set(answers.map(x=>x.questionId)).size,answers.length);
 }
});
test('bounded ability reacts to performance, skips do not alter it',()=>{
 assert.ok(estimateAbility(Array.from({length:25},()=>({isCorrect:true,difficulty:8}))).value>5);
 assert.ok(estimateAbility(Array.from({length:25},()=>({isCorrect:false,difficulty:2}))).value<5);
 assert.equal(estimateAbility([{isCorrect:false,difficulty:10,isSkipped:true}],7).value,7);
});
test('review puts unresolved mistakes first and normal practice prefers unseen',()=>{
 const questions=[q('wrong',7),q('new',7),q('right',7)];
 const history=[{questionId:'wrong',isCorrect:false,date:'2026-11-25'},{questionId:'right',isCorrect:true,date:'2026-11-28'}];
 assert.equal(prioritizeQuestions(questions,history,true,Date.parse('2026-11-28'))[0].id,'wrong');
 assert.equal(prioritizeQuestions(questions,history,false,Date.parse('2026-11-28'))[0].id,'new');
});
test('behavior distinguishes skips, missing telemetry and real milliseconds',()=>{
 const result=summarizeBehavior([{...a(1,true),timeSpentMs:2200,firstSelectionMs:800,answerChanges:1},a(2,false),a(3,false,5,true)]);
 assert.equal(result.accuracy,50);assert.equal(result.skipped,1);assert.equal(result.medianMs,6100);assert.equal(result.changed,1);assert.equal(result.tracked,1);
 assert.equal(summarizeBehavior([]).accuracy,null);
 assert.equal(summarizeBehavior([a(1,false,5,true)]).medianMs,null);
});
test('clock handles background and invalid inputs without negative time',()=>{
 assert.equal(secondsLeft(60000,61000),0);assert.equal(secondsLeft(60000,59001),1);assert.equal(secondsLeft(NaN,0),0);assert.equal(elapsedMs(100,50),0);
});
test('recommendation handles unpracticed and empty topics',()=>{
 assert.equal(recommendTopic([],{},0),null);
 assert.equal(recommendTopic([{id:'strong'},{id:'new'}],{strong:{history:Array.from({length:15},()=>({isCorrect:true,difficulty:7}))}},0).id,'new');
});


test('30-day plan counts unique completed days, excludes skips and invalid dates',()=>{
 const dayKey=d=>d.toISOString().slice(0,10);
 const record=(id,completedAt,isSkipped=false)=>({id,topicId:'t',mode:'practice',completedAt,answers:[{questionId:id,isCorrect:true,isSkipped,difficulty:5,timeSpent:3}]});
 const records=[record('a','2026-11-01T12:00:00Z'),record('b','2026-11-01T13:00:00Z'),record('c','2026-11-02T13:00:00Z',true),record('d','invalid'),record('e','2026-11-15T12:00:00Z'),record('f','2026-12-01T12:00:00Z')];
 assert.deepEqual(personalPlanProgress('2026-11-01','2026-11-15',records,dayKey),{day:15,phase:'speed',completedDays:2,todayComplete:true,expired:false});
 assert.equal(personalPlanProgress('2026-11-01','2026-12-01',records,dayKey).expired,true);
 assert.equal(personalPlanProgress('2026-11-01','2026-12-01',records,dayKey).completedDays,2);
 assert.equal(personalPlanProgress('2026-02-30','2026-11-01',records,dayKey),null);
});
test('comparison uses same topic and mode, excludes skipped answers, and requires enough evidence',()=>{
 const record=(id,completedAt,mode,isCorrect,timeSpent,topicId='t')=>({id,completedAt,topicId,mode,answers:Array.from({length:10},(_,i)=>({questionId:id+i,isCorrect,isSkipped:false,difficulty:7,timeSpent}))});
 const records=[record('a','2026-11-20T00:00:00Z','practice',true,4),record('b','2026-11-10T00:00:00Z','practice',false,8),record('c','2026-11-21T00:00:00Z','simulation',true,1),record('d','2026-11-22T00:00:00Z','practice',true,1,'other')];
 assert.equal(comparePracticeSamples(records.slice(0,1),'t'),null);
 assert.deepEqual(comparePracticeSamples(records,'t'),{mode:'practice',recent:{count:10,accuracy:100,difficulty:7,medianSeconds:4},earlier:{count:10,accuracy:0,difficulty:7,medianSeconds:8}});
});
