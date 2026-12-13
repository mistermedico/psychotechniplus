import React,{useEffect,useRef,useState} from 'react';
import {Alert,AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import {usePreventRemove} from '@react-navigation/native';
import {router} from 'expo-router';
import {Text} from './HebrewText';
import {useUserStore} from '../store/userStore';
import {useAdminStore} from '../store/adminStore';
import {canAccessPerformanceModule} from '../lib/performanceAccess';
import {useSpecialTrainingReport} from '../hooks/useSpecialTrainingReport';
import {advancedLabNames,makeAdvancedSession,newCognitiveMetrics,recordAdvancedTrial,cognitiveTotals,type AdvancedLabId,type AdvancedRound,type CognitiveMetrics} from '../data/advancedLab';

type Run={id:number;owner:string;rounds:AdvancedRound[];index:number;stage:'show'|'answer';deadline:number;stimulusAt:number;startedAt:number;pausedAt:number|null;pausedMs:number;response:boolean|string[]|null;responseAt:number|null;metrics:CognitiveMetrics;finished:boolean};
const instructions:Record<AdvancedLabId,string>={
 'reverse-memory':'זכרו את הרצף משמאל לימין ושחזרו אותו בסדר הפוך אחרי שייעלם. בלוח מיקומים, הספרות מציינות את סדר הביקור. יש 8 סבבים. רמות 1–3: ספרות, צבעים ומיקומים; ברמה 4 סוג הרצף מתחלף.',
 'n-back':'בכל סמל בחרו כן אם הוא זהה לסמל שהופיע N צעדים קודם, ולא אם הוא שונה. בסמלי החימום אין לענות. הסמלים מתחלפים בזמן קבוע גם אחרי תשובה. רמות 1–3 מתאימות ל־1, 2 או 3 צעדים; ברמה 4 המרחק מתחלף בכל 9 סמלים והכלל מוצג מחדש.',
 'go-no-go':'לחצו פעם אחת על ״להגיב״ רק כשהסמל והמספר עומדים בכלל המוצג. בכל מקרה אחר המתינו בלי ללחוץ. הסבב הבא מתחיל אוטומטית. ברמות הגבוהות התנאי מורכב יותר; ברמה 4 הוא מתחלף בכל 6 סבבים.',
};
const colorValues:Record<string,string>={'אדום':'#FF7474','כחול':'#78A9FF','ירוק':'#63D6A0','צהוב':'#FFE076','סגול':'#C39BFF','כתום':'#FFB268'};
// Bounded to 3 games × 4 levels; survives leaving/re-entering this screen.
const previousSessionKeys:Record<string,string>={};

export function AdvancedLabGame({game,onExit}:{game:AdvancedLabId;onExit:()=>void}){
 const {userId}=useUserStore();
 const [level,setLevel]=useState(1),[page,setPage]=useState<'intro'|'run'|'result'>('intro');
 const [snapshot,setSnapshot]=useState<Run|null>(null),[notice,setNotice]=useState(''),[seconds,setSeconds]=useState(0);
 const active=useRef<Run|null>(null),serial=useRef(0),mounted=useRef(true),foreground=useRef(AppState.currentState!=='background'&&AppState.currentState!=='inactive');
 const tapAt=useRef(-Infinity);
 const report=useSpecialTrainingReport('cognitive');
 const refresh=()=>{if(mounted.current&&active.current){setSnapshot({...active.current});setSeconds(Math.max(0,Math.ceil((active.current.deadline-(active.current.pausedAt??Date.now()))/1000)));}};
 const authorized=()=>canAccessPerformanceModule('lab',game,useUserStore.getState().isPremium,useAdminStore.getState().isAdmin);
 const ownerCurrent=(r:Run)=>r.owner===useUserStore.getState().userId;
 const current=(id:number,index:number)=>{const r=active.current;return r&&!r.finished&&r.id===id&&r.index===index&&foreground.current&&r.pausedAt===null&&ownerCurrent(r)?r:null;};
 const complete=(r:Run)=>{
  if(r.finished||!mounted.current)return;r.finished=true;setSnapshot({...r});setPage('result');
  if(ownerCurrent(r))void report.save({title:`${advancedLabNames[game]} · רמה ${r.metrics.level}`,durationMs:Math.max(0,Date.now()-r.startedAt-r.pausedMs),...cognitiveTotals(r.metrics),cognitiveMetrics:{...r.metrics}});
 };
 const finishRound=(id:number,index:number)=>{
  const r=current(id,index);if(!r||r.stage!=='answer')return;
  const round=r.rounds[r.index];
  r.metrics=recordAdvancedTrial(r.metrics,round,r.response,(r.responseAt??Date.now())-r.stimulusAt);
  if(r.index+1>=r.rounds.length){complete(r);return;}
  r.index++;r.response=null;r.responseAt=null;tapAt.current=-Infinity;
  const next=r.rounds[r.index];r.stage=next.kind==='reverse'?'show':'answer';r.stimulusAt=Date.now();r.deadline=Date.now()+(next.kind==='reverse'?next.showMs:next.answerMs);refresh();
 };
 useEffect(()=>{
  mounted.current=true;
  const sub=AppState.addEventListener('change',state=>{
   foreground.current=state==='active';const r=active.current;
   if(!foreground.current&&r&&!r.finished&&r.pausedAt===null){r.pausedAt=Date.now();refresh();}
  });
  const timer=setInterval(()=>{
   const r=active.current;if(!r||r.finished||r.pausedAt!==null||!foreground.current||!ownerCurrent(r))return;
   setSeconds(Math.max(0,Math.ceil((r.deadline-Date.now())/1000)));
   if(Date.now()>=r.deadline){
    if(r.stage==='show'){r.stage='answer';r.stimulusAt=Date.now();r.deadline=Date.now()+r.rounds[r.index].answerMs;r.response=[];refresh();}
    else finishRound(r.id,r.index);
   }
  },80);
  return()=>{mounted.current=false;serial.current++;active.current=null;sub.remove();clearInterval(timer);};
 // The timer operates on the mutable run, not captured presentation state.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[game]);
 useEffect(()=>{
  const r=active.current;if(r&&r.owner!==userId){r.finished=true;active.current=null;setSnapshot(null);setPage('intro');setNotice('החשבון הוחלף. התחילו אימון חדש בחשבון הנוכחי.');}
 },[userId]);
 const exit=()=>{const r=active.current;if(r)r.finished=true;active.current=null;onExit();};
 const leave=()=>{
  const r=active.current;if(!r||r.finished){exit();return;}
  const id=r.id;
  const confirmed=()=>{if(active.current?.id===id&&!active.current.finished)exit();};
  if(Platform.OS==='web'&&typeof window!=='undefined'){if(window.confirm('לצאת מהאימון? התוצאה הנוכחית לא תישמר.'))confirmed();}
  else Alert.alert('לצאת מהאימון?','התוצאה הנוכחית לא תישמר.',[{text:'המשך אימון',style:'cancel'},{text:'יציאה',style:'destructive',onPress:confirmed}]);
 };
 usePreventRemove(page==='run',leave);
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{leave();return true;});return()=>sub.remove();});
 const start=()=>{
  if(active.current&&!active.current.finished||!foreground.current)return;
  if(!authorized()){router.push({pathname:'/performance-plan',params:{area:'lab',module:game}});return;}
  const key=`${game}:${level}`,session=makeAdvancedSession(game,level,Math.random,previousSessionKeys[key]);previousSessionKeys[key]=session.key;
  const first=session.rounds[0],now=Date.now();
  const r:Run={id:++serial.current,owner:useUserStore.getState().userId,rounds:session.rounds,index:0,stage:first.kind==='reverse'?'show':'answer',deadline:now+(first.kind==='reverse'?first.showMs:first.answerMs),stimulusAt:now,startedAt:now,pausedAt:null,pausedMs:0,response:null,responseAt:null,metrics:newCognitiveMetrics(game,level),finished:false};
  active.current=r;tapAt.current=-Infinity;report.begin();setNotice('');refresh();setPage('run');
 };
 const resume=()=>{const r=active.current;if(!r||r.finished||r.pausedAt===null||!foreground.current||!ownerCurrent(r))return;const gap=Date.now()-r.pausedAt;r.deadline+=gap;r.stimulusAt+=gap;if(r.responseAt!==null)r.responseAt+=gap;r.pausedMs+=gap;r.pausedAt=null;refresh();};
 const answer=(value:boolean|string,id:number,index:number)=>{
  const r=current(id,index);if(!r||r.stage!=='answer'||Date.now()>=r.deadline)return;
  const round=r.rounds[index];
  if(round.kind==='reverse'){
   if(typeof value!=='string'||!round.options.includes(value)||Date.now()-tapAt.current<100)return;
   tapAt.current=Date.now();const values=Array.isArray(r.response)?r.response:[];
   if(values.length>=round.values.length)return;r.response=[...values,value];r.responseAt=Date.now();refresh();
  }else{
   if(typeof value!=='boolean'||round.warmup||r.response!==null)return;
   r.response=value;r.responseAt=Date.now();refresh();
  }
 };
 const undo=()=>{const r=active.current;if(!r||!current(r.id,r.index)||r.stage!=='answer'||Date.now()>=r.deadline||!Array.isArray(r.response))return;r.response=r.response.slice(0,-1);r.responseAt=Date.now();refresh();};
 const round=snapshot?.rounds[snapshot.index],totals=snapshot?cognitiveTotals(snapshot.metrics):null;
 const button=(title:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button,disabled&&s.disabled]}><Text style={s.buttonText}>{title}</Text></Pressable>;
 return <ScrollView contentContainerStyle={s.content}>
  {button('חזרה לאימונים',leave)}<Text accessibilityRole="header" style={s.title}>{advancedLabNames[game]}</Text>
  {page==='intro'?<>
   <Text style={s.text}>{instructions[game]}</Text><Text style={s.text}>בחרו רמה. המדדים נשמרים בנפרד לפי משחק ורמה; הם מיועדים לתרגול ואינם אבחון או ציון IQ.</Text>
   <View style={s.row}>{[1,2,3,4].map(n=><Pressable key={n} accessibilityRole="button" accessibilityState={{selected:level===n}} onPress={()=>setLevel(n)} style={[s.level,level===n&&s.selected]}><Text style={s.buttonText}>רמה {n}</Text></Pressable>)}</View>
   {!!notice&&<Text style={s.text}>{notice}</Text>}{button('התחלת האימון',start)}
  </>:page==='result'&&snapshot&&totals?<>
   <Text style={s.title}>האימון הושלם · רמה {snapshot.metrics.level}</Text>
   <Text style={s.text}>{totals.correct} מתוך {totals.total} · דיוק {totals.score??0}%</Text>
   {game==='reverse-memory'?<Text style={s.text}>רצפים נכונים: {snapshot.metrics.sequenceCorrect} · רצפים שגויים: {snapshot.metrics.sequenceWrong} · לא הושלמו: {snapshot.metrics.omissions}{'\n'}מיקומים נכונים ברצף: {snapshot.metrics.positionCorrect} מתוך {snapshot.metrics.positionTotal}</Text>:<Text style={s.text}>פגיעות: {snapshot.metrics.hits} · לחיצות שווא: {snapshot.metrics.falseAlarms}{'\n'}תשובת ״לא״ למטרה: {snapshot.metrics.misses} · {game==='go-no-go'?'מטרות ללא לחיצה':'סבבים ללא תשובה'}: {snapshot.metrics.omissions} · דחיות נכונות: {snapshot.metrics.correctRejections}</Text>}
   <Text style={s.text}>{snapshot.metrics.timedHits?`זמן ממוצע לתגובה נכונה: ${Math.round(snapshot.metrics.responseTimeMsTotal/snapshot.metrics.timedHits)} מילישניות`:'לא נרשמו תגובות נכונות למדידת זמן.'} · זמן תלוי מכשיר</Text>
   <Text style={s.text}>השוו רק אימונים מאותו משחק ובאותה רמה. סמלי החימום אינם נספרים.</Text>
   {report.status==='error'?<><Text style={s.text}>השמירה נכשלה. אפשר לנסות שוב לפני היציאה.</Text>{button('ניסיון שמירה נוסף',()=>void report.retry())}</>:<Text style={s.text}>{report.status==='saved'?'התוצאה נשמרה בהיסטוריה.':report.status==='saving'?'שומר תוצאה…':''}</Text>}
   {button('אימון חדש',()=>{active.current=null;setPage('intro');})}
  </>:snapshot&&round?<>
   <Text style={s.text}>סבב {snapshot.index+1} מתוך {snapshot.rounds.length} · רמה {snapshot.metrics.level} · {seconds} שניות</Text>
   {snapshot.pausedAt!==null?<><Text style={s.title}>האימון מושהה</Text><Text style={s.text}>הזמן נעצר במעבר לרקע. ממשיכים מאותה נקודה.</Text>{button('המשך אימון',resume)}</>:round.kind==='reverse'?<>
    <Text style={s.text}>{snapshot.stage==='show'?'זכרו את הסדר לפי מספרי המקומות, גם אם הרצף יורד לשורה נוספת. אחר כך שחזרו מהסוף להתחלה.':'בחרו את הרצף בסדר הפוך, ואז הגישו.'}</Text>
    {round.mode==='positions'?<View style={s.grid}>{Array.from({length:16},(_,i)=>{const order=round.values.indexOf(String(i));return <Pressable accessibilityRole="button" accessibilityLabel={`שורה ${Math.floor(i/4)+1}, עמודה ${i%4+1}`} key={i} disabled={snapshot.stage==='show'} onPress={()=>answer(String(i),snapshot.id,snapshot.index)} style={[s.cell,snapshot.stage==='show'&&order>=0&&s.selected]}><Text style={s.digit}>{snapshot.stage==='show'&&order>=0?order+1:''}</Text></Pressable>;})}</View>:snapshot.stage==='show'?<View style={s.row}>{round.values.map((v,i)=><View key={i} style={[s.token,round.mode==='colors'&&{borderColor:colorValues[v]}]}><Text style={s.orderLabel}>מקום {i+1}</Text><Text style={round.mode==='digits'?s.digit:s.color}>{v}</Text></View>)}</View>:<View style={s.wrap}>{round.options.map(v=><Pressable accessibilityRole="button" key={v} onPress={()=>answer(v,snapshot.id,snapshot.index)} style={[s.token,round.mode==='colors'&&{borderColor:colorValues[v]}]}><Text style={round.mode==='digits'?s.digit:s.color}>{v}</Text></Pressable>)}</View>}
    {snapshot.stage==='answer'&&<>
     <Text style={s.text}>התשובה שלכם, לפי סדר הבחירה:</Text><View style={s.row}>{(Array.isArray(snapshot.response)?snapshot.response:[]).map((v,i)=><Text style={s.answerToken} key={i}>{round.mode==='positions'?`(${Math.floor(Number(v)/4)+1}, ${Number(v)%4+1})`:v}</Text>)}</View>
     {button('מחיקת הבחירה האחרונה',undo)}{button('הגשת הרצף',()=>finishRound(snapshot.id,snapshot.index),!Array.isArray(snapshot.response)||snapshot.response.length!==round.values.length)}
    </>}
   </>:<>
    <Text style={s.text}>{round.cue}</Text><View style={s.stimulus}><Text style={s.symbol}>{round.stimulus}</Text></View>
    {round.warmup?<Text style={s.text}>חימום — זכרו את הסמל, אין לענות עדיין.</Text>:round.kind==='nback'?<View style={s.row}>{button('כן — תואם',()=>answer(true,snapshot.id,snapshot.index),snapshot.response!==null)}{button('לא — שונה',()=>answer(false,snapshot.id,snapshot.index),snapshot.response!==null)}</View>:button('להגיב',()=>answer(true,snapshot.id,snapshot.index),snapshot.response!==null)}
    <Text accessibilityLiveRegion="polite" style={s.text}>{snapshot.response!==null?'התשובה נקלטה. הסמל הבא יופיע אוטומטית.':'הסמל הבא יופיע אוטומטית.'}</Text>
   </>}
  </>:null}
 </ScrollView>;
}
const s=StyleSheet.create({
 content:{padding:16,paddingBottom:40,gap:14,width:'100%',maxWidth:640,alignSelf:'center'},title:{color:'#F4F7FF',fontSize:24,fontWeight:'700',textAlign:'right',writingDirection:'rtl'},text:{color:'#D3DCF0',fontSize:16,lineHeight:25,textAlign:'right',writingDirection:'rtl'},
 row:{direction:'ltr',flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8},wrap:{direction:'ltr',flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8},
 button:{backgroundColor:'#253F65',borderWidth:1,borderColor:'#6D94CB',padding:13,borderRadius:12,minHeight:46,justifyContent:'center'},buttonText:{color:'#FFFFFF',fontSize:16,textAlign:'center'},disabled:{opacity:.45},level:{minWidth:60,minHeight:46,padding:10,borderWidth:2,borderColor:'#526887',borderRadius:10},selected:{backgroundColor:'#245E60',borderColor:'#79F0D4'},
 token:{direction:'ltr',minWidth:48,minHeight:54,padding:10,borderRadius:10,borderWidth:2,borderColor:'#7390BB',alignItems:'center',justifyContent:'center'},orderLabel:{color:'#AEBFD9',fontSize:12,textAlign:'center'},digit:{direction:'ltr',writingDirection:'ltr',textAlign:'center',color:'#FFFFFF',fontSize:26,fontWeight:'700'},color:{color:'#FFFFFF',fontSize:17,textAlign:'center'},
 grid:{direction:'ltr',flexDirection:'row',flexWrap:'wrap',width:268,alignSelf:'center',gap:4},cell:{direction:'ltr',width:64,height:60,borderWidth:2,borderColor:'#587398',borderRadius:8,alignItems:'center',justifyContent:'center'},answerToken:{direction:'ltr',writingDirection:'ltr',textAlign:'center',color:'#C3FFF0',fontSize:20,padding:5},stimulus:{minHeight:130,justifyContent:'center',alignItems:'center'},symbol:{direction:'ltr',writingDirection:'ltr',textAlign:'center',fontSize:56,color:'#FFFFFF'},
});
