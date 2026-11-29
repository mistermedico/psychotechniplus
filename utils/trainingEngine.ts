// Shared, deterministic training engine. The input pool MUST already be authorized
// and quality-checked. Never fetch/introduce questions here or change exam scoring.
export type TrainingQuestion = { id: string; difficulty: number; topicId: string; subtopicId?: string; questionType?: string };
export type TrainingAnswer = { questionId: string; isCorrect: boolean; isSkipped?: boolean; questionDifficulty: number; timeSpent: number; timeSpentMs?: number; firstSelectionMs?: number; answerChanges?: number };
export type HistoryEntry = { questionId: string; isCorrect: boolean; isSkipped?: boolean; date?: string };
export type DifficultyFilter = 'all' | 'easy' | 'medium' | 'hard';
export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, Number.isFinite(n) ? n : low));
export const safeDifficulty = (n: number) => clamp(n, 1, 10);
export const elapsedMs = (start: number, now: number) => Math.max(0, Number.isFinite(start) && Number.isFinite(now) ? now - start : 0);
export const secondsLeft = (deadline: number, now: number) => Math.max(0, Math.ceil((Number.isFinite(deadline) && Number.isFinite(now) ? deadline - now : 0) / 1000));

export function matchesDifficulty(difficulty: number, filter: string | undefined): boolean {
  if (!Number.isFinite(difficulty) || difficulty < 1 || difficulty > 10) return false;
  if (filter === 'easy') return difficulty <= 4;
  if (filter === 'medium') return difficulty >= 3 && difficulty <= 7;
  if (filter === 'hard') return difficulty >= 6;
  return true;
}

export function difficultyPool<T extends TrainingQuestion>(pool: readonly T[], filter?: string): T[] {
  const seen = new Set<string>();
  return pool.filter(q => {
    if (!q.id || seen.has(q.id) || !matchesDifficulty(q.difficulty, filter)) return false;
    seen.add(q.id);
    return true;
  });
}

type Exposure = { correct: boolean; attempts: number; correctStreak: number; last: number };
export function exposureMap(history: readonly HistoryEntry[]): Map<string, Exposure> {
  const map = new Map<string, Exposure>();
  // Input is oldest first, newest wins. Skips are not evidence of correctness.
  for (const a of history) {
    if (!a.questionId || a.isSkipped) continue;
    const previous = map.get(a.questionId);
    const stamp = Date.parse(a.date ?? '');
    map.set(a.questionId, {
      correct: a.isCorrect,
      attempts: (previous?.attempts ?? 0) + 1,
      correctStreak: a.isCorrect ? (previous?.correctStreak ?? 0) + 1 : 0,
      last: Number.isFinite(stamp) ? stamp : 0,
    });
  }
  return map;
}
const DAY_MS = 86400000;
function dueAt(e: Exposure): number {
  const days = e.correct ? [1, 3, 7, 14][Math.min(3, Math.max(0, e.correctStreak - 1))] : 0;
  return e.last + days * DAY_MS;
}
export function prioritizeQuestions<T extends TrainingQuestion>(pool: readonly T[], history: readonly HistoryEntry[], review: boolean, now: number): T[] {
  const seen = exposureMap(history);
  const priority = (q: T) => {
    const h = seen.get(q.id);
    if (!h) return review ? 2 : 0;
    if (review) return !h.correct ? 0 : dueAt(h) <= now ? 1 : 3;
    return !h.correct ? 1 : dueAt(h) <= now ? 2 : 3;
  };
  return [...pool].sort((a,b) => priority(a) - priority(b) || (seen.get(a.id)?.last ?? 0) - (seen.get(b.id)?.last ?? 0));
}

// Bounded, difficulty-balanced snapshot for adaptive practice. The visible list
// stays the requested size, and the unused alternatives never count as answers.
export function buildTrainingPlan<T extends TrainingQuestion>(pool: readonly T[], limit: number, adaptive: boolean, prior: number): { questions: T[]; candidates: T[] } {
  const unique = difficultyPool(pool);
  const n = Math.min(unique.length, Math.max(1, Math.floor(Number.isFinite(limit) ? limit : 1)));
  if (!adaptive || n === 0) return { questions: unique.slice(0,n), candidates: [] };
  const byDifficulty = new Map<number,T[]>();
  for (const q of unique) {
    const d = Math.round(q.difficulty);
    const group = byDifficulty.get(d) ?? [];
    group.push(q); byDifficulty.set(d, group);
  }
  const selected = new Set<string>();
  const candidates: T[] = [];
  // Round-robin difficulty bands so a random narrow sample cannot starve adaptation.
  const max = Math.min(unique.length, Math.max(n, Math.min(90, n * 4)));
  while (candidates.length < max) {
    let added = false;
    for (const group of byDifficulty.values()) {
      const q = group.shift();
      if (q && !selected.has(q.id)) { candidates.push(q); selected.add(q.id); added = true; }
      if (candidates.length >= max) break;
    }
    if (!added) break;
  }
  const start = [...candidates].sort((a,b) => Math.abs(a.difficulty-prior)-Math.abs(b.difficulty-prior))[0];
  const rest = candidates.filter(q => q.id !== start?.id);
  return { questions: start ? [start, ...rest.slice(0,n-1)] : [], candidates };
}

