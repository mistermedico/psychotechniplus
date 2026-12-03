// Procedural exercises are separate from the scored question bank.
// All rounds have bounded generation, deterministic injectable RNG, and explicit rules.
export const LAB_SYMBOLS=['●','▲','■','◆','★','✚'] as const;
export const LAB_COLORS = [
 {name:'אדום',value:'#FF6B6B'}, {name:'כחול',value:'#4DABF7'},
 {name:'ירוק',value:'#51CF66'}, {name:'צהוב',value:'#FFD43B'},
] as const;
const DUAL_SYMBOLS=['●','○','■','□','▲','△'] as const;
export type Random=()=>number;
export function labLevel(level:number){return Math.min(4,Math.max(1,Number.isFinite(level)?Math.floor(level):1));}
function pick(n:number,rng:Random){return Math.floor(Math.max(0,Math.min(0.999999999,Number(rng())||0))*n);}
export function labShuffle<T>(values:readonly T[],rng:Random=Math.random):T[]{
 const a=[...values];
 for(let i=a.length-1;i>0;i--){const j=pick(i+1,rng);[a[i],a[j]]=[a[j],a[i]];}
 return a;
}
export function generateMemory(level=1,rng:Random=Math.random):string[]{
 return Array.from({length:labLevel(level)+2},()=>LAB_SYMBOLS[pick(LAB_SYMBOLS.length,rng)]);
}
export function generateSpatial(level=1,rng:Random=Math.random):number[]{
 return labShuffle(Array.from({length:16},(_,i)=>i),rng).slice(0,labLevel(level)+2);
}
export function generatePressure(level=1,rng:Random=Math.random){
 const tier=labLevel(level);
 const a=2+pick(tier===1?10:tier===2?28:10,rng),b=2+pick(tier<=2?15:10,rng);
 const c=2+pick(7,rng),op=pick(2,rng);
 let expression:string,expected:number;
 if(tier===1||tier===2){expression=op===0?`${a} + ${b}`:`${a} - ${b}`;expected=op===0?a+b:a-b;}
 else if(tier===3){expression=`${a} × ${b}`;expected=a*b;}
 else {expression=op===0?`(${a} + ${b}) × ${c}`:`${a} × ${b} - ${c}`;expected=op===0?(a+b)*c:a*b-c;}
 const shown=pick(2,rng)===0?expected:expected+(pick(2,rng)===0?1:-1)*(1+pick(4,rng));
 return {label:`${expression} = ${shown}`,expression,shown,expected,correct:shown===expected,level:tier};
}
export function generateScanning(level=1,rng:Random=Math.random){
 const tier=labLevel(level);
 const target=LAB_SYMBOLS[pick(LAB_SYMBOLS.length,rng)];
 const count=2+pick(7,rng);
 const distractors=labShuffle(LAB_SYMBOLS.filter(s=>s!==target),rng).slice(0,tier+1);
 const cells=labShuffle(Array.from({length:16},(_,i)=>i<count?target:distractors[pick(distractors.length,rng)]),rng);
 const options=labShuffle([count,count-1,count+1,count+2],rng);
 return {target,count,cells,options,level:tier};
}
export function generateSwitch(level=1,rng:Random=Math.random){
 const tier=labLevel(level),number=1+pick(tier===1?9:30,rng);
 const rule=pick(tier+1,rng);
 const definitions=[
  {prompt:'האם המספר זוגי?',correct:number%2===0},
  {prompt:tier===1?'האם המספר 5 ומעלה?':'האם המספר 15 ומעלה?',correct:number>=(tier===1?5:15)},
  {prompt:'האם המספר מתחלק ב־3?',correct:number%3===0},
  {prompt:'האם המספר אי־זוגי וגם גדול מ־12?',correct:number%2===1&&number>12},
  {prompt:'האם בדיוק אחד מהתנאים מתקיים: זוגי, גדול מ־15?',correct:(number%2===0)!==(number>15)}
 ];
 return {number,rule,prompt:definitions[rule].prompt,correct:definitions[rule].correct,level:tier};
}
export function generateCoding(level=1,rng:Random=Math.random){
 const tier=labLevel(level);
 const symbols=labShuffle(LAB_SYMBOLS,rng).slice(0,tier<=2?4:tier===3?5:6);
 const targetIndex=pick(symbols.length,rng);
 return {symbols,target:symbols[targetIndex],correct:targetIndex+1,options:symbols.map((_,i)=>i+1),level:tier};
}
export function generateReaction(rng:Random=Math.random){
 const common=LAB_SYMBOLS[pick(LAB_SYMBOLS.length,rng)];
 const alternatives=LAB_SYMBOLS.filter(symbol=>symbol!==common);
 const odd=alternatives[pick(alternatives.length,rng)],oddIndex=pick(9,rng);
 return {oddIndex,cells:Array.from({length:9},(_,index)=>index===oddIndex?odd:common)};
}
export function generateInhibition(rng:Random=Math.random){
 return {word:LAB_COLORS[pick(LAB_COLORS.length,rng)],ink:LAB_COLORS[pick(LAB_COLORS.length,rng)]};
}
export function generateDual(rng:Random=Math.random){
 const number=1+pick(9,rng),symbol=DUAL_SYMBOLS[pick(DUAL_SYMBOLS.length,rng)];
 return {number,symbol,correct:number>=5&&['●','■','▲'].includes(symbol)};
}
