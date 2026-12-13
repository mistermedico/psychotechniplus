import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadLocalTs} from './lib/load-local-ts.mjs';
const {reasoningForms}=loadLocalTs('data/reasoningTests.ts');
const {constructionItems}=loadLocalTs('data/constructionTests.ts');
const {attentionForms,visualSearchItems,visualSearchStarterItems}=loadLocalTs('data/attentionTests.ts');
const advanced=loadLocalTs('data/advancedLab.ts');
const {canAccessPerformanceModule}=loadLocalTs('lib/performanceAccess.ts');

test('exact 128 fixed additions; unique IDs, balanced forms and preserved starter access',()=>{
 const added=reasoningForms.filter(f=>['d','e','challenge'].includes(f.id));
 assert.deepEqual(added.map(f=>f.items.length),[24,24,16]);
 const all=reasoningForms.flatMap(f=>f.items);
 assert.equal(all.length,152);assert.equal(new Set(all.map(q=>q.id)).size,152);
 assert.equal(new Set(all.map(q=>q.prompt+JSON.stringify(q.grid??q.board??''))).size,152);
 for(const form of added){
  for(const d of ['verbal','logic','numeric','spatial'])assert.equal(form.items.filter(q=>q.domain===d).length,form.items.length/4);
  for(const q of form.items){assert.equal(new Set(q.options).size,4,q.id);assert.ok(q.options[q.answer]&&q.explanation.length>25,q.id);if(q.optionGrids)assert.equal(new Set(q.optionGrids.map(g=>JSON.stringify(g))).size,4,q.id);}
  assert.equal(canAccessPerformanceModule('reasoning',form.id,false),false);assert.equal(canAccessPerformanceModule('reasoning',form.id,true),true);
 }
 assert.equal(constructionItems.filter(q=>q.id.startsWith('dec13')).length,28);
 const addedRules=attentionForms.find(f=>f.id==='rules').items.filter(q=>q.id.includes('dec13'));
 assert.equal(addedRules.length,12);assert.equal(visualSearchItems.filter(q=>Number(q.id.split('-').at(-1))>4).length,24);
 assert.deepEqual(visualSearchStarterItems.map(q=>q.id),['visual-exact-1','visual-either-2','visual-unique-3','visual-reverse-4','visual-order-1','visual-twin-2']);
 assert.equal(canAccessPerformanceModule('reasoning','rules',false),true);
});
test('new arithmetic and spatial keys match independent solutions',()=>{
 const numeric=[2,28,150/12,180/(.8*.75),24/3+5,8*6-4,(21-5)/2,'1/10',70,24-15,25-15,4,20-56/4,1/(1/12+1/6),3*7-2,11+12-(18-3)];
 const spatial=['שורה 3, עמודה 1','דרום','2','6','שורה 2, עמודה 3','ו׳','יש שני חורים במרחק שווה משני צדי קו הקיפול.','8 יחידות'];
 const forms=reasoningForms.filter(f=>['d','e','challenge'].includes(f.id));
 for(const q of forms.flatMap(f=>f.items)){
  const n=Number(q.id.split('-').at(-1));
  if(q.domain==='numeric'){const expected=numeric[n-1];assert.equal(q.options[q.answer].match(/-?\d+(?:\.\d+)?(?:\/\d+)?/)?.[0],typeof expected==='number'?String(Number(expected.toFixed(8))):expected,q.id);}
  if(q.domain==='spatial'&&n>=9)assert.equal(q.options[q.answer],spatial[n-9],q.id);
  if(q.grid){
   // Independently map coordinates according to the authored instruction.
   const map=q.prompt.includes('נגד')?(r,c)=>[3-c,r]:q.prompt.includes('שיקוף')?(r,c)=>[r,3-c]:q.prompt.includes('חצי')?(r,c)=>[3-r,3-c]:(r,c)=>[c,3-r];
   const expected=q.grid.map(i=>map(Math.floor(i/4),i%4)).map(([r,c])=>4*r+c).sort((a,b)=>a-b);
   assert.deepEqual(q.optionGrids[q.answer],expected,q.id);
  }
 }
});
test('all added rule-switch boards independently satisfy their row predicates',()=>{
 const predicates={'זוגי':n=>n%2===0,'מעל 5':n=>n>5,'לא זוגי':n=>n%2!==0,'לא מעל 5':n=>n<=5,'בדיוק אחד':n=>(n%2===0)!==(n>5),'שניהם':n=>n%2===0&&n>5};
 const items=attentionForms.find(f=>f.id==='rules').items.filter(q=>q.id.includes('dec13'));
 assert.equal(new Set(items.map(q=>JSON.stringify(q.board))).size,12);
 for(const q of items){const counts=q.board.map(r=>r.tokens.filter(n=>predicates[r.cue](Number(n))).length);assert.equal(q.options[q.answer],String(counts.reduce((a,b)=>a+b,0)),q.id);assert.equal(new Set(q.options).size,4);}
});
function perms(a){return a.length?a.flatMap((v,i)=>perms(a.filter((_,j)=>i!==j)).map(p=>[v,...p])):[[]];}
test('new construction constraints have one solution and four mapping operations are distinct',()=>{
 const chains=[[3,1,4,0,2],[4,1,3,0,2],[2,4,1,3,0],[1,5,4,0,3,2]];
 chains.forEach((chain,i)=>{const q=constructionItems.find(q=>q.id===`dec13-build-process-${i+1}`);const candidates=perms(q.options.map((_,n)=>n)).filter(p=>chain.slice(1).every((v,j)=>p.indexOf(chain[j])<p.indexOf(v)));assert.deepEqual(candidates,[q.correct]);});
 const constraints=[
  p=>p[0]===2&&p.indexOf(1)===p.indexOf(4)+1&&p.indexOf(3)>p.indexOf(1)&&p.indexOf(3)<p.indexOf(0),
  p=>p[2]===2&&p.indexOf(0)===p.indexOf(2)-1&&p.indexOf(4)<p.indexOf(0)&&p.indexOf(1)>p.indexOf(3),
  p=>p[4]===2&&p[1]===4&&p.indexOf(1)<p.indexOf(4)&&p.indexOf(0)+1===p.indexOf(3),
  p=>p[0]===4&&p[4]===1&&p.indexOf(0)===p.indexOf(3)+1&&p.indexOf(2)>p.indexOf(4)&&p.indexOf(2)<p.indexOf(3),
 ];
 constraints.forEach((rule,i)=>{const q=constructionItems.find(q=>q.id===`dec13-build-constraint-${i+1}`);assert.deepEqual(perms([0,1,2,3,4]).filter(rule),[q.correct]);});
 const input=[[2,5,1,4],[3,8,0,6],[28,41,63,70],[-4,2,-7,0]],fn=[n=>n*n,n=>10-n,n=>Math.floor(n/10)+n%10,n=>Math.abs(n)];
 input.forEach((v,i)=>{const q=constructionItems.find(q=>q.id===`dec13-build-match-${i+1}`);assert.deepEqual(q.correct.map(j=>Number(q.options[j])),v.map(fn[i]));});
 const exact={'number-1':7,'number-2':70,'number-3':-3,'number-4':2.25,'set-1':[0,3,4],'set-2':[0,2,4],'set-3':[0,1],'set-4':[0,1,4],'path-1':[1,5,6,9,10],'path-2':[4,5,6,10,11,12,8],'path-3':[2,5,6,9,10,11,15],'path-4':[1,2,5,6,7,9,10]};
 for(const [key,value] of Object.entries(exact)){const q=constructionItems.find(q=>q.id==='dec13-build-'+key);assert.deepEqual(q.correct,Array.isArray(value)?value.toSorted((a,b)=>a-b):value,key);}
 for(let n=1;n<=4;n++){
  const q=constructionItems.find(q=>q.id===`dec13-build-grid-${n}`),source=new Set(q.source),result=[];
  for(let r=0;r<4;r++)for(let c=0;c<4;c++){
   const i=4*r+c;
   // Evaluate inverse coordinates for each destination, independently of authored forward mapping.
   const mirror=source.has(4*r+3-c),turn=source.has(4*(3-c)+r),half=source.has(15-i),mirrorThenTurn=source.has(4*(3-c)+3-r);
   if(n===1?source.has(i)!==mirror:n===2?source.has(i)||turn:n===3?half:mirrorThenTurn)result.push(i);
  }
  assert.deepEqual(q.correct,result,q.id);
 }
});
test('all three generated games support four levels, fresh sessions and independently solved targets',()=>{
 let state=71;const rng=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2**32;};
 for(const game of advanced.ADVANCED_LAB_IDS)for(let level=1;level<=4;level++){
  assert.equal(canAccessPerformanceModule('lab',game,false),false);assert.equal(canAccessPerformanceModule('lab',game,true),true);
  for(let k=0;k<60;k++){
   const {rounds}=advanced.makeAdvancedSession(game,level,rng);assert.equal(rounds.length,game==='reverse-memory'?8:game==='n-back'?27:24);
   if(game==='go-no-go')assert.equal(rounds.filter(r=>r.target).length,16);
   rounds.forEach((r,i)=>{
    assert.equal(r.level,level);
    if(r.kind==='reverse'){assert.equal(new Set(r.values).size,r.values.length);assert.ok(r.values.every(v=>r.options.includes(v)));if(i)assert.notEqual(advanced.roundKey(r),advanced.roundKey(rounds[i-1]));}
    if(r.kind==='nback'){assert.equal(r.target,!r.warmup&&r.stimulus===rounds[i-r.n]?.stimulus);assert.equal(r.n,level===4?Math.floor(i/9)+1:level);}
    if(r.kind==='gonogo'){const [shape,value]=r.stimulus.split(' '),n=Number(value);const expected=level===1?shape==='●':level===2?shape==='●'&&n>=5:level===3?(shape==='●'?n%2===0:n%2===1):Math.floor(i/6)%2===1?shape==='▲'&&n<5:shape==='●'&&n>=5;assert.equal(r.target,expected);if(i)assert.notEqual(r.stimulus,rounds[i-1].stimulus);}
   });
  }
  const a=advanced.makeAdvancedSession(game,level,()=>0),b=advanced.makeAdvancedSession(game,level,()=>0,a.key);assert.notEqual(a.key,b.key);
 }
});
test('metrics split positive/negative decisions, omissions and reverse-order partial positions',()=>{
 const round={kind:'nback',level:2,stimulus:'●',cue:'',target:true,warmup:false,answerMs:3000};
 let m=advanced.newCognitiveMetrics('n-back',2);
 for(const [target,response] of [[true,true],[false,true],[true,false],[true,null],[false,false],[false,null]])m=advanced.recordAdvancedTrial(m,{...round,target},response,400);
 assert.deepEqual([m.hits,m.falseAlarms,m.misses,m.omissions,m.correctRejections],[1,1,1,2,1]);
 assert.deepEqual(advanced.cognitiveTotals(m),{total:6,correct:2,skipped:2,score:33});
 assert.deepEqual(advanced.recordAdvancedTrial(m,{...round,warmup:true},null,3000),m);
 const reverse={kind:'reverse',level:1,mode:'digits',values:['1','2','3'],options:['1','2','3'],showMs:1000,answerMs:10000};
 let r=advanced.newCognitiveMetrics('reverse-memory',1);r=advanced.recordAdvancedTrial(r,reverse,['3','2','1'],600);r=advanced.recordAdvancedTrial(r,reverse,['1','2','3'],700);r=advanced.recordAdvancedTrial(r,reverse,['3'],10000);
 assert.deepEqual([r.sequenceCorrect,r.sequenceWrong,r.omissions,r.positionCorrect,r.positionTotal],[1,1,1,5,9]);assert.equal(advanced.validCognitiveMetrics(r),true);
 assert.equal(advanced.validCognitiveMetrics({...r,positionCorrect:100}),false);
});
