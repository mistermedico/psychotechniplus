import React,{useEffect,useRef,useState} from 'react';
import {View,Pressable,StyleSheet,Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Text} from './HebrewText';
import {FontFamily} from '../constants/theme';
import {dailyGoal} from '../utils/guidedPractice';
import {trackGrowth} from '../lib/growth';

type Props={owner:string;today:string;topicName:string;answered:number;streak:number;max:number;loading:boolean;partial:boolean;onStart:(count:number)=>void};
export function DailyTrainingCard({owner,today,topicName,answered,streak,max,loading,partial,onStart}:Props){
  const [saved,setSaved]=useState({owner:'',goal:5,ready:false,error:false});
  const ownerRef=useRef(owner);ownerRef.current=owner;
  const writing=useRef(false);
  const [busy,setBusy]=useState(false);
  const key='ptplus.dailyGoal.v1:'+encodeURIComponent(owner);
  useEffect(()=>{
    let live=true;setBusy(false);setSaved({owner,goal:5,ready:false,error:false});
    void AsyncStorage.getItem(key).then(v=>{if(live)setSaved({owner,goal:dailyGoal(v),ready:true,error:false});})
      .catch(()=>{if(live)setSaved({owner,goal:5,ready:true,error:true});});
    return()=>{live=false;};
  },[owner,key]);
  const ready=saved.owner===owner&&saved.ready;
  const goal=dailyGoal(ready?saved.goal:5,max),done=answered>=goal;
  const viewed=useRef(''),met=useRef('');
  useEffect(()=>{const id=owner+today;if(owner&&ready&&viewed.current!==id){viewed.current=id;trackGrowth('day_plan_view');}},[owner,today,ready]);
  useEffect(()=>{const id=owner+today;if(owner&&ready&&!loading&&done&&met.current!==id){met.current=id;trackGrowth('day_goal_met');}},[owner,today,ready,loading,done]);
  const choose=async(value:number)=>{
    if(!ready||writing.current)return;
    const currentOwner=owner;writing.current=true;setBusy(true);
    try{await AsyncStorage.setItem(key,String(value));if(ownerRef.current===currentOwner)setSaved({owner,goal:value,ready:true,error:false});}
    catch{if(ownerRef.current===currentOwner)setSaved(s=>({...s,error:true}));}
    finally{writing.current=false;if(ownerRef.current===currentOwner)setBusy(false);}
  };
  return <View style={s.card}>
    <Text accessibilityRole="header" style={s.title}>{done&&!loading?'היעד היומי הושלם ✓':'התוכנית שלך להיום'}</Text>
    <Text style={s.copy}>{topicName} · {goal} תשובות בקצב שלכם, ואז קריאת הסבר אחד.</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="בחירת יעד יומי" style={s.choices}>{[5,10,15].filter(n=>n<=max).map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={`יעד יומי: ${n} שאלות`} accessibilityState={{checked:goal===n,disabled:!ready||busy}} {...(Platform.OS === 'web' ? { 'aria-checked': goal === n } : {})} disabled={!ready||busy} onPress={()=>void choose(n)} style={[s.choice,goal===n&&s.selected]}><Text style={s.choiceText}>{n} שאלות</Text></Pressable>)}</View>
    <Text style={s.copy}>{loading?'טוען את ההתקדמות…':`${Math.min(answered,goal)} מתוך ${goal} תשובות היום${partial?' · לפי האימונים שנשמרו במכשיר':''}`}</Text>
    <View accessibilityRole="progressbar" accessibilityLabel="התקדמות ליעד היומי" accessibilityValue={{min:0,max:goal,now:loading?0:Math.min(answered,goal)}} style={s.track}><View style={[s.fill,{width:`${loading?0:Math.min(100,answered/goal*100)}%`}]}/></View>
    <Text style={s.small}>{streak===1?'יום ראשון ברצף. עוד אימון מחר ימשיך את הרצף.':streak>1?`${streak} ימים ברצף. גם אימון קצר ממשיך את ההרגל.`:'אפשר להתחיל רצף חדש היום. כל אימון קצר נחשב.'}</Text>
    <Pressable accessibilityRole="button" disabled={!ready || loading || busy} accessibilityState={{disabled:!ready || loading || busy}} style={[s.button, (!ready || busy || loading) && {opacity:0.55}]} onPress={()=>{if(!ready || loading || busy)return;trackGrowth('day_plan_start');onStart(Math.max(1,Math.min(max,done?goal:goal-answered)));}}><Text style={s.buttonText}>{done?'אימון נוסף בקצב שלכם':'מתחילים את האימון היומי'}</Text></Pressable>
    {saved.error&&ready&&<Text accessibilityRole="alert" style={s.small}>לא הצלחנו לשמור את בחירת היעד. אפשר להמשיך להתאמן ולנסות לבחור שוב.</Text>}
  </View>;
}
const rtl={textAlign:'right',writingDirection:'rtl'} as const;
const s=StyleSheet.create({
  card:{direction:'ltr',marginHorizontal:18,marginBottom:22,padding:18,borderRadius:22,borderWidth:1,borderColor:'#35544D',backgroundColor:'#122822',gap:12},
  title:{...rtl,fontFamily:FontFamily.bold,fontSize:21,lineHeight:29,color:'#E2FFF3'},
  copy:{...rtl,fontFamily:FontFamily.medium,fontSize:14,lineHeight:23,color:'#CBDED8'},
  small:{...rtl,fontFamily:FontFamily.regular,fontSize:12,lineHeight:20,color:'#A6C4B9'},
  choices:{direction:'ltr',flexDirection:'row-reverse',flexWrap:'wrap',gap:8},
  choice:{minHeight:44,paddingHorizontal:12,paddingVertical:10,borderRadius:12,borderWidth:1,borderColor:'#526B64'},
  selected:{backgroundColor:'#315849',borderColor:'#A7E5CB'},choiceText:{...rtl,fontFamily:FontFamily.medium,color:'#E2FFF3'},
  track:{height:7,borderRadius:5,overflow:'hidden',backgroundColor:'#31483E',alignItems:'flex-end'},fill:{height:7,backgroundColor:'#A7E5CB'},
  button:{minHeight:48,padding:12,borderRadius:14,backgroundColor:'#A7E5CB',justifyContent:'center'},buttonText:{...rtl,fontFamily:FontFamily.bold,fontSize:15,color:'#10251D'},
});