// Internal ability estimate, not IQ, percentile, or calibrated IRT.
// Skipped answers do not lower the ability estimate. Difficulty contributes
// to each update, with a shrinking step to avoid overreacting to a single guess.
export function estimateAbility(history: readonly { isCorrect: boolean; difficulty: number; isSkipped?: boolean }[], prior = 5) {
  let value = clamp(prior,1,10);
  let count = 0;
  for (const a of history.slice(-60)) {
    if (a.isSkipped || !Number.isFinite(a.difficulty)) continue;
    const p = 0.25 + 0.75 / (1 + Math.exp((safeDifficulty(a.difficulty) - value) / 1.6));
    count++;
    value = clamp(value + (a.isCorrect ? 1-p : -p) * (1.4 / Math.sqrt(1 + count/15)),1,10);
  }
  return { value: Math.round(value*10)/10, attempts: count, evidence: count < 5 ? 'low' : count < 15 ? 'medium' : 'higher' } as const;
}
export function nextAdaptiveQuestion<T extends TrainingQuestion>(pool: readonly T[], answers: readonly TrainingAnswer[], prior: number): T | null {
  const used = new Set(answers.map(a=>a.questionId));
  const candidates = difficultyPool(pool).filter(q=>!used.has(q.id));
  if (!candidates.length) return null;
  const attempted = answers.filter(a=>!a.isSkipped);
  const estimate = estimateAbility(attempted.map(a=>({isCorrect:a.isCorrect,difficulty:a.questionDifficulty})),prior);
  const last = attempted[attempted.length-1];
  const desired = last ? clamp(estimate.value + (last.isCorrect ? 0.5 : -0.5),1,10) : estimate.value;
  const directional = last ? candidates.filter(q=>last.isCorrect ? q.difficulty >= last.questionDifficulty-1 : q.difficulty <= last.questionDifficulty) : candidates;
  const options = directional.length ? directional : candidates;
  return [...options].sort((a,b)=>Math.abs(a.difficulty-desired)-Math.abs(b.difficulty-desired))[0] ?? null;
}

// Place a candidate into the next unanswered slot, swapping if already present.
// No duplicate IDs and no changes to answered questions or requested count.
export function advanceAdaptive<T extends TrainingQuestion>(questions: readonly T[], candidates: readonly T[], answers: readonly TrainingAnswer[], index: number, prior: number): { questions: T[]; index: number } | null {
  const current = questions[index];
  if (!current || !answers.some(a=>a.questionId===current.id) || index+1>=questions.length) return null;
  const nextIndex=index+1;
  const candidate=nextAdaptiveQuestion([...candidates,...questions],answers,prior);
  if (!candidate) return null;
  const updated=[...questions];
  const existing=updated.findIndex(q=>q.id===candidate.id);
  if (existing>=0 && existing<nextIndex) return null;
  if (existing>=nextIndex) [updated[nextIndex],updated[existing]]=[updated[existing],updated[nextIndex]];
  else updated[nextIndex]=candidate;
  return { questions: updated, index: nextIndex };
}

