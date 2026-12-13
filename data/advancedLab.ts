import { labLevel, labShuffle, type Random } from './cognitiveGenerators';

export type AdvancedLabId='reverse-memory'|'n-back'|'go-no-go';
export const ADVANCED_LAB_IDS:readonly AdvancedLabId[]=['reverse-memory','n-back','go-no-go'];
export const advancedLabNames:Record<AdvancedLabId,string>={'reverse-memory':'זיכרון הפוך','n-back':'N-Back','go-no-go':'Go/No-Go'};
export const MEMORY_COLORS=['אדום','כחול','ירוק','צהוב','סגול','כתום'] as const;
export type ReverseRound={kind:'reverse';mode:'digits'|'colors'|'positions';values:string[];options:string[];showMs:number;answerMs:number;level:number};
export type DecisionRound={kind:'nback'|'gonogo';stimulus:string;cue:string;target:boolean;warmup:boolean;n?:number;answerMs:number;level:number};
export type AdvancedRound=ReverseRound|DecisionRound;
export type CognitiveMetrics={
 version:1;game:AdvancedLabId;level:number;hits:number;falseAlarms:number;misses:number;omissions:number;correctRejections:number;
 sequenceCorrect:number;sequenceWrong:number;positionCorrect:number;positionTotal:number;responseTimeMsTotal:number;timedHits:number;
};
export const newCognitiveMetrics=(game:AdvancedLabId,level:number):CognitiveMetrics=>({version:1,game,level:labLevel(level),hits:0,falseAlarms:0,misses:0,omissions:0,correctRejections:0,sequenceCorrect:0,sequenceWrong:0,positionCorrect:0,positionTotal:0,responseTimeMsTotal:0,timedHits:0});
const pick=(n:number,rng:Random)=>Math.floor(Math.min(.999999999,Math.max(0,Number(rng())||0))*n);
function seeded(seed:number):Random{let state=seed>>>0;return()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};}
export const roundKey=(round:AdvancedRound)=>round.kind==='reverse'?`${round.mode}:${round.values.join(',')}`:`${round.kind}:${round.cue}:${round.stimulus}`;

/** Same-kind rounds never repeat immediately, except intentional N-Back matches.
 * A previous session key forces a different generated session even with a constant RNG. */
export function makeAdvancedSession(game:AdvancedLabId,level:number,rng:Random=Math.random,previousKey=''):{key:string;rounds:AdvancedRound[]}{
 const tier=labLevel(level);let seed=pick(2147483647,rng);
 for(let attempt=0;attempt<3;attempt++,seed=(seed+104729)>>>0){
  const random=seeded(seed),rounds:AdvancedRound[]=[];
  if(game==='reverse-memory'){
   for(let i=0;i<8;i++){
    const mode=tier===1?'digits':tier===2?'colors':tier===3?'positions':(['digits','colors','positions'] as const)[i%3];
    const options=mode==='digits'?Array.from({length:10},(_,n)=>String(n)):mode==='colors'?[...MEMORY_COLORS]:Array.from({length:16},(_,n)=>String(n));
    const count=[3,4,4,6][tier-1];let values=labShuffle(options,random).slice(0,count);
    const previous=rounds.at(-1);
    if(previous?.kind==='reverse'&&previous.mode===mode&&previous.values.join(',')===values.join(','))values=[...values.slice(1),values[0]];
    rounds.push({kind:'reverse',mode,options,values,level:tier,showMs:[2700,3000,3200,3600][tier-1],answerMs:[14000,14000,16000,18000][tier-1]});
   }
  }else if(game==='n-back'){
   const history:string[]=[];
   for(let i=0;i<27;i++){
    const n=tier===4?1+Math.floor(i/9)%3:tier,warmup=i<n,match=!warmup&&i%3===2;
    const targetValue=history[i-n];
    const alternatives=['●','▲','■','◆','★','✚'].filter(x=>x!==targetValue);
    const stimulus=match?targetValue:alternatives[pick(alternatives.length,random)];history.push(stimulus);
    rounds.push({kind:'nback',stimulus,n,warmup,target:!warmup&&stimulus===targetValue,level:tier,answerMs:[2800,3000,3300,3000][tier-1],cue:`האם הסמל זהה לזה שהופיע ${n} ${n===1?'צעד':'צעדים'} קודם?`});
   }
  }else{
   const schedule=labShuffle(Array.from({length:24},(_,i)=>i<16),random);
   for(let i=0;i<24;i++){
    const switched=tier===4&&Math.floor(i/6)%2===1;
    const matches=(shape:string,number:number)=>tier===1?shape==='●':tier===2?shape==='●'&&number>=5:tier===3?(shape==='●'?number%2===0:number%2===1):switched?shape==='▲'&&number<5:shape==='●'&&number>=5;
    const candidates=['●','▲'].flatMap(shape=>Array.from({length:9},(_,n)=>({shape,number:n+1}))).filter(({shape,number})=>matches(shape,number)===schedule[i]&&`${shape} ${number}`!==(rounds.at(-1) as DecisionRound|undefined)?.stimulus);
    const {shape,number}=candidates[pick(candidates.length,random)],target=matches(shape,number);
    const cue=tier===1?'לחצו רק כשמופיע עיגול.':tier===2?'לחצו רק על עיגול עם מספר 5 ומעלה.':tier===3?'לחצו על עיגול עם מספר זוגי או על משולש עם מספר אי־זוגי.':switched?'הכלל הוחלף: לחצו רק על משולש עם מספר קטן מ־5.':'לחצו רק על עיגול עם מספר 5 ומעלה.';
    rounds.push({kind:'gonogo',stimulus:`${shape} ${number}`,cue,target,warmup:false,level:tier,answerMs:[2300,2400,2700,2600][tier-1]});
   }
  }
  const key=JSON.stringify(rounds.map(roundKey));
  if(key!==previousKey)return {key,rounds};
 }
 throw new Error('Unable to generate a fresh training session');
}

