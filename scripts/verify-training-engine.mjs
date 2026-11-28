import { test } from 'node:test';
import assert from 'node:assert/strict';
import { difficultyPool, buildTrainingPlan, prioritizeQuestions, estimateAbility, advanceAdaptive, summarizeBehavior, secondsLeft, elapsedMs, recommendTopic } from '../utils/trainingEngine.ts';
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
