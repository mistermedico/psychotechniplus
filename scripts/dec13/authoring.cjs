'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');

function rank(value) {
  return createHash('sha256').update(value).digest('hex');
}

function writeBank(subject, items, [basic, middle, advanced], freeCount) {
  assert.equal(items.length, basic + middle + advanced);
  const positions = items.map((_, i) => i % 4);
  // Stable keys across reruns; keep four possible answer positions equally frequent.
  const order = items.map((_,i)=>i).sort((i,j)=>rank('slot'+i).localeCompare(rank('slot'+j)));
  const difficultyOrder = items.map((_,i)=>i).sort((i,j)=>items[i].weight-items[j].weight || i-j);
  const selected = new Set();
  for (const family of new Set(items.map(q => q.family))) {
    selected.add(items.findIndex(q=>q.family===family));
  }
  assert.ok(selected.size <= freeCount);
  for(const index of order) if(selected.size<freeCount) selected.add(index);
  const result=items.map((item, index) => {
    const {weight, family, subskillId, question_text, choices, explanation, ...rest} = item;
    const id='exp26_'+subject+'_'+String(index+1).padStart(3,'0');
    assert.equal(new Set(choices).size,4,id);
    assert.ok(choices.every(x=>typeof x==='string' && x.trim().length),id);
    assert.ok(explanation.length>=45 && question_text.length>=15,id);
    const key=positions[order.indexOf(index)];
    const distractors=choices.slice(1).sort((a,b)=>rank(id+a).localeCompare(rank(id+b)));
    distractors.splice(key,0,choices[0]);
    const options=distractors.map((text,i)=>({id:'abcd'[i],text,isCorrect:i===key}));
    const position=difficultyOrder.indexOf(index);
    const difficulty=position<basic?1+Math.floor(position*3/basic):
      position<basic+middle?4+Math.floor((position-basic)*4/middle):8+Math.floor((position-basic-middle)*3/advanced);
    return {id,subskillId,family,question_text,...rest,options,correct_answer:options[key].id,explanation,
      difficulty,access_level:selected.has(index)?'free':'premium'};
  });
  assert.equal(new Set(result.map(q=>q.question_text)).size,result.length);
  const output=process.argv[2];
  if(!output)throw Error('Provide an output directory for the reviewed import.');
  fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,subject+'.json'),JSON.stringify(result,null,2)+'\n');
  console.log(subject,result.length,'items',selected.size,'free');
}
module.exports={writeBank};
