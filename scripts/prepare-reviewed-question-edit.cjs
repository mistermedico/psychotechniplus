#!/usr/bin/env node
'use strict';
// File-only preparation. Never connects to a database. Review preflight.sql before
// applying apply.sql; each apply/rollback file is atomic and rejects stale rows.
const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { createHash } = require('node:crypto');
const FIELDS = ['question_text', 'reading_passage', 'options', 'correct_answer', 'explanation'];
const equal = (a,b) => isDeepStrictEqual(a,b);
function prepare(snapshot, reviews) {
  const original = new Map(snapshot.map(q=>[q.id,q]));
  if (original.size !== snapshot.length) throw Error('Snapshot has duplicate IDs');
  const merged = new Map();
  for (const review of reviews) {
    const q = original.get(review.id);
    if (!q || !Number.isSafeInteger(Number(q.row_revision))) throw Error(`Missing snapshot/revision: ${review.id}`);
    if (!review.reason || !review.before || !review.after) throw Error(`Incomplete review: ${review.id}`);
    const keys = Object.keys(review.after);
    if (!keys.length || !equal([...keys].sort(),Object.keys(review.before).sort())) throw Error(`Unbalanced review: ${review.id}`);
    const item=merged.get(q.id) ?? {id:q.id,reasons:[],before:{},after:{},rowRevision:Number(q.row_revision),contentRevision:q.content_revision,taxonomy:q.taxonomy,difficulty:q.difficulty};
    for (const key of keys) {
      if (!FIELDS.includes(key)) throw Error(`Forbidden field: ${key}`);
      if (!equal(q[key], review.before[key])) throw Error(`Snapshot mismatch: ${q.id}.${key}`);
      if (key in item.after && !equal(item.after[key],review.after[key])) throw Error(`Conflicting reviews: ${q.id}.${key}`);
      if (!equal(review.before[key],review.after[key])) {item.before[key]=q[key];item.after[key]=review.after[key];}
    }
    item.reasons.push(review.reason);merged.set(q.id,item);
  }
  const changes=[...merged.values()].filter(x=>Object.keys(x.after).length);
  for(const c of changes){
    const q={...original.get(c.id),...c.after};
    if(!q.question_text?.trim()||!q.explanation?.trim())throw Error(`Empty content: ${c.id}`);
    if(!Array.isArray(q.options)||q.options.length<2||new Set(q.options.map(o=>o.id)).size!==q.options.length)throw Error(`Invalid options: ${c.id}`);
    const correct=q.options.filter(o=>o.isCorrect===true);
    if(correct.length!==1||correct[0].id!==q.correct_answer)throw Error(`Answer mismatch: ${c.id}`);
  }
  return changes;
}
function payload(changes) {
  const json=JSON.stringify(changes), tag='$review_'+createHash('sha256').update(json).digest('hex').slice(0,16)+'$';
  return `${tag}${json}${tag}::jsonb`;
}
function nextTaxonomy(c,revision){return c.taxonomy===null?null:{...c.taxonomy,contentRevision:revision,editorialDifficulty:c.difficulty};}
function revisionSteps(c){return c.taxonomy===null?1:2;}
function preflight(changes){
  return `WITH changes AS (SELECT value AS c FROM jsonb_array_elements(${payload(changes)})), states AS (
 SELECT c->>'id' AS id, CASE WHEN q.id IS NULL THEN 'missing'
 WHEN q.row_revision=(c->>'rowRevision')::bigint AND to_jsonb(q) @> (c->'before') THEN 'ready'
 WHEN q.row_revision=(c->>'rowRevision')::bigint+CASE WHEN c->'taxonomy'='null'::jsonb THEN 1 ELSE 2 END
  AND q.content_revision=(c->>'contentRevision')::integer+1 AND to_jsonb(q) @> (c->'after') THEN 'already_applied'
 ELSE 'conflict' END AS state FROM changes LEFT JOIN public.questions q ON q.id=c->>'id')
 SELECT state,count(*),jsonb_agg(id ORDER BY id) FILTER(WHERE state IN ('missing','conflict')) AS ids FROM states GROUP BY state;\n`;
}
function mutation(changes,rollback=false){
  const list=rollback?changes.map(c=>({...c,before:c.after,after:c.before,rowRevision:c.rowRevision+revisionSteps(c),contentRevision:c.contentRevision+1})):changes;
  return `BEGIN;
DO $review_body$
DECLARE c jsonb; current_row jsonb; next_row public.questions; changed integer:=0; skipped integer:=0;
BEGIN
 FOR c IN SELECT value FROM jsonb_array_elements(${payload(list)}) LOOP
  SELECT to_jsonb(q) INTO current_row FROM public.questions q WHERE q.id=c->>'id' FOR UPDATE;
  IF current_row IS NULL THEN RAISE EXCEPTION 'Missing question %', c->>'id'; END IF;
  IF (current_row->>'row_revision')::bigint=(c->>'rowRevision')::bigint+(CASE WHEN c->'taxonomy'='null'::jsonb THEN 1 ELSE 2 END)
    AND (current_row->>'content_revision')::integer=(c->>'contentRevision')::integer+1
    AND current_row @> (c->'after') THEN skipped:=skipped+1; CONTINUE; END IF;
  IF (current_row->>'row_revision')::bigint<>(c->>'rowRevision')::bigint
    OR (current_row->>'content_revision')::integer<>(c->>'contentRevision')::integer
    OR NOT (current_row @> (c->'before')) THEN RAISE EXCEPTION 'Stale reviewed question %', c->>'id'; END IF;
  SELECT * INTO next_row FROM jsonb_populate_record(NULL::public.questions,current_row || (c->'after'));
  UPDATE public.questions SET question_text=next_row.question_text,reading_passage=next_row.reading_passage,
   options=next_row.options,correct_answer=next_row.correct_answer,explanation=next_row.explanation
   WHERE id=c->>'id';
  -- Preserve the reviewed skill/family of this text edit. This does not touch
  -- editorial_review or visual QA records: their old content binding stays stale.
  IF c->'taxonomy'<>'null'::jsonb THEN
   UPDATE public.questions SET taxonomy=(c->'taxonomy') || jsonb_build_object(
    'contentRevision',content_revision,'editorialDifficulty',difficulty) WHERE id=c->>'id';
  END IF;
  changed:=changed+1;
 END LOOP;
 RAISE NOTICE 'Reviewed questions: % changed, % already applied',changed,skipped;
END; $review_body$;
COMMIT;\n`;
}
function verification(changes){
 return `WITH changes AS (SELECT value AS c FROM jsonb_array_elements(${payload(changes)}))
 SELECT count(*) AS expected,count(q.id) AS found,
 count(*) FILTER(WHERE to_jsonb(q) @> (c->'after')) AS content_matches,
 count(*) FILTER(WHERE q.content_revision=(c->>'contentRevision')::integer+1) AS revision_matches,
 count(*) FILTER(WHERE q.row_revision=(c->>'rowRevision')::bigint+CASE WHEN c->'taxonomy'='null'::jsonb THEN 1 ELSE 2 END) AS row_revision_matches,
 count(*) FILTER(WHERE q.taxonomy IS NOT DISTINCT FROM CASE WHEN c->'taxonomy'='null'::jsonb THEN NULL ELSE (c->'taxonomy') || jsonb_build_object('contentRevision',q.content_revision,'editorialDifficulty',q.difficulty) END) AS taxonomy_matches
 FROM changes LEFT JOIN public.questions q ON q.id=c->>'id';\n`;
}
module.exports={prepare,preflight,mutation,verification,nextTaxonomy,revisionSteps};
if(require.main===module){
 const args=process.argv.slice(2),arg=name=>args[args.indexOf(name)+1];
 if(!args.includes('--snapshot')||!args.includes('--reviews')||!args.includes('--out'))throw Error('Usage: --snapshot export.json --reviews a.json,b.json --out directory');
 const snapshot=JSON.parse(fs.readFileSync(arg('--snapshot'),'utf8'));
 const reviews=arg('--reviews').split(',').flatMap(file=>JSON.parse(fs.readFileSync(file,'utf8')));
 const changes=prepare(snapshot,reviews),out=path.resolve(arg('--out'));fs.mkdirSync(out,{recursive:true});
 for(const [name,body] of Object.entries({'preflight.sql':preflight(changes),'apply.sql':mutation(changes),'rollback.sql':mutation(changes,true),'verify.sql':verification(changes)})){
  if(Buffer.byteLength(body)>1_950_000)throw Error(`${name} exceeds connector limit; split reviews into independent batches`);
  fs.writeFileSync(path.join(out,name),body);
 }
 fs.writeFileSync(path.join(out,'reviewed-plan.json'),JSON.stringify(changes,null,2));
 const ids=new Set(changes.map(c=>c.id));fs.writeFileSync(path.join(out,'backup.json'),JSON.stringify(snapshot.filter(q=>ids.has(q.id)),null,2));
 fs.writeFileSync(path.join(out,'expected-after.json'),JSON.stringify(snapshot.map(q=>{const c=changes.find(c=>c.id===q.id);return c?{...q,...c.after,taxonomy:nextTaxonomy(c,c.contentRevision+1),row_revision:c.rowRevision+revisionSteps(c),content_revision:c.contentRevision+1}:q;})));
 console.log(JSON.stringify({changes:changes.length,out,applyBytes:fs.statSync(path.join(out,'apply.sql')).size}));
}