export function recordAdvancedTrial(current:CognitiveMetrics,round:AdvancedRound,response:boolean|string[]|null,latencyMs:number):CognitiveMetrics{
 const m={...current};if(round.kind!=='reverse'&&round.warmup)return m;
 const latency=Math.max(0,Math.min(round.answerMs,Number.isFinite(latencyMs)?latencyMs:0));
 if(round.kind==='reverse'){
  const answer=Array.isArray(response)?response:[];const expected=[...round.values].reverse();
  const correct=answer.length===expected.length&&answer.every((v,i)=>v===expected[i]);
  m.positionTotal+=expected.length;m.positionCorrect+=expected.filter((v,i)=>answer[i]===v).length;
  if(correct){m.sequenceCorrect++;m.responseTimeMsTotal+=latency;m.timedHits++;}
  else if(answer.length<expected.length)m.omissions++;else m.sequenceWrong++;
 }else if(response===true){
  if(round.target){m.hits++;m.responseTimeMsTotal+=latency;m.timedHits++;}else m.falseAlarms++;
 }else if(round.target&&response===false)m.misses++;
 else if(round.target)m.omissions++;
 else if(round.kind==='nback'&&response===null)m.omissions++;
 else m.correctRejections++;
 return m;
}
export function cognitiveTotals(m:CognitiveMetrics){
 const correct=m.hits+m.correctRejections+m.sequenceCorrect;
 const total=correct+m.falseAlarms+m.misses+m.omissions+m.sequenceWrong;
 return {correct,total,skipped:m.omissions,score:total?Math.round(correct/total*100):null};
}
export function validCognitiveMetrics(value:unknown):value is CognitiveMetrics{
 if(!value||typeof value!=='object')return false;const m=value as CognitiveMetrics;
 return m.version===1&&ADVANCED_LAB_IDS.includes(m.game)&&Number.isInteger(m.level)&&m.level>=1&&m.level<=4
  && ['hits','falseAlarms','misses','omissions','correctRejections','sequenceCorrect','sequenceWrong','positionCorrect','positionTotal','responseTimeMsTotal','timedHits'].every(k=>Number.isFinite(m[k as keyof CognitiveMetrics])&&Number(m[k as keyof CognitiveMetrics])>=0)
  &&m.positionCorrect<=m.positionTotal&&m.timedHits<=m.hits+m.sequenceCorrect;
}