export function summarizeBehavior(answers: readonly TrainingAnswer[]) {
  const attempted=answers.filter(a=>!a.isSkipped);
  const times=attempted.map(a=>a.timeSpentMs ?? a.timeSpent*1000).filter(t=>Number.isFinite(t)&&t>=0).sort((a,b)=>a-b);
  const middle=Math.floor(times.length/2);
  const medianMs=times.length?(times.length%2?times[middle]:(times[middle-1]+times[middle])/2):null;
  let streak=0;
  for(let i=answers.length-1;i>=0;i--){ if(answers[i].isSkipped||!answers[i].isCorrect)break; streak++; }
  const tracked=attempted.filter(a=>Number.isFinite(a.answerChanges));
  const changed=tracked.filter(a=>(a.answerChanges??0)>0);
  const first=attempted.map(a=>a.firstSelectionMs).filter((n):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0);
  const correct=attempted.filter(a=>a.isCorrect).length;
  return {
    attempted:attempted.length, correct, skipped:answers.length-attempted.length,
    accuracy:attempted.length?Math.round(correct/attempted.length*100):null,
    medianMs, streak, tracked:tracked.length, changed:changed.length,
    firstMeanMs:first.length?Math.round(first.reduce((a,b)=>a+b,0)/first.length):null,
    slowCorrect:attempted.filter(a=>a.isCorrect && a.timeSpent > 18+safeDifficulty(a.questionDifficulty)*5).length,
    fastWrong:attempted.filter(a=>!a.isCorrect && a.timeSpent < 0.5*(18+safeDifficulty(a.questionDifficulty)*5)).length,
  };
}

export function recommendTopic<T extends {id:string}>(topics: readonly T[], performance: Record<string,{history: readonly {isCorrect:boolean; difficulty:number; date?:string}[]}>, now:number): T|null {
  const priority=(t:T)=>{
    const h=performance[t.id]?.history??[];
    const estimate=estimateAbility(h);
    const last=Date.parse(h[h.length-1]?.date??'');
    const days=Number.isFinite(last)?clamp((now-last)/DAY_MS,0,14):14;
    return (10-estimate.value) + (h.length<5?2:0) + days*0.12;
  };
  return [...topics].sort((a,b)=>priority(b)-priority(a))[0]??null;
}


// Progress metrics are descriptive, not an IQ score or clinical assessment.
type PlanRecord = {
  id: string; topicId: string; mode: string; completedAt: string;
  answers: readonly { questionId: string; isCorrect: boolean; isSkipped?: boolean; difficulty: number; timeSpent: number; timeSpentMs?: number }[];
};
function calendarIndex(key: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const ms = Date.parse(key + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === key ? ms / DAY_MS : null;
}
export function personalPlanProgress(start: string, today: string, records: readonly PlanRecord[], dayKey: (date: Date) => string) {
  const from=calendarIndex(start), to=calendarIndex(today);
  if (from===null || to===null || to<from) return null;
  const completed = new Set<string>();
  for (const record of records) {
    const stamp=Date.parse(record.completedAt);
    if (!Number.isFinite(stamp) || !record.answers.some(a=>!a.isSkipped)) continue;
    const day=dayKey(new Date(stamp)), index=calendarIndex(day);
    if (index!==null && index>=from && index<=to && index<from+30) completed.add(day);
  }
  const elapsed=to-from+1;
  const day=Math.min(30,elapsed);
  const phase=day<=7?'baseline':day<=14?'weakness':day<=21?'speed':'review';
  return {day,phase,completedDays:completed.size,todayComplete:completed.has(today),expired:elapsed>30} as const;
}

export function comparePracticeSamples(records: readonly PlanRecord[], topicId: string) {
  const sessions=records.filter(r=>r.topicId===topicId && r.mode!=='simulation' && Number.isFinite(Date.parse(r.completedAt)))
    .slice().sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt));
  const latest=sessions.find(r=>r.answers.some(a=>!a.isSkipped));
  if(!latest)return null;
  // Use one mode and one topic; never compare timed simulations with untimed practice.
  const seenSessions=new Set<string>();
  const answers=sessions.filter(r=>{
    if(r.mode!==latest.mode||seenSessions.has(r.id))return false;
    seenSessions.add(r.id);return true;
  }).flatMap(r=>[...r.answers].reverse().filter(a=>!a.isSkipped && Number.isFinite(a.difficulty) && a.difficulty>=1 && a.difficulty<=10));
  if(answers.length<20)return null;
  const metrics=(rows: typeof answers)=>{
    const times=rows.map(a=>a.timeSpentMs ?? a.timeSpent*1000).filter(t=>Number.isFinite(t)&&t>0).sort((a,b)=>a-b);
    const mid=Math.floor(times.length/2);
    const median=times.length>=5 ? (times.length%2?times[mid]:(times[mid-1]+times[mid])/2) : null;
    return {count:rows.length,accuracy:Math.round(rows.filter(a=>a.isCorrect).length/rows.length*100),
      difficulty:Math.round(rows.reduce((sum,a)=>sum+a.difficulty,0)/rows.length*10)/10,
      medianSeconds:median===null?null:Math.round(median/100)/10};
  };
  return {mode:latest.mode,recent:metrics(answers.slice(0,10)),earlier:metrics(answers.slice(10,20))};
}
