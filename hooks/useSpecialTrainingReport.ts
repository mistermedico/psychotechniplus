import { useRef } from 'react';
import { useUserStore } from '../store/userStore';
import { makeTrainingId, saveTrainingReport, type ReportKind, type TrainingReport } from '../lib/trainingReports';
export function useSpecialTrainingReport(kind:Exclude<ReportKind,'practice'>){
  const attempt=useRef<{id:string;userId:string;startedAt:string;saved:boolean}|null>(null);
  const begin=()=>{
    attempt.current={id:makeTrainingId(),userId:useUserStore.getState().userId,startedAt:new Date().toISOString(),saved:false};
  };
  const save=(summary:Pick<TrainingReport,'title'|'total'|'correct'|'skipped'|'score'> & {durationMs?:number})=>{
    const current=attempt.current;
    if(!current||current.saved||!current.userId||current.userId!==useUserStore.getState().userId)return;
    current.saved=true;
    const now=new Date();
    const {durationMs,...metrics}=summary;
    void saveTrainingReport({id:current.id,userId:current.userId,kind,startedAt:current.startedAt,completedAt:now.toISOString(),durationMs:durationMs??Math.max(0,now.getTime()-Date.parse(current.startedAt)),...metrics});
  };
  return {begin,save};
}
