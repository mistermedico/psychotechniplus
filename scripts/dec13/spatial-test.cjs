'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { solve, diagram } = require('./spatial-verify.cjs');
const { image } = require('./spatial-core.cjs');

test('right-side view reads front-to-back, not the height-map row order', () => {
    const m = { type: 'view', w: 3, h: 3, heights: [1,0,0,2,0,0,3,0,0], direction: 'side' };
    assert.deepEqual(solve(m, [[0,3,4,6,7,8], [2,4,5,6,7,8], [0,1,2], [0,3,6]]), [true,false,false,false]);
});
test('hidden-cube minimum uses necessary towers and leaves other cells empty', () => {
    assert.deepEqual(solve({ type: 'extremum', w: 2, h: 2, front: [3,2], side: [1,3], maximum: false }, [5,6,7,9]), [false,true,false,false]);
    assert.deepEqual(solve({ type: 'extremum', w: 2, h: 2, front: [3,2], side: [1,3], maximum: true }, [5,6,7,9]), [false,false,true,false]);
});
test('a slice is not the external maximum projection', () => {
    const m = { type: 'section', n: 3, heights: [1,2,1,3,3,3,0,0,0], horizontal: false, row: 0 };
    assert.deepEqual(solve(m, [[4,6,7,8], [0,1,2,3,4,5,6,7,8], [6,7,8], [1,4,6,7,8]]), [true,false,false,false]);
});
test('a diagonal fold reflects positions, not only the number of holes', () => {
    const m = { type: 'paper', n: 4, paper: Array.from({length:16},(_,i)=>i), folds: [{type:'diag'}], holes: [8] };
    assert.deepEqual(solve(m, [[2,8], [8], [2,8,10], [3,12]]), [true,false,false,false]);
});
test('a missing original layer cannot create a puncture', () => {
    const m = { type: 'paper', n: 4, paper: [0,1,4,5,6,7,8,9,10,11,12,13,14,15], folds: [{type:'x',at:2,side:'low'}], holes: [3] };
    assert.deepEqual(solve(m, [[0], [0,3], [0,1], [3]]), [true,false,false,false]);
});
test('a required station is visited even if a direct route is shorter', () => {
    assert.deepEqual(solve({type:'route',n:3,walls:[],start:0,via:8,goal:2}, [2,4,6,8]), [false,false,true,false]);
});
test('cube roll and its reverse restore the top face', () => {
    const initial={T:'A',B:'B',N:'C',S:'D',E:'E',W:'F'};
    assert.deepEqual(solve({type:'roll',initial,route:['E','N','S','W']}, ['A','B','E','F']), [true,false,false,false]);
});
test('equal area does not imply an exact tiling', () => {
    const m={type:'tiling',n:4,target:[0,1,2,3,4,5,6,7],count:2};
    const i={n:4,cells:[0,1,2,3]},s={n:4,cells:[1,2,4,5]};
    assert.deepEqual(solve(m,[i,s]),[true,false]);
});
test('SVG audit rejects a shifted cell and a wrong puncture center', () => {
    const p={n:3,cells:[0,4],holes:[2]},original=image([p]);
    assert.doesNotThrow(()=>diagram(original,[p]));
    let text=decodeURIComponent(original.split(',').slice(1).join(','));
    const altered=text.replace(/(<rect data-cell="4" x=")([\d.]+)/,(_,prefix,x)=>prefix+(Number(x)+3));
    assert.throws(()=>diagram('data:image/svg+xml;utf8,'+encodeURIComponent(altered),[p]));
    text=text.replace(/(<circle data-hole="2" cx=")([\d.]+)/,(_,prefix,x)=>prefix+(Number(x)-5));
    assert.throws(()=>diagram('data:image/svg+xml;utf8,'+encodeURIComponent(text),[p]));
});

test('numeric spatial alternatives bind the visible multiplier to the unit graphic', () => {
    for (const unit of ['cubes','steps']) {
        const p={quantity:{unit,value:12}},uri=image([p]);
        assert.doesNotThrow(()=>diagram(uri,[p]));
        const changed=decodeURIComponent(uri.slice(uri.indexOf(',')+1)).replace('>× 12<','>× 21<');
        assert.throws(()=>diagram('data:image/svg+xml;utf8,'+encodeURIComponent(changed),[p]));
    }
});

test('ray alternatives mark the specified side and coordinate with an outward arrow', () => {
    for (const exitPort of ['N2','S4','W1','E5']) {
        const p={n:5,mirrors:{7:'/'},exitPort},uri=image([p]);
        assert.doesNotThrow(()=>diagram(uri,[p]));
        const changed=decodeURIComponent(uri.slice(uri.indexOf(',')+1)).replace(`data-exit="${exitPort}"`,`data-exit="N5"`);
        assert.throws(()=>diagram('data:image/svg+xml;utf8,'+encodeURIComponent(changed),[p]));
    }
});
