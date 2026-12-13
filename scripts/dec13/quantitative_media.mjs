// Read-only checks against the actual application's SVG decoding/viewport helpers.
// Rendering outputs are review artifacts outside the repository, never app assets.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {loadLocalTs} from '../lib/load-local-ts.mjs';
import {getSvgTitle, imageTitleMismatch} from '../../utils/svgTitle.ts';
import {
  svgXmlFromUri, svgIntrinsicSize, normalizeSvgViewport,
  withoutEmbeddedSvgAccessibility, imageFrameHeight,
} from '../../utils/visualMedia.ts';

const require=createRequire(import.meta.url);
const args=process.argv.slice(2);
const arg=name=>{const at=args.indexOf(name);return at<0?null:args[at+1];};
const artifact=arg('--artifact');
const output=arg('--output-dir');
assert(artifact,'--artifact is required');
const questions=JSON.parse(await fs.readFile(artifact,'utf8'));
const {auditPsychotechnicQuestion}=loadLocalTs('utils/questionQuality.ts');
for(const q of questions) {
  assert.deepEqual(auditPsychotechnicQuestion({
    questionText:q.question_text,targetIds:['target_psychometric'],topicId:'topic_quantitative',
    questionType:'quantitative',options:q.options,correctAnswer:q.correct_answer,
    explanation:q.explanation,difficulty:q.difficulty,mediaUrl:q.media_url,
  }),[],`${q.id}: production quality audit`);
}
const media=questions.filter(q=>q.media_url);
assert.equal(media.length,62);
const xmls=media.map(q=>{
  assert.equal(q.media_type,'image');
  assert.equal(getSvgTitle(q.media_url),null,`${q.id}: data label mistaken for question title`);
  assert.equal(imageTitleMismatch(q.question_text,q.media_url),null);
  const xml=svgXmlFromUri(q.media_url);
  assert(xml,`${q.id}: app decoder rejected SVG`);
  const safe=normalizeSvgViewport(withoutEmbeddedSvgAccessibility(xml));
  const size=svgIntrinsicSize(safe);
  assert(size && size.width===600 && size.height>=100,`${q.id}: invalid viewport`);
  for(const width of [280,320,390]) {
    const frame=imageFrameHeight(width,size,'question');
    assert(Number.isFinite(frame) && frame>0,`${q.id}: invalid phone frame`);
  }
  assert(!/\b(?:role|aria-label|aria-labelledby|tabindex)=/.test(safe),`${q.id}: embedded accessibility not stripped`);
  return safe;
});
if(output) {
  const sharp=require('sharp');
  await fs.mkdir(output,{recursive:true});
  const thumbs=[];
  for(let i=0;i<media.length;i++) {
    const png=await sharp(Buffer.from(xmls[i])).resize({width:600}).png().toBuffer();
    const metadata=await sharp(png).metadata();
    assert(metadata.width===600 && metadata.height>100);
    // Also exercise a narrow image, as used inside a phone question card.
    const phone=await sharp(png).resize({width:320}).png().toBuffer();
    const stats=await sharp(phone).stats();
    assert(stats.channels.some(c=>c.stdev>5),`${media[i].id}: blank visual`);
    await fs.writeFile(path.join(output,`${media[i].id}.png`),png);
    const image=await sharp(png).resize({width:420,height:290,fit:'contain',background:'#fff'}).png().toBuffer();
    thumbs.push(image);
  }
  for(let start=0;start<media.length;start+=8) {
    const count=Math.min(8,media.length-start);
    const layers=[];
    for(let n=0;n<count;n++) {
      const col=n%2,row=Math.floor(n/2),x=col*440+10,y=row*330;
      const label=`<svg xmlns="http://www.w3.org/2000/svg" width="420" height="35"><rect width="420" height="35" fill="#e9eff8"/><text x="10" y="24" font-family="Arial" font-size="18">${media[start+n].id}</text></svg>`;
      layers.push({input:Buffer.from(label),left:x,top:y});
      layers.push({input:thumbs[start+n],left:x,top:y+35});
    }
    const filename=`quantitative-sheet-${String(1+start/8).padStart(2,'0')}.png`;
    await sharp({create:{width:880,height:Math.ceil(count/2)*330,channels:3,background:'#dce3ee'}}).composite(layers).png().toFile(path.join(output,filename));
  }
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const html='<!doctype html><meta charset="utf-8"><title>Quantitative editorial review</title><style>body{font:18px Arial;direction:rtl;max-width:850px;margin:30px auto;color:#17243a}article{border:1px solid #abb8c9;padding:20px;margin:20px 0;break-inside:avoid}img{display:block;max-width:100%;width:600px;margin:15px auto}p{white-space:pre-line}code{direction:ltr;unicode-bidi:isolate}li{margin:8px 0}.answer{color:#096035}</style>' + questions.map(q=>`<article><code>${q.id}</code><p>${escape(q.question_text)}</p>${q.reading_passage?`<details><summary>נתונים נגישים</summary><p>${escape(q.reading_passage)}</p></details>`:''}${q.media_url?`<img src="${q.media_url}" alt="איור השאלה">`:''}<ol>${q.options.map(o=>`<li class="${o.isCorrect?'answer':''}">${escape(o.text)}${o.isCorrect?' ✓':''}</li>`).join('')}</ol><p>${escape(q.explanation)}</p></article>`).join('');
  await fs.writeFile(path.join(output,'quantitative-review.html'),html,'utf8');
}
console.log(JSON.stringify({qualityAudited:questions.length,checked:media.length,appDecoder:'passed',phoneWidths:[280,320,390],rendered:!!output,contactSheets:output?8:0}));
