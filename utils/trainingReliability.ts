// Shared reliability primitives. No runtime dependency on React or native storage.
export function singleFlight<K,V>() {
  const inFlight=new Map<K,Promise<V>>();
  return (key:K, work:()=>Promise<V>):Promise<V>=>{
    const existing=inFlight.get(key);
    if(existing)return existing;
    const pending=Promise.resolve().then(work).finally(()=>{
      if(inFlight.get(key)===pending)inFlight.delete(key);
    });
    inFlight.set(key,pending);
    return pending;
  };
}
export async function withDeadline<T>(work:(signal:AbortSignal)=>PromiseLike<T>, timeoutMs:number):Promise<T>{
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined;
  const timeout=new Promise<never>((_,reject)=>{
    timer=setTimeout(()=>{controller.abort();reject(new Error('Operation timed out'));},timeoutMs);
  });
  try{return await Promise.race([Promise.resolve().then(()=>work(controller.signal)),timeout]);}
  finally{if(timer!==undefined)clearTimeout(timer);}
}
export function decodeStoredArray(raw:string|null):unknown[]{
  if(raw===null)return [];
  const parsed=JSON.parse(raw);
  if(!Array.isArray(parsed))throw new Error('Invalid stored report collection');
  return parsed;
}
export function pendingOldestFirst<T extends {report:{completedAt:string};remoteSaved:boolean;pendingSession?:unknown}>(entries:readonly T[],limit:number):T[]{
  return entries.filter(e=>!e.remoteSaved||!!e.pendingSession)
    .sort((a,b)=>Date.parse(a.report.completedAt)-Date.parse(b.report.completedAt)).slice(0,Math.max(0,limit));
}
export function isCompletedSnapshot<T extends {id:string;sourceKey?:string;questions:readonly {id:string}[];answers:readonly {questionId:string}[];finalizedAt?:string}>(session:T|null|undefined,id:string,owner:string,ownerOf:(source:unknown)=>string|undefined):boolean{
  if(!session||!id||!owner||session.id!==id||ownerOf(session.sourceKey)!==owner||!session.finalizedAt||!Number.isFinite(Date.parse(session.finalizedAt)))return false;
  if(!Array.isArray(session.questions)||!session.questions.length||session.questions.length>500||!Array.isArray(session.answers)||session.answers.length!==session.questions.length)return false;
  const ids=new Set(session.questions.map(q=>q?.id));
  const answered=new Set(session.answers.map(a=>a?.questionId));
  return !ids.has(undefined as unknown as string)&&!answered.has(undefined as unknown as string)&&ids.size===session.questions.length&&answered.size===ids.size&&[...answered].every(id=>ids.has(id));
}
export function normalizedElapsed(start:number,end:number,max=86400000):number{
  if(!Number.isFinite(start)||!Number.isFinite(end))return 0;
  return Math.max(0,Math.min(max,end-start));
}
