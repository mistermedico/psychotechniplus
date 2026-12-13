// node --experimental-strip-types scripts/verify-iq-edition-b.mjs
import assert from 'node:assert/strict';
import {editionB} from '../data/iqEditionB.ts';
import {iqForms,boardDescription} from '../data/iqTests.ts';
import {readAttempt,scoreIQ,startAttempt} from '../data/iqAttempt.ts';
const counts=[[4,4,4,4,4,4],[12,6,3,3],[6,6,6,6]];
const seen=new Set();
for(const [i,f] of editionB.entries()){
  assert.equal(f.id,iqForms[i].id);
  assert.equal(f.minutes,[16,15,18][i]);
  assert.equal(f.items.length,24);
  const now=1800000000000, a=startAttempt(f,now);
  assert.equal(a.version,3);
  a.answers[1]=2;
  assert.deepEqual(readAttempt(JSON.stringify(a),f,now+80),a);
  assert.equal(readAttempt(JSON.stringify(a),{...f,edition:2},now+80),null);
  assert.equal(readAttempt(JSON.stringify(a),f,a.deadline).ended,a.deadline);
  assert.equal(scoreIQ(f,f.items.map(item=>item.answer)).correct,24);
  assert.deepEqual([0,1,2,3].map(n=>f.items.filter(q=>q.answer===n).length),[6,6,6,6]);
  const skills=Object.groupBy(f.items,q=>q.skill);
  assert.deepEqual(Object.values(skills).map(v=>v.length),counts[i]);
  for(const [j,q] of f.items.entries()){
    const message=f.id+' '+(j+1);
    assert.equal(q.difficulty,['foundation','intermediate','advanced'][Math.floor(j/8)]);
    assert.equal(new Set(q.options).size,4,message);
    const key=JSON.stringify([q.prompt,q.stimulus,q.board,q.diagrams]);
    assert.ok(!seen.has(key) && q.explanation.length>50,message);seen.add(key);
    if(i!==2)continue;
    const n=q.boardSize;
    assert.equal(q.optionBoards.length,4);
    assert.equal(new Set(q.optionBoards.map(b=>b.join())).size,4,message);
    const source=q.board??q.diagrams.at(q.diagrams.length===2?0:-1).cells;
    for(const b of [source,...q.diagrams.map(d=>d.cells),...q.optionBoards]){
      assert.equal(new Set(b).size,b.length);
      assert.ok(b.every(x=>x>=0&&x<n*n),message);
      assert.ok(boardDescription(b,n).includes('שורה'));
    }
    // Independent implementation by rotating each matrix and its horizontal mirror.
    const matrix=b=>Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>b.includes(r*n+c)?1:0));
    const flat=m=>m.flat().flatMap((v,index)=>v?[index]:[]);
    const rotate=m=>m[0].map((_,c)=>m.map(row=>row[c]).reverse());
    function apply(b,k) {let m=matrix(b);if(k>=4)m=m.map(r=>r.reverse());for(let t=0;t<k%4;t++)m=rotate(m);return flat(m);}
    const rotations=Array.from({length:8},(_,k)=>k);
    assert.equal(new Set(rotations.map(k=>apply(source,k).join())).size,8,message);
    const g=Math.floor(j/4);
    const start=[[1,4,3,6,7,5],[4,3,2,1,5,7],[3,6,1,7,4,5]][j%4]?.[g];
    const end=[[0,0,0,0,1,3],[0,0,0,0,4,3],[0,0,0,0,0,0]][j%4]?.[g];
    if(j%4===3){
      const valid=rotations.filter(k=>[0,2].every(p=>apply(q.diagrams[p].cells,k).join()===q.diagrams[p+1].cells.join()));
      assert.equal(valid.length,1);assert.deepEqual(apply(source,valid[0]),q.optionBoards[q.answer]);
    } else {
      const mid=apply(source,start);
      assert.deepEqual(apply(mid,end),q.optionBoards[q.answer],message);
      if(j%4===2) assert.deepEqual(apply(mid,[4,1,5,2,3,6][g]),q.diagrams[1].cells,message);
    }
  }
}
const answers=editionB[1].items.map(q=>q.options[q.answer]);
for(const [index,answer] of [[0,27],[2,29],[3,162],[5,24],[6,12],[8,4],[9,21],[10,18],[13,97],[14,7],[17,70],[18,20],[20,22],[21,9],[22,54],[23,132]])assert.equal(answers[index],String(answer));
assert.equal(seen.size,72);
console.log('PASS — 72 items, keys, scoring, geometric transformations, isolated saves and timeouts');
