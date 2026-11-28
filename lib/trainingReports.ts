import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { saveSessionRecord, type SessionRecord } from './db';
import type { TrainingAnswer } from '../utils/trainingEngine';

export type ReportKind = 'practice' | 'cognitive' | 'reasoning' | 'visual' | 'construction';
export type TrainingReport = {
  id: string; userId: string; kind: ReportKind; title: string; topicId?: string;
  startedAt: string; completedAt: string; total: number; correct: number; skipped: number;
  score: number | null; durationMs: number; answers?: TrainingAnswer[];
  canonicalSaved?: boolean;
};
type LocalEntry = { report: TrainingReport; remoteSaved: boolean; pendingSession?: SessionRecord };
const keyFor = (userId:string) => '@psychotechniplus/trainingReports:v1:' + encodeURIComponent(userId);
const LIMIT=50;
let queue: Promise<unknown>=Promise.resolve();
const locks=new Set<string>();
export function makeTrainingId() { return 'training_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,12); }
function isValidReport(value:unknown,userId:string):value is TrainingReport {
  if(!value||typeof value!=='object')return false;
  const r=value as TrainingReport;
  return r.userId===userId&&typeof r.id==='string'&&typeof r.title==='string'&&['practice','cognitive','reasoning','visual','construction'].includes(r.kind)
    && typeof r.startedAt==='string'&&typeof r.completedAt==='string'
    && [r.total,r.correct,r.skipped,r.durationMs].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)
    && (r.score===null||(typeof r.score==='number'&&Number.isFinite(r.score)&&r.score>=0&&r.score<=100))
    && (!r.answers||(Array.isArray(r.answers)&&r.answers.length<=500&&r.answers.every(a=>a&&typeof a.questionId==='string'&&typeof a.isCorrect==='boolean'&&Number.isFinite(a.questionDifficulty)&&Number.isFinite(a.timeSpent))));
}
async function readEntries(userId:string):Promise<LocalEntry[]> {
  try {
    const raw=await AsyncStorage.getItem(keyFor(userId));
    const data=raw?JSON.parse(raw):[];
    return Array.isArray(data)?data.filter((x:LocalEntry)=>isValidReport(x?.report,userId)):[]; 
  } catch { return []; }
}
async function put(entry:LocalEntry):Promise<boolean> {
  const task=queue.catch(()=>undefined).then(async()=>{
    try {
      const old=await readEntries(entry.report.userId);
      await AsyncStorage.setItem(keyFor(entry.report.userId),JSON.stringify([entry,...old.filter(x=>x.report.id!==entry.report.id)].slice(0,LIMIT)));
      return true;
    } catch { return false; }
  });
  queue=task;
  return task;
}
async function currentOwner(userId:string) {
  const {data}=await supabase.auth.getSession();
  return data.session?.user?.id===userId;
}
async function syncEntry(entry:LocalEntry) {
  const {report}=entry;
  const lock=report.userId+':'+report.id;
  if(locks.has(lock)) return;
  locks.add(lock);
  try {
    if(!await currentOwner(report.userId)) return;
    let next=entry;
    if(entry.pendingSession){
      if(entry.pendingSession.userId!==report.userId||entry.pendingSession.id!==report.id)return;
      const ok=await saveSessionRecord(entry.pendingSession);
      if(ok) { next={...entry,pendingSession:undefined,report:{...report,canonicalSaved:true}}; await put(next); }
    }
    if(!next.remoteSaved && await currentOwner(report.userId)){
      // Reports are observational, not canonical scores, entitlements, or XP.
      const {error}=await supabase.from('training_attempt_reports').insert({
        user_id:report.userId,report_id:report.id,kind:report.kind,payload:next.report,
      });
      if(!error||error.code==='23505') await put({...next,remoteSaved:true});
    }
  } catch { /* saved locally; retry on the next history view */ }
  finally {locks.delete(lock);}
}
export async function saveTrainingReport(report:TrainingReport,pendingSession?:SessionRecord):Promise<boolean> {
  if(!report.userId||!isValidReport(report,report.userId))return false;
  const entry:LocalEntry={report,remoteSaved:false,pendingSession};
  const saved=await put(entry);
  void syncEntry(entry);
  return saved;
}
export async function loadLocalTrainingReports(userId:string):Promise<TrainingReport[]> {
  if(!userId)return [];
  return (await readEntries(userId)).map(e=>e.report);
}
export async function loadTrainingReports(userId:string):Promise<TrainingReport[]> {
  if(!userId)return [];
  const entries=await readEntries(userId);
  for(const e of entries) if(!e.remoteSaved||e.pendingSession) void syncEntry(e);
  let remote:TrainingReport[]=[];
  try{
    if(await currentOwner(userId)){
      const {data,error}=await supabase.from('training_attempt_reports').select('payload').eq('user_id',userId).order('created_at',{ascending:false}).limit(LIMIT);
      if(!error)remote=(data??[]).map(x=>x.payload as TrainingReport).filter(r=>isValidReport(r,userId));
    }
  } catch { /* local history remains available */ }
  const map=new Map(remote.map(r=>[r.id,r]));
  for(const e of await readEntries(userId))map.set(e.report.id,e.report);
  return [...map.values()].sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt)).slice(0,LIMIT);
}
