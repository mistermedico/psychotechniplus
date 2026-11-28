import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const {createStore}=require('zustand/vanilla');
const root=fileURLToPath(new URL('../',import.meta.url));
const activeKey=id=>'@psychotechniplus/activePracticeSession:v2:'+encodeURIComponent(id);
const completedKey=id=>'@psychotechniplus/completedPracticeSession:v1:'+encodeURIComponent(id);
const reportKey=id=>'@psychotechniplus/trainingReports:v1:'+encodeURIComponent(id);
const source=(owner,mode='practice')=>['target_psychometric','topic_logic',mode,'','','','','all','3','user',owner].join('|');
const question=(id,difficulty=5)=>({id,topicId:'topic_logic',targetIds:['target_psychometric'],questionType:'logic',questionText:'Select the correct option '+id,options:[{id:'a',text:'Yes',isCorrect:true},{id:'b',text:'No',isCorrect:false}],correctAnswer:'a',explanation:'The rule makes the first choice correct.',difficulty,accessLevel:'free',validationStatus:'validated',generalPracticeEligible:true,smartPracticeEligible:true,psychometricStats:{elo:1200,discrimination:.7,guessProbability:.5}});
const config=(owner,overrides={})=>({sourceKey:source(owner),targetId:'target_psychometric',topicId:'topic_logic',mode:'practice',questions:[question('q1'),question('q2'),question('q3')],...overrides});
const tick=()=>new Promise(r=>setImmediate(r));
async function until(predicate){
 for(let i=0;i<120;i++){if(predicate())return;await new Promise(r=>setTimeout(r,5));}
 assert.fail('Condition not reached');
}
function storageFixture(initial=new Map()){
 const data=initial;
 const failures={read:false,write:false,remove:false};
 const storage={
  async getItem(key){if(failures.read===true||failures.read===key)throw Error('read failed');return data.get(key)??null;},
  async setItem(key,value){if(failures.write===true||failures.write===key)throw Error('write failed');data.set(key,value);},
  async removeItem(key){if(failures.remove===true||failures.remove===key)throw Error('remove failed');data.delete(key);},
 };
 return {storage,data,failures};
}
function backendFixture(){
 const state={owner:'A',offline:false,canonicalCalls:[],reportCalls:[],claims:0,remote:new Map(),gate:null};
 const auth={getSession:async()=>({data:{session:state.owner?{user:{id:state.owner}}:null}})};
 const supabase={auth,from(table){
  if(table==='training_attempt_reports')return {
   insert(row){return {abortSignal:async()=>{
    state.reportCalls.push(row);
    if(state.offline)return {error:{message:'offline'}};
    if(row.user_id!==state.owner)return {error:{code:'42501'}};
    const key=row.user_id+':'+row.report_id;
    if(state.remote.has(key))return {error:{code:'23505'}};
    state.remote.set(key,row.payload);return {error:null};
   }};},
   select(){let owner;const q={eq(_field,id){owner=id;return q;},order(){return q;},limit(){return q;},async abortSignal(){return {data:[...state.remote.values()].filter(x=>x.userId===owner).map(payload=>({payload})),error:null};}};return q;},
  };
  if(table==='practice_sessions')return {upsert(row){return {abortSignal:async()=>{
    state.canonicalCalls.push(row);
    if(state.gate)await state.gate;
    return {error:state.offline||row.user_id!==state.owner?{message:'offline or wrong owner'}:null};
  }};}};
  throw Error('Unexpected table '+table);
 },rpc(name,args){return {abortSignal:async()=>{
   if(name==='claim_free_practice_session'){state.claims++;if(state.gate)await state.gate;}
   return {data:[{allowed:true,session_count:1,usage_date:'2026-11-28'}],error:null};
 }};}};
 return {state,supabase};
}
function runtime(fixture,backend=backendFixture()){
 const modules=new Map();
 const mocks=new Map([
  [resolve(root,'lib/supabase.ts'),{supabase:backend.supabase}],
  [resolve(root,'utils/logger.ts'),{logger:{info(){},warn(){},error(){},success(){}}}],
  [resolve(root,'data/mockData.ts'),{QUESTIONS:[],TOPICS:[],TARGETS:[]}],
  [resolve(root,'store/adminStore.ts'),{useAdminStore:{getState:()=>({logActivity(){}})}}],
  [resolve(root,'lib/purchases.ts'),{logOutPurchases:async()=>{}}],
 ]);
 function load(file){
  const abs=resolve(root,file);
  if(mocks.has(abs))return mocks.get(abs);
  if(modules.has(abs))return modules.get(abs).exports;
  const module={exports:{}};
  modules.set(abs,module);
  const code=ts.transpileModule(readFileSync(abs,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const localRequire=specifier=>{
   if(specifier==='zustand')return {create:createStore};
   if(specifier==='@react-native-async-storage/async-storage')return fixture.storage;
   if(specifier==='react-native')return {Platform:{OS:'web'}};
   if(specifier.startsWith('.')){
    const path=resolve(dirname(abs),specifier);
    const target=[path,path+'.ts',path+'.tsx',resolve(path,'index.ts')].find(p=>existsSync(p)&&p.endsWith('.ts'));
    if(!target)throw Error('Cannot load '+specifier+' from '+abs);
    return load(target);
   }
   return require(specifier);
  };
  new Function('require','module','exports',code)(localRequire,module,module.exports);
  return module.exports;
 }
 return {load,backend};
}
function sessionRecord(id='session_test',userId='A'){
 return {id,userId,targetId:'target_psychometric',topicId:'topic_logic',mode:'practice',totalQuestions:1,correctAnswers:1,skippedQuestions:0,score:100,timeSpentSeconds:2,startedAt:'2026-11-28T10:00:00.000Z',completedAt:'2026-11-28T10:00:02.000Z',answers:[{questionId:'q1',selectedAnswerId:'a',correctAnswerId:'a',isCorrect:true,isSkipped:false,timeSpent:2,difficulty:5}]};
}
function report(id='session_test',userId='A'){
 return {id,userId,kind:'practice',title:'Logic',startedAt:'2026-11-28T10:00:00.000Z',completedAt:'2026-11-28T10:00:02.000Z',total:1,correct:1,skipped:0,score:100,durationMs:2000,canonicalSaved:false};
}
test('real practice store: hydration failure blocks starting; successful retry allows exactly one session',async()=>{
 const f=storageFixture();const rt=runtime(f);const {usePracticeStore:store,persistCurrentPracticeSession}=rt.load('store/practiceStore.ts');
 f.failures.read=activeKey('A');
 assert.equal(await store.getState().hydrateSession('A'),null);
 assert.equal(store.getState().hydrationFailed,true);
 store.getState().startSession(config('A'));
 assert.equal(store.getState().session,null);
 f.failures.read=false;
 await store.getState().hydrateSession('A');
 assert.equal(store.getState().hasHydratedSession,true);
 store.getState().startSession(config('A'));const id=store.getState().session.id;
 store.getState().startSession(config('A'));
 assert.equal(store.getState().session.id,id);
 assert.equal(await persistCurrentPracticeSession(),true);
});
test('real practice store: options, duplicate submit, answer changes, no advance before answer, and finalization survive reload',async()=>{
 const f=storageFixture();const rt=runtime(f);const api=rt.load('store/practiceStore.ts');const s=api.usePracticeStore;
 await s.getState().hydrateSession('A');s.getState().startSession(config('A'));
 assert.equal(s.getState().nextQuestion(),false);
 s.getState().recordSelection('b');s.getState().recordSelection('a');s.getState().recordSelection('a');
 s.getState().submitAnswer('a');s.getState().submitAnswer('b');
 assert.equal(s.getState().session.answers.length,1);
 assert.equal(s.getState().session.answers[0].answerChanges,1);
 assert.equal(s.getState().session.answers[0].isCorrect,true);
 assert.equal(s.getState().nextQuestion(),true);
 s.getState().recordSelection('b');await api.persistCurrentPracticeSession();
 const reload=runtime(f).load('store/practiceStore.ts');
 const restored=await reload.usePracticeStore.getState().hydrateSession('A');
 assert.equal(restored.currentIndex,1);assert.equal(restored.selection.optionId,'b');assert.equal(restored.answers.length,1);
 reload.usePracticeStore.getState().skipQuestion();
 reload.usePracticeStore.getState().completeUnansweredAsSkipped();
 const final=reload.usePracticeStore.getState().session;
 assert.equal(final.answers.length,3);assert.equal(final.answers.filter(a=>a.isSkipped).length,2);
 reload.usePracticeStore.getState().completeUnansweredAsSkipped();
 assert.equal(reload.usePracticeStore.getState().session.finalizedAt,final.finalizedAt);
 assert.equal(await reload.persistCompletedPracticeSession(final),true);
 const saved=await reload.readCompletedPracticeSession('A',final.id);
 assert.equal(saved.answers.length,3);assert.equal(await reload.readCompletedPracticeSession('B',final.id),null);
});
test('real practice store: failed disk update does not restore earlier answers after an account switch',async()=>{
 const f=storageFixture();const api=runtime(f).load('store/practiceStore.ts');const s=api.usePracticeStore;
 await s.getState().hydrateSession('A');s.getState().startSession(config('A'));await api.persistCurrentPracticeSession();
 f.failures.write=activeKey('A');
 s.getState().recordSelection('a');s.getState().submitAnswer('a');assert.equal(await api.persistCurrentPracticeSession(),false);
 await s.getState().hydrateSession('B');assert.equal(s.getState().session,null);
 s.getState().startSession(config('B'));await api.persistCurrentPracticeSession();
 f.failures.write=false;
 const restored=await s.getState().hydrateSession('A');
 assert.equal(restored.answers.length,1);assert.equal(restored.answers[0].isCorrect,true);
 await api.persistCurrentPracticeSession();
});
test('real practice store: saved result is not replayed if removing the active snapshot failed',async()=>{
 const f=storageFixture();const api=runtime(f).load('store/practiceStore.ts');const s=api.usePracticeStore;
 await s.getState().hydrateSession('A');s.getState().startSession(config('A'));
 s.getState().completeUnansweredAsSkipped();const final=s.getState().session;
 assert.equal(await api.persistCurrentPracticeSession(),true);
 assert.equal(await api.persistCompletedPracticeSession(final),true);
 f.failures.remove=activeKey('A');s.getState().endSession();assert.equal(await api.persistCurrentPracticeSession(),false);
 assert.ok(f.data.has(activeKey('A')));
 f.failures.remove=false;
 const restart=runtime(f).load('store/practiceStore.ts');
 assert.equal(await restart.usePracticeStore.getState().hydrateSession('A'),null);
 assert.equal(restart.usePracticeStore.getState().lastCompletedSessionId,final.id);
 await restart.persistCurrentPracticeSession();assert.equal(f.data.has(activeKey('A')),false);
});
test('real practice store: invalid cached data is backed up; an older result cannot overwrite a newer one',async()=>{
 const f=storageFixture(new Map([[activeKey('A'),'{bad json']]));
 const api=runtime(f).load('store/practiceStore.ts');const s=api.usePracticeStore;
 assert.equal(await s.getState().hydrateSession('A'),null);
 assert.ok([...f.data].some(([k,v])=>k.startsWith(activeKey('A')+':recovery:')&&v==='{bad json'));
 s.getState().startSession(config('A'));s.getState().completeUnansweredAsSkipped();
 const final=s.getState().session;
 const newer={...final,id:'newer',finalizedAt:'2026-11-29T10:00:00Z'};
 const older={...final,id:'older',finalizedAt:'2026-11-28T10:00:00Z'};
 assert.equal(await api.persistCompletedPracticeSession(newer),true);
 assert.equal(await api.persistCompletedPracticeSession(older),false);
 assert.equal((await api.readCompletedPracticeSession('A','newer')).id,'newer');
});

test('real practice store: completed-result read failure blocks replay of an already saved attempt',async()=>{
 const f=storageFixture();const api=runtime(f).load('store/practiceStore.ts');const s=api.usePracticeStore;
 await s.getState().hydrateSession('A');s.getState().startSession(config('A'));
 s.getState().completeUnansweredAsSkipped();const final=s.getState().session;
 assert.equal(await api.persistCurrentPracticeSession(),true);
 assert.equal(await api.persistCompletedPracticeSession(final),true);
 f.failures.remove=activeKey('A');s.getState().endSession();
 assert.equal(await api.persistCurrentPracticeSession(),false);
 f.failures.remove=false;f.failures.read=completedKey('A');
 const restart=runtime(f).load('store/practiceStore.ts');const restored=restart.usePracticeStore;
 assert.equal(await restored.getState().hydrateSession('A'),null);
 assert.equal(restored.getState().hydrationFailed,true);
 restored.getState().startSession(config('A'));
 assert.equal(restored.getState().session,null);
 assert.ok(f.data.has(activeKey('A')));
 f.failures.read=false;
 assert.equal(await restored.getState().hydrateSession('A'),null);
 assert.equal(restored.getState().hydrationFailed,false);
 assert.equal(restored.getState().lastCompletedSessionId,final.id);
 assert.equal(restored.getState().session,null);
 await restart.persistCurrentPracticeSession();assert.equal(f.data.has(activeKey('A')),false);
});

test('real report history: successful local read survives an offline refresh and a second storage read failure',async()=>{
 const f=storageFixture();const backend=backendFixture();
 backend.supabase.auth.getSession=async()=>{throw Error('offline');};
 const saved=report('session_offline_history');
 f.data.set(reportKey('A'),JSON.stringify([{report:saved,remoteSaved:false}]));
 let reads=0;const getItem=f.storage.getItem;
 f.storage.getItem=async key=>{
  if(key===reportKey('A')&&++reads>1)throw Error('transient storage read failure');
  return getItem(key);
 };
 const api=runtime(f,backend).load('lib/trainingReports.ts');
 assert.deepEqual((await api.loadTrainingReports('A')).map(r=>r.id),[saved.id]);
 assert.equal(reads,2);
 assert.equal(backend.state.reportCalls.length,0);
 assert.equal(JSON.parse(f.data.get(reportKey('A')))[0].report.id,saved.id);
});
test('real DB adapter: overlapping same-session saves share one request and account changes reject another owner',async()=>{
 const f=storageFixture();const rt=runtime(f);const {state}=rt.backend;const db=rt.load('lib/db.ts');
 let release;state.gate=new Promise(r=>{release=r;});
 const record=sessionRecord();const a=db.saveSessionRecord(record),b=db.saveSessionRecord(record);
 await until(()=>state.canonicalCalls.length===1);assert.equal(a,b);release();assert.deepEqual(await Promise.all([a,b]),[true,true]);
 assert.equal(state.canonicalCalls.length,1);state.owner='B';assert.equal(await db.saveSessionRecord(record),false);assert.equal(state.canonicalCalls.length,1);
});
test('real quota adapter: duplicate concurrent launch of the same route consumes one request',async()=>{
 const rt=runtime(storageFixture());const {state}=rt.backend;const quota=rt.load('lib/freePracticeUsage.ts');
 let release;state.gate=new Promise(r=>{release=r;});
 const args={userId:'A',attemptKey:source('A'),isGuest:false,dailyLimit:3,cooldownMinutes:0};
 const a=quota.claimFreePracticeSession(args),b=quota.claimFreePracticeSession(args);
 await until(()=>state.claims===1);release();assert.equal((await a).allowed,true);assert.equal((await b).allowed,true);assert.equal(state.claims,1);
 state.owner='B';await assert.rejects(quota.claimFreePracticeSession(args),/Authorization changed/);assert.equal(state.claims,1);
});
test('real report queue: storage read error never overwrites prior reports; corrupt data is backed up',async()=>{
 const f=storageFixture();const rt=runtime(f);const api=rt.load('lib/trainingReports.ts');
 assert.equal(await api.saveTrainingReport(report('old'),sessionRecord('old'),true),true);
 const prior=f.data.get(reportKey('A'));f.failures.read=reportKey('A');
 assert.equal(await api.saveTrainingReport(report('new'),sessionRecord('new'),true),false);
 assert.equal(f.data.get(reportKey('A')),prior);f.failures.read=false;
 f.data.set(reportKey('A'),'[broken');
 assert.equal(await api.saveTrainingReport(report('new'),sessionRecord('new'),true),true);
 assert.ok([...f.data].some(([k,v])=>k.startsWith(reportKey('A')+':recovery:')&&v==='[broken'));
 assert.equal((await api.loadLocalTrainingReports('A'))[0].id,'new');
});
test('real report queue: offline completion stays pending, reconnect confirms canonical save and no duplicate remote report',async()=>{
 const f=storageFixture();const rt=runtime(f);const {state}=rt.backend;const api=rt.load('lib/trainingReports.ts');
 state.offline=true;
 assert.equal(await api.saveTrainingReport(report(),sessionRecord()),true);
 await until(()=>state.reportCalls.length===1);await tick();await tick();
 const pending=JSON.parse(f.data.get(reportKey('A')))[0];
 assert.ok(pending.pendingSession);assert.equal(pending.remoteSaved,false);
 state.offline=false;
 await api.retryPendingTrainingReports('A');
 await until(()=>JSON.parse(f.data.get(reportKey('A')))[0].remoteSaved===true);
 const done=JSON.parse(f.data.get(reportKey('A')))[0];assert.equal(done.pendingSession,undefined);assert.equal(done.report.canonicalSaved,true);
 await api.retryPendingTrainingReports('A');await tick();
 assert.equal(state.remote.size,1);assert.equal(state.canonicalCalls.length,2);
 assert.equal((await api.loadTrainingReports('A')).length,1);
});

test('real guest progress: completing a batch preserves totals and topic history after pending reads and reload',async()=>{
 const f=storageFixture();const backend=backendFixture();
 const guestKey='@psychotechniplus/guestState';
 const pendingReads=[];const getItem=f.storage.getItem;
 // Capture the pre-completion value now, but deliver it only after the full
 // session snapshot is written, as asynchronous native/browser storage can.
 f.storage.getItem=key=>key===guestKey?new Promise(resolve=>{
  const value=f.data.get(key)??null;pendingReads.push(()=>resolve(value));
 }):getItem(key);
 const user=runtime(f,backend).load('store/userStore.ts').useUserStore;
 user.setState({userId:'A',isGuest:true,isAuthenticated:true,isLoaded:true});
 for(let i=0;i<10;i++)user.getState().recordAnswer('topic_logic',3,i===0);
 user.getState().recordSession(1,10);
 for(const release of pendingReads)release();
 await tick();await tick();
 const saved=JSON.parse(f.data.get(guestKey));
 assert.equal(saved.totalSessions,1);assert.equal(saved.totalAnswered,10);
 assert.equal(saved.totalCorrect,1);assert.equal(saved.xp,30);
 assert.equal(saved.topicPerformance.topic_logic.history.length,10);
 assert.ok(saved.badges.some(b=>b.badgeType==='first_session'));
 f.storage.getItem=getItem;
 backend.supabase.auth.getSession=async()=>({data:{session:{user:{id:'A',is_anonymous:true}}}});
 const from=backend.supabase.from;
 backend.supabase.from=table=>table==='user_profiles'?{upsert:async()=>({error:null})}:from(table);
 const reloaded=runtime(f,backend).load('store/userStore.ts').useUserStore;
 await reloaded.getState().initialize();
 assert.equal(reloaded.getState().isGuest,true);
 assert.equal(reloaded.getState().totalSessions,1);assert.equal(reloaded.getState().totalAnswered,10);
 assert.equal(reloaded.getState().totalCorrect,1);assert.equal(reloaded.getState().xp,30);
 assert.equal(reloaded.getState().topicPerformance.topic_logic.history.length,10);
});
