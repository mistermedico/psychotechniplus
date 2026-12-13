// Offline preparation only. Pass a directory with four generated JSON files,
// a fresh pre-import snapshot live-before.json, and the server-side digest
// of that snapshot. Also supply the deleted IDs that match the exp26 namespace.
import {loadLocalTs} from '../lib/load-local-ts.mjs';
import {guardQuestionImport} from '../lib/question-import-guard.cjs';
import {validateBank} from '../lib/question-bank-validator.cjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const {TAXONOMY_SKILLS:skills,TAXONOMY_SUBSKILLS:subs}=loadLocalTs('data/questionTaxonomy.ts');
const {auditPsychotechnicQuestion}=loadLocalTs('utils/questionQuality.ts');
const {ensureSpatialVisualAssets}=loadLocalTs('utils/spatialVisualAssets.ts');
const [dir,digest,deletedJson]=process.argv.slice(2);
const fixtureOnly=digest==='--verify-only';
const deleted=fixtureOnly?[]:JSON.parse(deletedJson);
assert.ok(Array.isArray(deleted));
const load=name=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8'));
const md5=s=>createHash('md5').update(s).digest('hex');
const before=fixtureOnly?[]:load('live-before').sort((a,b)=>a.id<b.id?-1:1);
if(!fixtureOnly)assert.equal(md5(before.map(q=>md5([q.id,q.question_text,q.validation_status].join('\x1f'))).join('')),digest);
assert.notEqual(process.env.FORCE_OVERWRITE_QUESTIONS,'1');
assert.notEqual(process.env.ALLOW_INVALID_QUESTIONS,'1');
const rows=[];
const quotas={logic:[12,50,38,30],verbal:[8,30,22,18],quantitative:[60,120,60,72],spatial:[40,100,60,60]};
for(const [subject,quota] of Object.entries(quotas)){
 const raw=load(subject);
 const counts=[0,0,0,0];
 for (const [idx,item] of raw.entries()){
   const {id,subskillId,family,question_text,options,correct_answer,explanation,media_url=null,media_type=null,
     explanation_image_url=null,reading_passage=null,difficulty,access_level}=item;
   assert.equal(id,'exp26_'+subject+'_'+String(idx+1).padStart(3,'0'));
   const sub=subs.find(s=>s.id===subskillId);
   assert.ok(sub,id+' unknown subskill '+subskillId);
   const skill=skills.find(s=>s.id===sub.skillId);
   const topic_id='topic_'+subject;
   assert.equal(skill.domainId,topic_id,id);
   assert.ok(Number.isInteger(difficulty)&&difficulty>=1&&difficulty<=10,id);
   assert.ok(['free','premium'].includes(access_level),id);
   assert.ok(/[א-ת]/.test(question_text)&&/[א-ת]/.test(explanation),id);
   assert.ok(!JSON.stringify(item).match(/[\uFFFD\u202D\u202E]/),id);
   assert.equal(options.length,4,id);
   assert.ok(options.every(o=>!!o.imageUrl) || options.every(o=>!o.imageUrl),id);
   assert.equal(options.find(o=>o.isCorrect)?.id,correct_answer,id);
   const question_type=subject==='spatial'?'shapes':
     subject==='verbal'&&reading_passage?'reading_comprehension':subject;
   const taxonomy={method:'authoring_blueprint',skillId:skill.id,version:1,domainId:topic_id,
     evidence:sub.label,familyId:subskillId+':'+family,confidence:1,subskillId,
     classifiedAt:'2026-12-13T00:00:00.000Z',classifiedBy:'expansion-2026-12',responseFormat:'single_choice',
     contentRevision:1,editorialDifficulty:difficulty,calibratedDifficulty:null,classificationStatus:'rule_based'};
   const row={id,target_ids:['target_psychometric'],topic_id,subtopic_id:subskillId,question_type,
     question_text,reading_passage,media_url,media_type,options,correct_answer,explanation,difficulty,
     access_level,validation_status:'validated',smart_practice_eligible:true,general_practice_eligible:true,
     explanation_image_url,taxonomy};
   // Exercise the same normalization as rowToQuestion before filtering the bank.
   const normalized=ensureSpatialVisualAssets({id,questionText:question_text,targetIds:row.target_ids,topicId:topic_id,
     subtopicId:subskillId,questionType:question_type,options,correctAnswer:correct_answer,explanation,difficulty,
     mediaUrl:media_url,mediaType:media_type,explanationImageUrl:explanation_image_url});
   assert.equal(normalized.correctAnswer,correct_answer,id);
   assert.deepEqual(normalized.options,options,id);
   const issues=auditPsychotechnicQuestion(normalized);
   assert.deepEqual(issues,[],id);
   counts[difficulty<4?0:difficulty<8?1:2]++;
   if(access_level==='free')counts[3]++;
   rows.push(row);
 }
 assert.deepEqual(counts,quota,subject);
 console.log(subject,counts);
}
assert.equal(new Set(rows.map(r=>r.id)).size,600);
const snapshot={
 from(table){return {select(){return {range(from,to){assert.equal(table,'questions');return {data:before.slice(from,to+1)};},
 eq(k,v){assert.equal(table,'admin_state');assert.equal(k,'key');assert.equal(v,'deleted_question_ids');
 return {maybeSingle(){return {data:{value:deleted}};}};}};}};}
};
const checked=await guardQuestionImport(snapshot,rows);
assert.equal(checked.length,600);
const report=validateBank(checked,{existing:before.filter(q=>q.validation_status==='validated')});
console.log('validator',report.errorCount,report.warningCount);
for(const [id,r] of report.results)for(const message of r.warnings??[]){
  if(!id.startsWith('exp26_spatial_')||!message.startsWith('לכל תשובה יש גם טקסט וגם תמונה'))throw Error(id+' '+message);
}
const payload=JSON.stringify(checked);
// This snapshot includes answer images and all solution stages. Static verification
// does not create an import artifact or supply any live database credentials.
assert.equal(createHash('sha256').update(payload).digest('hex'),'f3293dae6b60314264e535e88dc9f1418488bfbf1bbe909f30020d9ffe7f9c62');
if(!fixtureOnly)fs.writeFileSync(path.join(dir,'reviewed.json'),payload);
console.log('600 questions pass production readiness checks and import guard.');
