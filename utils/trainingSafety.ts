// Pure helpers shared by the native and web session/persistence paths.
export function routeParam(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim() || value.length > 256 || value.includes('|')) return undefined;
  return value;
}
export function ownerOfSource(source: unknown): string | undefined {
  if(typeof source!=='string')return undefined;
  const parts=source.split('|');
  return parts.length===11 && ['user','admin'].includes(parts[9]) ? routeParam(parts[10]) : undefined;
}
export function resumeParams(source:unknown, owner:string): Record<string,string> | null {
  if(!owner || ownerOfSource(source)!==owner || typeof source!=='string')return null;
  const p=source.split('|');
  if(p[9]!=='user'||!['practice','speed','adaptive','simulation','review'].includes(p[2]))return null;
  const keys=['targetId','topicId','mode','templateId','questionId','challengeQuestionId','challengeId','difficulty','questionLimit'];
  return Object.fromEntries(keys.flatMap((key,i)=>routeParam(p[i])?[[key,p[i]]]:[]));
}
export function trainingLimit(raw:unknown, fallback=10):number {
  const n=Number(raw);
  return Number.isSafeInteger(n)&&n>0?Math.min(n,500):fallback;
}

export type ExamClock = {
  deadlineMs:number; pausedUntilMs?:number; sectionIndex:number; restSeconds?:number;
  sections: Array<{count:number}>; passingScore:number;
};
export function validExamClock(clock:unknown, total:number):boolean {
  if(!clock||typeof clock!=='object')return false;
  const c=clock as ExamClock;
  return Number.isFinite(c.deadlineMs)&&c.deadlineMs>0&&
    (c.pausedUntilMs===undefined||(Number.isFinite(c.pausedUntilMs)&&c.pausedUntilMs<=c.deadlineMs))&&
    Number.isFinite(c.passingScore)&&c.passingScore>=0&&c.passingScore<=100&&
    Array.isArray(c.sections)&&c.sections.length>0&&c.sections.every(s=>Number.isInteger(s?.count)&&s.count>0)&&
    c.sections.reduce((sum,s)=>sum+s.count,0)===total&&
    Number.isInteger(c.sectionIndex)&&c.sectionIndex>=0&&c.sectionIndex<c.sections.length;
}
export function sectionForIndex(sections:ReadonlyArray<{count:number}>, index:number):number {
  let end=0;
  for(let i=0;i<sections.length;i++){end+=sections[i].count;if(index<end)return i;}
  return Math.max(0,sections.length-1);
}
export function advanceExamClock<T extends ExamClock>(clock:T, nextIndex:number, now:number, restSeconds:number):T {
  const sectionIndex=sectionForIndex(clock.sections,nextIndex);
  if(sectionIndex<=clock.sectionIndex)return clock;
  const restMs=Math.max(0,Math.min(3600,Number.isFinite(restSeconds)?restSeconds:0))*1000;
  // Never grant a break or additional time after expiry.
  if(now>=clock.deadlineMs||!restMs)return {...clock,sectionIndex,pausedUntilMs:undefined};
  return {...clock,sectionIndex,pausedUntilMs:now+restMs,deadlineMs:clock.deadlineMs+restMs};
}
export function endExamBreak<T extends ExamClock>(clock:T, now:number):{clock:T;questionStartedAtMs:number} {
  if(clock.pausedUntilMs===undefined)return {clock,questionStartedAtMs:now};
  const start=Math.min(now,clock.pausedUntilMs);
  const unused=Math.max(0,clock.pausedUntilMs-now);
  return {clock:{...clock,pausedUntilMs:undefined,deadlineMs:clock.deadlineMs-unused},questionStartedAtMs:start};
}
export function examExpired(clock:ExamClock|undefined,now:number):boolean {
  return !!clock&&now>=clock.deadlineMs;
}
type StoredQuestion={id:string};
type Snapshot<Q extends StoredQuestion>={questions:Q[];adaptiveCandidates?:Q[]};
// Store every question payload only once; SVG/data URI assets can be large.
export function compactSnapshot<Q extends StoredQuestion,T extends Snapshot<Q>>(session:T):string {
  const all=new Map<string,Q>();
  for(const q of session.questions)all.set(q.id,q);
  for(const q of session.adaptiveCandidates??[])if(!all.has(q.id))all.set(q.id,q);
  const {questions,adaptiveCandidates,...rest}=session;
  return JSON.stringify({...rest,storageVersion:2,questionBank:[...all.values()],questionIds:questions.map(q=>q.id),candidateIds:adaptiveCandidates?.map(q=>q.id)});
}
export function expandSnapshot(raw:string):unknown {
  const data=JSON.parse(raw);
  if(!data||typeof data!=='object'||data.storageVersion!==2)return data;
  if(!Array.isArray(data.questionBank)||!Array.isArray(data.questionIds))throw new Error('Invalid snapshot bank');
  const bank=new Map<string,unknown>();
  for(const q of data.questionBank){if(!q||typeof q.id!=='string'||bank.has(q.id))throw new Error('Invalid snapshot question');bank.set(q.id,q);}
  const resolve=(ids:unknown[])=>ids.map(id=>{if(typeof id!=='string'||!bank.has(id))throw new Error('Missing snapshot question');return bank.get(id);});
  const {questionBank,questionIds,candidateIds,storageVersion,...rest}=data;
  return {...rest,questions:resolve(questionIds),adaptiveCandidates:Array.isArray(candidateIds)?resolve(candidateIds):undefined};
}
export type QueueReport = {id:string;userId:string;completedAt:string;canonicalSaved?:boolean};
export type QueueEntry<R extends QueueReport=QueueReport,P=unknown> = {report:R;remoteSaved:boolean;pendingSession?:P};
export function mergeReportEntry<R extends QueueReport,P>(old:QueueEntry<R,P>|undefined,next:QueueEntry<R,P>):QueueEntry<R,P>{
  if(!old)return next;
  const canonical=old.report.canonicalSaved===true||next.report.canonicalSaved===true;
  const report={...old.report,...next.report,completedAt:old.report.completedAt,canonicalSaved:canonical?true:next.report.canonicalSaved??old.report.canonicalSaved};
  return {report,remoteSaved:old.remoteSaved||next.remoteSaved,pendingSession:canonical?undefined:next.pendingSession??old.pendingSession};
}
export function retainReportEntries<R extends QueueReport,P>(entries:QueueEntry<R,P>[],limit:number):QueueEntry<R,P>[]{
  const ordered=[...entries].sort((a,b)=>Date.parse(b.report.completedAt)-Date.parse(a.report.completedAt));
  // Never evict a pending canonical write or an unsynchronized personal report.
  const pending=ordered.filter(e=>!e.remoteSaved||e.pendingSession);
  const synced=ordered.filter(e=>e.remoteSaved&&!e.pendingSession).slice(0,Math.max(0,limit-pending.length));
  return [...pending,...synced].sort((a,b)=>Date.parse(b.report.completedAt)-Date.parse(a.report.completedAt));
}
export function validReportMetrics(r:{total:number;correct:number;skipped:number;durationMs:number;score:number|null;startedAt:string;completedAt:string}):boolean{
  return [r.total,r.correct,r.skipped].every(n=>Number.isSafeInteger(n)&&n>=0)&&r.correct+r.skipped<=r.total&&
    Number.isFinite(r.durationMs)&&r.durationMs>=0&&
    (r.score===null||(Number.isFinite(r.score)&&r.score>=0&&r.score<=100))&&
    Number.isFinite(Date.parse(r.startedAt))&&Number.isFinite(Date.parse(r.completedAt))&&Date.parse(r.completedAt)>=Date.parse(r.startedAt);
}
