// A bounded procedural generator for the cognitive lab; no server writes or
// changes to the approved question bank. Each stated rule determines one answer.
export type SequenceRound = { values:number[]; options:number[]; correct:number; rule:string; level:number };
export type SequenceProgress = { level:number; streak:number };
const bounded=(n:number,low:number,high:number)=>Math.max(low,Math.min(high,Number.isFinite(n)?Math.floor(n):low));
export function nextSequenceProgress(state:SequenceProgress, correct:boolean):SequenceProgress {
  const level=bounded(state.level,1,4);
  if(!correct)return {level:Math.max(1,level-1),streak:0};
  const streak=bounded(state.streak,0,1)+1;
  return streak>=2?{level:Math.min(4,level+1),streak:0}:{level,streak};
}
export function makeAdaptiveSequence(level:number=1,rng:()=>number=Math.random):SequenceRound {
  const tier=bounded(level,1,4);
  const pick=(count:number)=>Math.floor(Math.max(0,Math.min(0.999999999,Number(rng())||0))*count);
  let values:number[],correct:number,rule:string;
  if(tier===1){
    const first=2+pick(12),step=2+pick(7);
    values=Array.from({length:4},(_,i)=>first+i*step);correct=first+4*step;
    rule='הפרש קבוע בין כל שני איברים';
  }else if(tier===2){
    const first=1+pick(4),factor=2+pick(2);
    values=Array.from({length:4},(_,i)=>first*factor**i);correct=first*factor**4;
    rule='כופלים בכל פעם באותו מספר';
  }else if(tier===3){
    const first=2+pick(8),step=1+pick(4),growth=1+pick(4);
    const value=(i:number)=>first+i*step+growth*i*(i-1)/2;
    values=Array.from({length:5},(_,i)=>value(i));correct=value(5);
    rule='ההפרשים בין האיברים גדלים בהפרש קבוע';
  }else{
    const first=1+pick(10),second=20+pick(10),stepA=2+pick(6),stepB=2+pick(6);
    const value=(i:number)=>i%2===0?first+(i/2)*stepA:second+((i-1)/2)*stepB;
    values=Array.from({length:6},(_,i)=>value(i));correct=value(6);
    rule='שתי סדרות בעלות הפרש קבוע משולבות זו בזו: מקומות זוגיים ואי־זוגיים';
  }
  const options=[correct,correct+1+pick(4),correct+6+pick(6),Math.max(1,correct-1-pick(4))];
  // Values are positive and distinct by construction for every tier.
  for(let i=options.length-1;i>0;i--){const j=pick(i+1);[options[i],options[j]]=[options[j],options[i]];}
  return {values,options,correct,rule,level:tier};
}
