import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spatialAdvancedItems as items } from '../data/iqSpatialAdvanced.ts';

// Independently drawn destination tables, not imported authoring transforms.
const I = [0,1,2,3,4,5,6,7,8];
const R = [2,5,8,1,4,7,0,3,6];
const L = [6,3,0,7,4,1,8,5,2];
const H = [8,7,6,5,4,3,2,1,0];
const V = [2,1,0,5,4,3,8,7,6];
const F = [6,7,8,3,4,5,0,1,2];
const D = [0,3,6,1,4,7,2,5,8];
const A = [8,5,2,7,4,1,6,3,0];
const right = [1,2,0,4,5,3,7,8,6];
const down = [3,4,5,6,7,8,0,1,2];
const rowShift = [0,1,2,4,5,3,8,6,7];
const dihedral = [I,R,L,H,V,F,D,A];
const key = cells => [...cells].sort((a,b)=>a-b).join(',');
const same = (a,b) => key(a) === key(b);
const move = (cells,...maps) => maps.reduce((b,m)=>b.map(n=>m[n]),cells).sort((a,b)=>a-b);
const allBoards = Array.from({length:512},(_,mask)=>I.filter(n=>mask & (1<<n)));
function namedMove(text) {
  if (text.includes('חצי סיבוב')) return H;
  if (text.includes('נגד כיוון')) return L;
  if (text.includes('בכיוון השעון')) return R;
  if (text.includes('מהפינה השמאלית העליונה')) return D;
  if (text.includes('מהפינה הימנית העליונה')) return A;
  if (text.includes('האופקי')) return F;
  if (text.includes('האנכי')) return V;
  if (text.includes('ללא שינוי')) return I;
  if (text.includes('ימינה')) return right;
  if (text.includes('מטה')) return down;
  throw Error('Unknown authored operation: '+text);
}
function uniqueAnswer(q,valid) {
  const matches=valid.flatMap((v,i)=>v?[i]:[]);
  assert.deepEqual(matches,[q.answer],q.kind+': exactly one independently valid answer');
}
const pictureMatches=(q,expected)=>q.optionBoards.map(b=>same(b,expected));

test('24 varied progressive items have balanced keys, valid distinct diagrams and full explanations',()=>{
  assert.equal(items.length,24);
  assert.deepEqual([0,1,2,3].map(p=>items.filter(q=>q.answer===p).length),[6,6,6,6]);
  assert.deepEqual(items.map(q=>q.difficulty),[...Array(8).fill('foundation'),...Array(8).fill('intermediate'),...Array(8).fill('advanced')]);
  assert.ok(new Set(items.map(q=>q.kind)).size>=18);
  assert.equal(new Set(items.map(q=>q.skill)).size,3);
  for(const q of items){
    assert.equal(q.options.length,4);
    assert.equal(new Set(q.options).size,4);
    assert.ok(q.explanation.length>=120);
    assert.match(q.explanation,/\([1-3],[1-3]\)/,'Every explanation includes a concrete cell coordinate');
    const grids=[...(q.board?[q.board]:[]),...(q.optionBoards??[]),...(q.diagrams??[]).map(d=>d.cells)];
    for(const b of grids){assert.equal(new Set(b).size,b.length);assert.ok(b.length>0&&b.every(n=>Number.isInteger(n)&&n>=0&&n<9));}
    if(q.optionBoards){assert.equal(q.optionBoards.length,4);assert.equal(new Set(q.optionBoards.map(key)).size,4);}
    for(const d of q.diagrams??[])assert.ok(d.label.trim());
  }
});

const solvers=[
  q=>pictureMatches(q,move(q.board,R)),
  q=>pictureMatches(q,move(q.board,V)),
  q=>q.options.map(s=>same(move(q.board,namedMove(s)),q.diagrams[0].cells)),
  q=>q.optionBoards.map(b=>same(move(b,R),q.board)),
  q=>q.optionBoards.map(b=>same(move(b,V),b)),
  q=>pictureMatches(q,move(q.board,D)),
  q=>q.optionBoards.map(b=>same(move(b,R),b)),
  q=>q.options.map(s=>same(move(q.board,namedMove(s)),q.diagrams[0].cells)),
  q=>pictureMatches(q,move(q.board,R,V)),
  q=>q.optionBoards.map(b=>same(move(q.board,R),b)&&same(move(b,F),q.diagrams[0].cells)),
  q=>q.options.map(s=>allBoards.every(b=>same(move(b,R,R),move(b,namedMove(s))))),
  q=>{
    const rules=dihedral.filter(m=>same(move(q.diagrams[0].cells,m),q.diagrams[1].cells));
    assert.equal(rules.length,1,'Analogy example identifies one dihedral transformation');
    return pictureMatches(q,move(q.board,rules[0]));
  },
  q=>q.optionBoards.map(b=>!dihedral.some(m=>same(move(q.board,m),b))),
  q=>q.optionBoards.map(b=>same(move(b,V,R),q.board)),
  q=>{
    assert.ok(same(move(q.board,V),q.diagrams[0].cells));
    assert.ok(same(move(q.board,V,F),q.diagrams[1].cells));
    return pictureMatches(q,move(q.board,V,F,V));
  },
  q=>q.options.map(s=>same(move(q.board,namedMove(s)),q.board)),
  q=>{
    const first=move(q.board,R,V),second=move(q.board,V,R);
    return q.options.map(s=>s.includes('חצי סיבוב')?same(move(first,H),second):s.includes('שיקוף אנכי')?same(move(first,V),second):s.includes('זהות')?same(first,second):second.length>first.length);
  },
  q=>q.options.map(s=>same(move(q.board,D,namedMove(s),V),q.board)),
  q=>q.optionBoards.map(b=>[R,V].some(m=>same(move(q.board,m),b))&&[R,D].some(m=>same(move(b,m),q.diagrams[0].cells))),
  q=>pictureMatches(q,move(q.board,rowShift)),
  q=>pictureMatches(q,move(q.board,right,R)),
  q=>{
    const supersets=allBoards.filter(b=>q.board.every(n=>b.includes(n))&&same(move(b,R),b));
    const minimum=Math.min(...supersets.map(b=>b.length-q.board.length));
    assert.equal(minimum,5,'Enumerating all 512 boards finds five necessary additions');
    return q.options.map(s=>Number.parseInt(s,10)===minimum);
  },
  q=>q.optionBoards.map(b=>[I,R,H,L].some(m=>same(move(q.board,m),b))),
  q=>q.options.map(s=>same(move(q.diagrams[0].cells,namedMove(s)),q.diagrams[0].cells)&&same(move(q.diagrams[1].cells,namedMove(s)),q.diagrams[2].cells)),
];

for(const [i,solve] of solvers.entries())test(`spatial item ${i+1}: ${items[i].kind} has exactly one mathematically valid choice`,()=>uniqueAnswer(items[i],solve(items[i])));

test('screen-coordinate convention and symmetry enumeration distinguish rotations from mirrors',()=>{
  assert.equal(R[0],2);assert.equal(R[2],8);assert.equal(V[0],2);assert.equal(F[0],6);
  assert.equal(new Set(dihedral.map(m=>key(move([0,1,5],m)))).size,8);
  for(const b of allBoards){
    assert.ok(same(move(b,R,R,R,R),b));
    assert.ok(same(move(b,V,V),b));
    assert.ok(same(move(b,D,D),b));
  }
});
