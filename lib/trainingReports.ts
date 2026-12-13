import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { saveSessionRecord, type SessionRecord } from './db';
import type { TrainingAnswer } from '../utils/trainingEngine';
import { mergeReportEntry,retainReportEntries,validReportMetrics } from '../utils/trainingSafety';
import {decodeStoredArray,pendingOldestFirst,withDeadline} from '../utils/trainingReliability';
import {validCognitiveMetrics,type CognitiveMetrics} from '../data/advancedLab';

export type ReportKind = 'practice' | 'cognitive' | 'reasoning' | 'visual' | 'construction';
export type TrainingReport = {
  id: string; userId: string; kind: ReportKind; title: string; topicId?: string;
  startedAt: string; completedAt: string; total: number; correct: number; skipped: number;
  score: number | null; durationMs: number; answers?: TrainingAnswer[];
  canonicalSaved?: boolean;
  cognitiveMetrics?: CognitiveMetrics;
};
type LocalEntry = { report: TrainingReport; remoteSaved: boolean; pendingSession?: SessionRecord };
const keyFor = (userId:string) => '@psychotechniplus/trainingReports:v1:' + encodeURIComponent(userId);
const LIMIT=50;
let queue: Promise<unknown>=Promise.resolve();
const locks=new Set<string>();
const syncQueues=new Map<string,Promise<void>>();
const scheduled=new Set<string>();
export function makeTrainingId() { return 'training_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,12); }
function isValidReport(value:unknown,userId:string):value is TrainingReport {
  if(!value||typeof value!=='object')return false;
  const r=value as TrainingReport;
  return r.userId===userId&&typeof r.id==='string'&&typeof r.title==='string'&&['practice','cognitive','reasoning','visual','construction'].includes(r.kind)
    && typeof r.startedAt==='string'&&typeof r.completedAt==='string'
    && [r.total,r.correct,r.skipped,r.durationMs].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)
    && validReportMetrics(r)
    && (r.cognitiveMetrics===undefined||validCognitiveMetrics(r.cognitiveMetrics))
    && (!r.answers||(Array.isArray(r.answers)&&r.answers.length<=500&&r.answers.every(a=>a&&typeof a.questionId==='string'&&typeof a.isCorrect==='boolean'&&Number.isFinite(a.questionDifficulty)&&Number.isFinite(a.timeSpent))));
}
async function readEntries(userId:string,strict=false):Promise<LocalEntry[]> {
  try {
    const raw=await AsyncStorage.getItem(keyFor(userId));
    let entries:unknown[];
    try{entries=decodeStoredArray(raw);}catch{
      // Keep the original before recovering; a failed backup blocks overwriting.
      if(strict&&raw!==null)await AsyncStorage.setItem(keyFor(userId)+':recovery:'+Date.now(),raw);
      return [];
    }
    const valid=entries.filter((x):x is LocalEntry=>!!x&&typeof x==='object'&&isValidReport((x as LocalEntry).report,userId));
    if(strict&&raw!==null&&valid.length!==entries.length)await AsyncStorage.setItem(keyFor(userId)+':recovery:'+Date.now(),raw);
    return valid;
  }catch(error){if(strict)throw error;return [];}
}
async function put(entry:LocalEntry):Promise<boolean> {
  const task=queue.catch(()=>undefined).then(async()=>{
    try {
      const old=await readEntries(entry.report.userId,true);
      const merged=mergeReportEntry(old.find(x=>x.report.id===entry.report.id),entry);
      const retained=retainReportEntries([merged,...old.filter(x=>x.report.id!==entry.report.id)],LIMIT);
      await AsyncStorage.setItem(keyFor(entry.report.userId),JSON.stringify(retained));
      return true;
    } catch { return false; }
  });
  queue=task;
  return task;
}
async function currentOwner(userId:string) {
  const {data}=await withDeadline(()=>supabase.auth.getSession(),5000);
  return data.session?.user?.id===userId;
}
async function syncEntry(entry:LocalEntry) {
  const {report}=entry;
  const lock=report.userId+':'+report.id;
  if(locks.has(lock)) return;
  locks.add(lock);
  try {
    if(!await currentOwner(report.userId)) return;
    let next=(await readEntries(report.userId,true)).find(x=>x.report.id===report.id)??entry;
    if(next.pendingSession){
      if(next.pendingSession.userId!==report.userId||next.pendingSession.id!==report.id)return;
      const ok=await saveSessionRecord(next.pendingSession);
      if(ok) { next={...next,pendingSession:undefined,report:{...next.report,canonicalSaved:true}}; await put(next); }
    }
    if(!next.remoteSaved && await currentOwner(report.userId)){
      // Reports are observational, not canonical scores, entitlements, or XP.
      const {error}=await withDeadline(signal=>supabase.from('training_attempt_reports').insert({
        user_id:report.userId,report_id:report.id,kind:report.kind,payload:next.report,
      }).abortSignal(signal),8000);
      if(!error||error.code==='23505') await put({...next,remoteSaved:true});
    }
  } catch { /* saved locally; retry on the next history view */ }
  finally {locks.delete(lock);}
}
function scheduleSync(entry:LocalEntry){
  const owner=entry.report.userId;
  const key=owner+':'+entry.report.id;
  if(scheduled.has(key))return;
  scheduled.add(key);
  const previous=syncQueues.get(owner)??Promise.resolve();
  const next=previous.catch(()=>undefined).then(()=>syncEntry(entry));
  syncQueues.set(owner,next);
  void next.finally(()=>{scheduled.delete(key);if(syncQueues.get(owner)===next)syncQueues.delete(owner);}).catch(()=>undefined);
}
export async function saveTrainingReport(report:TrainingReport,pendingSession?:SessionRecord,deferSync=false):Promise<boolean> {
  if(!report.userId||!isValidReport(report,report.userId))return false;
  const entry:LocalEntry={report,remoteSaved:false,pendingSession};
  const saved=await put(entry);
  if(!deferSync)scheduleSync(entry);
  return saved;
}
export async function loadLocalTrainingReports(userId:string):Promise<TrainingReport[]> {
  if(!userId)return [];
  return (await readEntries(userId)).map(e=>e.report);
}
export async function retryPendingTrainingReports(userId:string):Promise<void>{
  if(!userId)return;
  for(const e of pendingOldestFirst(await readEntries(userId),10))scheduleSync(e);
}
export async function loadTrainingReports(userId:string):Promise<TrainingReport[]> {
  if(!userId)return [];
  const entries=await readEntries(userId);
  for(const e of pendingOldestFirst(entries,10))scheduleSync(e);
  let remote:TrainingReport[]=[];
  try{
    if(await currentOwner(userId)){
      const {data,error}=await withDeadline(signal=>supabase.from('training_attempt_reports').select('payload').eq('user_id',userId).order('created_at',{ascending:false}).limit(LIMIT).abortSignal(signal),8000);
      if(!error)remote=(data??[]).map(x=>x.payload as TrainingReport).filter(r=>isValidReport(r,userId));
    }
  } catch { /* local history remains available */ }
  const map=new Map(remote.map(r=>[r.id,r]));
  // A later storage read can fail independently of the successful first read.
  // Retain those reports while allowing freshly synchronized entries to win.
  for(const e of entries)map.set(e.report.id,e.report);
  for(const e of await readEntries(userId))map.set(e.report.id,e.report);
  return [...map.values()].sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt)).slice(0,LIMIT);
}
