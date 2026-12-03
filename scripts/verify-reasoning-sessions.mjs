import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createReasoningSession,toggleConstructionIndex} from '../data/reasoningSession.ts';
import {FREE_VISUAL_SEARCH_LIMIT,canAccessPerformanceModule} from '../lib/performanceAccess.ts';
import {visualSearchItems,visualSearchMixedItems,visualSearchStarterItems,isVisualSearchStarter} from '../data/attentionTests.ts';
import {scoreVisual} from '../data/practiceScoring.ts';

test('double navigation and stale question taps cannot skip or mutate the next board',()=>{
  const session=createReasoningSession();
  session.begin(1000);
  const run=session.run;
  assert.equal(session.move(run,0,1,6),true);
  assert.equal(session.move(run,0,2,6),false);
  assert.equal(session.accepts(run,0),false);
  assert.equal(session.accepts(run,1),true);
  assert.equal(session.move(run,1,0,6),true);
  assert.equal(session.move(run,1,-1,6),false);
  assert.equal(session.move(run,0,-1,6),false);
  assert.equal(session.move(run,0,6,6),false);
});

test('submission settles exactly once and rejects late answer and navigation events',()=>{
  const session=createReasoningSession();
  session.begin(1000);
  const run=session.run;
  assert.deepEqual(session.finish(run,2400),{durationMs:1400,timedOut:false});
  assert.equal(session.finish(run,2500),null);
  assert.equal(session.accepts(run,0),false);
  assert.equal(session.move(run,0,1,6),false);
});

test('background expiry uses the absolute deadline, caps duration, and old timers cannot finish a restarted session',()=>{
  const session=createReasoningSession();
  assert.equal(session.begin(1000,60_000),61_000);
  const previous=session.run;
  assert.deepEqual(session.finish(previous,91_000),{durationMs:60_000,timedOut:true});
  session.begin(100_000,60_000);
  const current=session.run;
  assert.equal(session.finish(previous,130_000),null);
  assert.equal(session.accepts(current),true);
  assert.deepEqual(session.finish(current,120_000),{durationMs:20_000,timedOut:false});
});

test('abandoning an attempt invalidates old callbacks before a new attempt starts',()=>{
  const session=createReasoningSession();
  session.begin(100);
  const abandoned=session.run;
  session.clear();
  assert.equal(session.accepts(abandoned),false);
  session.begin(200);
  assert.equal(session.clear(abandoned),false);
  assert.equal(session.move(abandoned,0,1,6),false);
  assert.equal(session.finish(abandoned,300),null);
  assert.equal(session.accepts(session.run,0),true);
});

test('successive card taps use the current selection instead of replacing each other',()=>{
  let selection=[];
  const queued=[current=>toggleConstructionIndex(current,2),current=>toggleConstructionIndex(current,0),current=>toggleConstructionIndex(current,1)];
  for(const update of queued)selection=update(selection);
  assert.deepEqual(selection,[2,0,1]);
  selection=toggleConstructionIndex(selection,0);
  assert.deepEqual(selection,[2,1]);
  assert.equal(new Set(selection).size,selection.length);
});

test('free visual introduction is a complete six-board mixed session with correct scoring',()=>{
  assert.equal(visualSearchStarterItems.length,FREE_VISUAL_SEARCH_LIMIT);
  assert.equal(FREE_VISUAL_SEARCH_LIMIT,6);
  assert.equal(new Set(visualSearchStarterItems.map(q=>q.kind)).size,6);
  assert.deepEqual(visualSearchStarterItems,visualSearchMixedItems.slice(0,6));
  assert.ok(visualSearchStarterItems.every(q=>visualSearchItems.includes(q)));
  assert.ok(visualSearchStarterItems.length<visualSearchMixedItems.length);
  assert.equal(isVisualSearchStarter([...visualSearchStarterItems]),true);
  assert.equal(isVisualSearchStarter(visualSearchItems),false);
  assert.equal(isVisualSearchStarter(visualSearchMixedItems),false);
  assert.equal(isVisualSearchStarter(visualSearchStarterItems.slice(0,1)),false);
  assert.equal(isVisualSearchStarter([...visualSearchStarterItems].reverse()),false);
  const perfect=scoreVisual(visualSearchStarterItems,visualSearchStarterItems.map(q=>q.targets));
  assert.equal(perfect.exact,6);
  assert.equal(perfect.index,1);
  const empty=scoreVisual(visualSearchStarterItems,[]);
  assert.equal(empty.skipped,6);
  assert.equal(empty.exact,0);
  assert.equal(empty.index,0);
});

test('visual advanced sessions and construction are locked for free users and open for premium and admin',()=>{
  for(const module of ['visual-advanced','construction','b','c','expert']) {
    assert.equal(canAccessPerformanceModule('reasoning',module,false,false),false,module);
    assert.equal(canAccessPerformanceModule('reasoning',module,true,false),true,module);
    assert.equal(canAccessPerformanceModule('reasoning',module,false,true),true,module);
  }
  for(const module of ['a','rules','visual'])assert.equal(canAccessPerformanceModule('reasoning',module,false,false),true,module);
});
