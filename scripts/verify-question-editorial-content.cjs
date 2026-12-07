const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {prepare}=require('./prepare-reviewed-question-edit.cjs');
const {validateBank}=require('./lib/question-bank-validator.cjs');
const cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;vm.runInThisContext('(function(require,module,exports){'+out+'\n})',{filename:file})(id=>load(path.resolve(path.dirname(file),id+'.ts')),m,m.exports);return m.exports;}
const questions=load(path.join(__dirname,'../data/mockData.ts')).QUESTIONS;
const correct=q=>q.options.find(o=>o.isCorrect).text;
const {EDITORIAL_QUESTION_OVERRIDES,applyEditorialQuestionOverride}=load(path.join(__dirname,'../data/editorialQuestionOverrides.ts'));

test('reviewed bundled corrections apply only to matching originals and preserve access and eligibility',()=>{
 assert.equal(EDITORIAL_QUESTION_OVERRIDES.length,67);
 for(const edit of EDITORIAL_QUESTION_OVERRIDES){
  const original={...edit.before,id:edit.id,accessLevel:'premium',validationStatus:'pending',smartPracticeEligible:false,generalPracticeEligible:false};
  const fixed=applyEditorialQuestionOverride(original);
  for(const [field,value] of Object.entries(edit.after))assert.deepEqual(fixed[field],value,edit.id+'.'+field);
  for(const field of ['accessLevel','validationStatus','smartPracticeEligible','generalPracticeEligible'])assert.equal(fixed[field],original[field]);
  const divergent={...original,explanation:'New independently reviewed explanation'};
  assert.equal(applyEditorialQuestionOverride(divergent),divergent,edit.id+' must not overwrite divergent content');
  const bundled=questions.find(q=>q.id===edit.id);
  for(const [field,value] of Object.entries(edit.after))assert.deepEqual(bundled[field],value,edit.id+' integrated bundled content');
 }
});

const {dedupePracticeQuestions,prepareSeedQuestions}=load(path.join(__dirname,'../utils/questionSelection.ts'));
const {RETIRED_SEED_QUESTION_IDS}=load(path.join(__dirname,'../data/retiredSeedQuestions.ts'));
test('practice retains distinct classification groups and passages but rejects reordered copies',()=>{
 const base={...questions.find(q=>q.id==='q_verbal_001'),questionText:'איזו מילה יוצאת דופן בקבוצה הבאה?'};
 const first={...base,id:'a',options:[{id:'a',text:'כלב'},{id:'b',text:'שולחן'}]};
 const other={...base,id:'b',options:[{id:'a',text:'אדום'},{id:'b',text:'ריבוע'}]};
 const copy={...first,id:'copy',options:[...first.options].reverse().map((o,i)=>({...o,id:String(i)}))};
 assert.deepEqual(dedupePracticeQuestions([first,other,copy]).map(q=>q.id),['a','b']);
 assert.equal(dedupePracticeQuestions([{...base,readingPassage:'קטע ראשון'},{...base,readingPassage:'קטע אחר'}]).length,2);
 assert.match(fs.readFileSync(path.join(__dirname,'../app/practice-session.tsx'),'utf8'),/import \{ dedupePracticeQuestions \} from '..\/utils\/questionSelection'/);
});

test('seed composition excludes retired IDs before choosing canonical copies and retains every topic/access group',()=>{
 const selected=prepareSeedQuestions(questions),retired=new Set(RETIRED_SEED_QUESTION_IDS);
 assert.ok(selected.every(q=>!retired.has(q.id)));
 const groups=qs=>new Set(qs.map(q=>q.topicId+':'+q.accessLevel));
 assert.deepEqual(groups(selected),groups(questions));
 assert.equal(new Set(selected.map(q=>q.id)).size,selected.length);
 const existing=questions.find(q=>q.id===RETIRED_SEED_QUESTION_IDS[0]);
 const replacement={...existing,id:'new-reviewed-copy',targetIds:['new-target']};
 assert.deepEqual(prepareSeedQuestions([existing,replacement]).map(q=>q.id),[replacement.id]);
 assert.equal(questions.find(q=>q.id===existing.id),existing,'authoring and history IDs remain intact');
});

