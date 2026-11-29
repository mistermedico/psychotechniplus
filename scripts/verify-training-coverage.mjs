import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {validateBank,formatReport}=require('./lib/question-bank-validator.cjs');
const rows=JSON.parse(readFileSync(new URL('../data/training-coverage-pack-20261128.json',import.meta.url),'utf8'));
const marked=q=>q.options.find(o=>o.id===q.correct_answer);
test('104 new rows pass the production bank validator, access and coverage checks',()=>{
 const r=validateBank(rows);assert.equal(r.errorCount,0,formatReport(r));
 assert.equal(rows.length,104);
 assert.equal(new Set(rows.map(q=>q.id)).size,104);
 assert.equal(new Set(rows.map(q=>q.question_text)).size,104);
 for(const topic of ['verbal','quantitative','logic','spatial']){
  const group=rows.filter(q=>q.topic_id==='topic_'+topic);
  assert.ok(group.length>=24);
  assert.deepEqual([0,1,2,3].map(i=>group.filter(q=>q.options[i].isCorrect).length),Array(4).fill(group.length/4));
 }
 for(const q of rows){
  assert.equal(q.validation_status,'validated');assert.equal(q.access_level,'free');assert.equal(q.difficulty,6);
  assert.deepEqual(q.target_ids,['target_psychometric']);assert.ok(q.general_practice_eligible&&q.smart_practice_eligible);
  assert.equal(q.options.filter(o=>o.isCorrect).length,1);
  assert.ok(marked(q)?.isCorrect);assert.ok(q.explanation.length>=25);
 }
});
test('all 24 quantitative items have independently recomputed answer keys',()=>{
 const q=rows.filter(q=>q.topic_id==='topic_quantitative');
 const expected=[250*1.2*.8,1/(1/6+1/12),48*2/3*3/4,5*12,2*(8+12),22+19-(36-7),(70+25)/5,(147/3-1)*(147/3+1),15/4*12*3,'2/15',(28-8)/2,((((5*2-3)*2-3)*2-3)*2-3),138/1.15,63,Math.sqrt(4),Array.from({length:14},(_,i)=>71+i).find(x=>x%4===0&&x%6===0&&x%7!==0),(50-18)*5/2,9*12/2,360/(180/90+180/60),50*.48-40*.4,5+1,(87-75*.4)/.6,(8+10),16*1.25*10*.8];
 assert.equal(expected.length,q.length);
 q.forEach((item,i)=>{const actual=marked(item).text; if(typeof expected[i]==='string')assert.equal(actual,expected[i],item.id);else assert.ok(Math.abs(Number(actual)-expected[i])<1e-8,item.id);});
});
test('every generated ordering item has exactly one option satisfying its constraints',()=>{
 const q=rows.filter(q=>q.topic_id==='topic_logic').slice(0,12);
 for(const item of q){
  const ruleText=item.question_text.split('הכללים הם: ')[1].split('. איזה סדר')[0];
  const constraints=ruleText.split('; ');
  const valid=option=>{
   const order=option.text.split(' ← ');
   return constraints.every(c=>{
    if(c.includes(' מיד אחרי ')){const [y,x]=c.split(' מיד אחרי ');return order.indexOf(y)===order.indexOf(x)+1;}
    const [x,y]=c.split(' לפני ');return order.indexOf(x)<order.indexOf(y);
   });
  };
  assert.equal(item.options.filter(valid).length,1,item.id);
  assert.ok(valid(marked(item)),item.id);
 }
});
function decodeGrid(uri){
 const xml=decodeURIComponent(uri.split(',').slice(1).join(','));
 const cells=[...xml.matchAll(/<rect x="(\d+)" y="(\d+)" width="35" height="35" rx="3" fill="([^"]+)"/g)];
 assert.equal(cells.length,16);
 return cells.filter(x=>x[3]==='#222E55').map(x=>[ (Number(x[2])-15)/40,(Number(x[1])-15)/40 ]);
}
const key=coords=>coords.map(([r,c])=>r*4+c).sort((a,b)=>a-b).join(',');
test('all 24 visual answer keys independently match transformations of actual rendered grids',()=>{
 const q=rows.filter(q=>q.topic_id==='topic_spatial');
 const originals=new Set();
 for(const item of q){
  const start=decodeGrid(item.media_url);
  assert.ok(!originals.has(key(start)));originals.add(key(start));
  let target;
  if(item.question_text.includes('סיבוב של 180°')) target=start.map(([r,c])=>[3-r,3-c]);
  else if(item.question_text.includes('שיקוף ימין–שמאל ולאחריו סיבוב')) target=start.map(([r,c])=>[3-c,3-r]);
  else target=start.map(([r,c])=>[c,r]);
  const options=item.options.map(o=>key(decodeGrid(o.imageUrl)));
  assert.equal(new Set(options).size,4,item.id);
  assert.equal(options.filter(x=>x===key(target)).length,1,item.id);
  assert.equal(key(decodeGrid(marked(item).imageUrl)),key(target),item.id);
 }
});


test('bank quality handles numeric signs, equivalent answers, and reading/visual context',()=>{
 const base={id:'test',question_text:'בחר את התוצאה הנכונה של החישוב.',topic_id:'topic_quantitative',question_type:'multiple_choice',difficulty:5,explanation:'הסבר לדוגמה עבור בדיקת התקינות בלבד.',correct_answer:'a'};
 const option=(id,text,extra={})=>({id,text,isCorrect:id==='a',...extra});
 const check=(options,extra={})=>validateBank([{...base,options,...extra}]);
 assert.equal(check([option('a','-32'),option('b','32'),option('c','1.2'),option('d','12')]).errorCount,0);
 assert.ok(check([option('a','1/2'),option('b','0.5'),option('c','2'),option('d','4')]).errorCount>0);
 assert.ok(check([option('a','50%'),option('b','0.5'),option('c','2'),option('d','4')]).errorCount>0);
 const options=[option('a','ראשונה'),option('b','שנייה'),option('c','שלישית'),option('d','רביעית')];
 assert.ok(check(options,{question_type:'reading_comprehension'}).errorCount>0);
 assert.equal(validateBank([{...base,id:'a',question_type:'reading_comprehension',reading_passage:'קטע ראשון מלא עם הקשר שונה.',options},{...base,id:'b',question_type:'reading_comprehension',reading_passage:'קטע שני מלא עם הקשר אחר.',options}]).errorCount,0);
 const visualOptions=['A','B','C','D'].map((v,i)=>option('abcd'[i],'',{imageUrl:'https://example.test/'+v+'.png'}));
 assert.equal(check(visualOptions,{question_type:'shapes',media_url:'https://example.test/figure.png'}).errorCount,0);
 const duplicate=validateBank([{...base,id:'q1',question_text:'מה האיבר הבא בסדרה? 5, 10, 20, 40, ___',options},{...base,id:'q2',question_text:'מהו האיבר הבא בסדרה? 5, 10, 20, 40, ___',options,topic_id:'topic_logic'}]);
 assert.ok(duplicate.warningCount>=2);
});
