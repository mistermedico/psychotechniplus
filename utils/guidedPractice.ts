import type { Question } from '../data/types';
import type { SessionRecord } from '../lib/db';
import type { TrainingReport } from '../lib/trainingReports';

/** Called after the existing readiness, access and difficulty filters. */
export function starterQuestions<T extends Pick<Question, 'id' | 'difficulty'>>(pool: readonly T[], limit = 5): T[] {
  const seen = new Set<string>();
  return [...pool].sort((a,b)=>a.difficulty-b.difficulty).filter(q=>{
    if(seen.has(q.id))return false;
    seen.add(q.id);return true;
  }).slice(0, Math.max(0, Math.min(5, Math.floor(limit))));
}

export function personalResult(answers: readonly {isCorrect:boolean;isSkipped?:boolean}[], topicName: string) {
  const correct=answers.filter(a=>a.isCorrect&&!a.isSkipped).length;
  const skipped=answers.filter(a=>a.isSkipped).length;
  const mistakes=answers.length-correct-skipped;
  return {
    correct,skipped,mistakes,
    title: correct===answers.length&&answers.length>0?'פתיחה מדויקת. ממשיכים לבנות ביטחון.':'הצעד הראשון כבר מאחוריכם.',
    focus: skipped===1?'חזרו לשאלה שדילגתם עליה וקראו את דרך הפתרון.'
      :skipped>1?`חזרו ל־${skipped} השאלות שדילגתם עליהן וקראו את דרכי הפתרון.`
      :mistakes===1?'חזרו לשאלה שטעיתם בה. מה הייתם עושים אחרת אחרי קריאת ההסבר?'
      :mistakes>1?`בחרו שאלה אחת מתוך ${mistakes} השאלות שטעיתם בהן, קראו את ההסבר ונסו לנסח את הכלל במילים שלכם.`
      :`באימון הבא המשיכו עם ${topicName}. המטרה היא לשמור על הדיוק לפני שמגבירים מהירות.`,
  };
}

/** Remote and local records may describe the same completed session. Count it once. */
export function mergePracticeHistory(owner:string, remote: readonly SessionRecord[], local: readonly TrainingReport[]): SessionRecord[] {
  const byId=new Map(remote.filter(r=>r.userId===owner).map(r=>[r.id,r]));
  for(const r of local) {
    if(r.userId!==owner||r.kind!=='practice'||byId.has(r.id))continue;
    byId.set(r.id,{id:r.id,userId:owner,targetId:'target_psychometric',topicId:r.topicId??'',mode:'local',
      totalQuestions:r.total,correctAnswers:r.correct,skippedQuestions:r.skipped,score:r.score??0,
      timeSpentSeconds:Math.round(r.durationMs/1000),startedAt:r.startedAt,completedAt:r.completedAt,
      answers:(r.answers??[]).map(a=>({...a,isSkipped:!!a.isSkipped,difficulty:a.questionDifficulty}))});
  }
  return [...byId.values()].sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt));
}

export function dailyPracticeCount(records:readonly SessionRecord[],owner:string,today:string,dayKey:(date:Date)=>string):number {
  const ids=new Set<string>();
  return records.reduce((sum,r)=>{
    const at=new Date(r.completedAt);
    if(r.userId!==owner||ids.has(r.id)||!Number.isFinite(at.getTime())||dayKey(at)!==today)return sum;
    ids.add(r.id);
    if(!Number.isSafeInteger(r.totalQuestions)||!Number.isSafeInteger(r.skippedQuestions))return sum;
    return sum+Math.max(0,r.totalQuestions-r.skippedQuestions);
  },0);
}

export function dailyGoal(value:unknown,max=15):number {
  const allowed=[5,10,15];
  const goal=allowed.includes(Number(value))?Number(value):5;
  return Math.max(1,Math.min(goal,max));
}