test('actual seedDatabase inserts missing question IDs without overwriting existing reviews',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../lib/db.ts'),'utf8');
 const start=source.indexOf('export async function seedDatabase('),end=source.indexOf('// ── Row mappers',start);
 assert.ok(start>0&&end>start);
 const compiled=ts.transpileModule(source.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const calls=[],m={exports:{}};
 const supabase={from:table=>({upsert:async(rows,options)=>{calls.push({table,rows,options});return {error:null};}})};
 vm.runInThisContext('(function(exports,QUESTIONS,TOPICS,TARGETS,supabase,prepareSeedQuestions,questionToRow){'+compiled+'\n})')(m.exports,questions,[],[],supabase,prepareSeedQuestions,q=>q);
 assert.equal((await m.exports.seedDatabase()).ok,true);
 const inserts=calls.filter(c=>c.table==='questions');assert.ok(inserts.length>0);
 for(const call of inserts)assert.deepEqual(call.options,{onConflict:'id',ignoreDuplicates:true});
 assert.deepEqual(inserts.flatMap(c=>c.rows).map(q=>q.id),prepareSeedQuestions(questions).map(q=>q.id));
});
test('every generated percentage uses the exact numerical answer, including pending seeds',()=>{
 const rows=questions.filter(q=>/q_exp_(?:admin_pending_)?quant_percent_/.test(q.id));assert.equal(rows.length,44);
 for(const q of rows){const [,percent,total]=q.questionText.match(/(\d+)% מתוך (\d+)/);const expected=Number(percent)*Number(total)/100;assert.ok(Math.abs(Number(correct(q))-expected)<1e-9,q.id);assert.ok(q.explanation.includes(String(Number(expected.toFixed(2)))),q.id);}
});
test('fraction distractors are unequal even when represented by different fractions',()=>{
 for(const id of ['q_quant_059','q_quant_087']){const q=questions.find(q=>q.id===id);const values=q.options.map(o=>{const[a,b]=o.text.split('/').map(Number);return a/b;});assert.equal(new Set(values).size,4,id);assert.equal(values[q.options.findIndex(o=>o.isCorrect)],.3);}
});
test('hat puzzle permits uncertainty and independently determines B as blue',()=>{
 const q=questions.find(q=>q.id==='q_logic_030');assert.match(q.questionText,/לפחות אחד מהכובעים כחול/);assert.doesNotMatch(q.questionText,/בדיוק שני/);
 const worlds=[];for(const a of [0,1])for(const b of [0,1])for(const c of [0,1])if(a+b+c>0)worlds.push([a,b,c]);
 const possible=worlds.filter(([a,b,c])=>c===0&&new Set(worlds.filter(w=>w[1]===b&&w[2]===c).map(w=>w[0])).size>1);
 assert.ok(possible.length>0);assert.ok(possible.every(w=>w[1]===1));assert.equal(correct(q),'כחול');
});
test('triangle counterclockwise rotation follows vertex coordinates and has one matching option',()=>{
 const vertices={'◢':[[1,0],[1,1],[0,1]],'◣':[[0,0],[0,1],[1,1]],'◥':[[0,0],[1,0],[1,1]],'◤':[[0,0],[1,0],[0,1]]};
 const canonical=points=>points.map(p=>p.join(',')).sort().join(';');
 const q=questions.find(q=>q.id.startsWith('q_exp_spatial_rotation')&&q.questionText.includes('◢'));
 const result=canonical(vertices['◢'].map(([x,y])=>[y,1-x]));
 const matches=q.options.filter(o=>canonical(vertices[o.text])===result);assert.equal(matches.length,1);assert.equal(correct(q),matches[0].text);
});
test('cube strip folding makes faces two positions apart opposite',()=>{
 // Fold a vertical strip by rotating its normal 90 degrees around the x axis.
 const normals=[[0,0,1]];for(let i=1;i<4;i++){const[x,y,z]=normals.at(-1);normals.push([x,-z,y]);}
 const opposite=(a,b)=>a.every((v,i)=>v===-b[i]);assert.ok(opposite(normals[0],normals[2]));assert.ok(!opposite(normals[0],normals[3]));
 const q=questions.find(q=>q.id.startsWith('q_exp_spatial_folding')&&q.questionText.includes('ארבעה ריבועים בטור'));assert.equal(correct(q),'הראשון והשלישי בטור');
});
test('shape matrices and transformations contain distinct usable distractors',()=>{
 const rows=questions.filter(q=>/^q_exp_spatial_(matrix|transform_more|rotation)_/.test(q.id));
 for(const q of rows){assert.equal(new Set(q.options.map(o=>o.text)).size,4,q.id);assert.ok(q.options.every(o=>!o.text.includes('מסיח')),q.id);}
 const z=rows.find(q=>q.questionText.includes('צורת Z'));assert.equal(correct(z),'Z הפוכה בכתב מראה');
});
test('different classification groups are not duplicate questions; reordered identical groups are',()=>{
 const base={...questions.find(q=>q.id==='q_quant_059'),id:'classification-a',questionText:'איזו מילה יוצאת דופן בקבוצה הבאה?',options:[{id:'a',text:'כלב',isCorrect:true},{id:'b',text:'שולחן',isCorrect:false}]};
 const different={...base,id:'classification-b',options:[{id:'a',text:'אדום',isCorrect:true},{id:'b',text:'ריבוע',isCorrect:false}]};
 assert.ok([...validateBank([base,different]).results.values()].every(r=>!r.errors.some(e=>e.includes('כפולה'))));
 const reordered={...base,id:'classification-c',options:[...base.options].reverse()};assert.ok(validateBank([base,reordered]).errorCount>=2);
});
test('review preparation rejects stale snapshots, overlapping conflicts and protected field changes',()=>{
 const q={id:'q',row_revision:4,content_revision:2,taxonomy:null,difficulty:3,question_text:'Before',explanation:'Explanation',reading_passage:null,options:[{id:'a',text:'1',isCorrect:true},{id:'b',text:'2',isCorrect:false}],correct_answer:'a'};
 const r={id:'q',reason:'Reviewed',before:{question_text:'Before'},after:{question_text:'After'}};
 assert.equal(prepare([q],[r]).length,1);
 assert.throws(()=>prepare([q],[{...r,before:{question_text:'Stale'}}]),/Snapshot mismatch/);
 assert.throws(()=>prepare([q],[r,{...r,after:{question_text:'Different'}}]),/Conflicting/);
 assert.throws(()=>prepare([q],[{...r,before:{validation_status:'pending'},after:{validation_status:'validated'}}]),/Forbidden field/);
 assert.throws(()=>prepare([q],[{...r,before:{correct_answer:'a'},after:{correct_answer:'b'}}]),/Answer mismatch/);
 assert.equal(prepare([q],[r,r]).length,1);
});
