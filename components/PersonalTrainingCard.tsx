import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from "./HebrewText";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors } from '../constants/colors';
import { FontFamily } from '../constants/theme';
import { serverDateKey } from '../utils/date';
import { personalPlanProgress, comparePracticeSamples } from '../utils/trainingEngine';
import type { SessionRecord } from '../lib/db';

type Mode = 'practice' | 'adaptive' | 'review' | 'speed';
type Topic = { id: string; name: string; attempts: number };
type Props = {
  userId: string | null; topics: Topic[]; recommendedTopicId?: string; today: string;
  sessions: SessionRecord[]; loading: boolean; historyError: boolean; recommendedCount: number;
  recommendedMode: Mode; allowReview: boolean; allowSpeed: boolean;
  onTrain: (topicId: string, mode: Mode, count: number) => void;
};
const phaseLabels={baseline:'היכרות עם כל התחומים',weakness:'חיזוק נקודות חולשה',speed:'תרגול מהירות ודיוק',review:'חזרה ושילוב מיומנויות'} as const;
const storageKey=(id:string)=>'ptplus.personalPlan.v1:'+encodeURIComponent(id);
type Saved={owner:string;start:string|null;ready:boolean;error:boolean};
export function PersonalTrainingCard({userId,topics,recommendedTopicId,today,sessions,loading,historyError,recommendedCount,recommendedMode,allowReview,allowSpeed,onTrain}: Props) {
  const [saved,setSaved]=useState<Saved>({owner:'',start:null,ready:false,error:false});
  const [writing,setWriting]=useState(false);
  const ownerRef=useRef(userId);
  const writeRef=useRef(false);
  ownerRef.current=userId;
  useEffect(()=>{
    let cancelled=false;
    setSaved({owner:userId??'',start:null,ready:false,error:false});
    if(!userId)return;
    AsyncStorage.getItem(storageKey(userId)).then(start=>{
      if(!cancelled)setSaved({owner:userId,start:start&&personalPlanProgress(start,today,[],serverDateKey)?start:null,ready:true,error:false});
    }).catch(()=>{
      if(!cancelled)setSaved({owner:userId,start:null,ready:true,error:true});
    });
    return()=>{cancelled=true;};
  },[userId]);
  const owned=saved.owner===userId&&saved.ready;
  const records=sessions.filter(s=>s.userId===userId);
  const plan=owned&&saved.start?personalPlanProgress(saved.start,today,records,serverDateKey):null;
  const baseline=topics.filter(t=>t.attempts<5);
  const recommended=topics.find(t=>t.id===recommendedTopicId)??topics[0];
  const planTopic=plan?.phase==='baseline'?(baseline[0]??recommended):recommended;
  const mode:Mode=plan?.phase==='speed'&&allowSpeed?'speed':plan?.phase==='review'&&allowReview?'review':recommendedMode;
  const comparison=recommended?comparePracticeSamples(records,recommended.id):null;
  const begin=async()=>{
    if(!userId||!owned||writeRef.current)return;
    const owner=userId;
    writeRef.current=true;setWriting(true);
    try {
      await AsyncStorage.setItem(storageKey(owner),today);
      if(ownerRef.current===owner)setSaved({owner,start:today,ready:true,error:false});
    } catch {
      if(ownerRef.current===owner)setSaved(s=>({...s,error:true}));
    } finally {writeRef.current=false;setWriting(false);}
  };
  if(!userId||!topics.length)return null;
  return <View style={styles.group}>
    {baseline.length>0&&<View style={styles.card}>
      <Text style={styles.title}>אבחון ראשוני לפי תחום</Text>
      <Text style={styles.copy}>הערכת אימון ראשונית, לא מבחן IQ תקני. מומלץ להשלים לפחות 5 תשובות בכל תחום.</Text>
      {topics.map(t=><View key={t.id} style={styles.line}>
        <Text style={styles.lineText}>{t.name}</Text>
        <Text style={styles.metric}>{Math.min(5,t.attempts)}/5</Text>
      </View>)}
      <Pressable accessibilityRole="button" style={styles.button} onPress={()=>onTrain(baseline[0].id,recommendedMode,Math.min(5,recommendedCount))}>
        <Text style={styles.buttonText}>תרגול אבחון · {baseline[0].name}</Text>
      </Pressable>
    </View>}
    <View style={styles.card}>
      <Text style={styles.title}>מסלול אימונים ל־30 יום</Text>
      {!owned?<ActivityIndicator color={Colors.primaryLight}/>:plan?<React.Fragment>
        <Text style={styles.copy}>{plan.expired?'המסלול הסתיים':`יום ${plan.day} מתוך 30 · ${phaseLabels[plan.phase]}`}</Text>
        <Text style={styles.metric}>{loading?'טוען התקדמות…':historyError?'לא ניתן לאמת התקדמות כרגע':`${records.length>=60?'לפחות ':''}${plan.completedDays} ימי אימון שנשמרו מתוך 30`}</Text>
        {!loading&&!historyError&&<View style={styles.track}><View style={[styles.fill,{width:`${Math.min(100,plan.completedDays/30*100)}%`}]}/></View>}
        {plan.expired?<Pressable disabled={writing} accessibilityRole="button" style={styles.button} onPress={()=>void begin()}><Text style={styles.buttonText}>התחלת מסלול חדש</Text></Pressable>:planTopic&&<Pressable accessibilityRole="button" style={styles.button} onPress={()=>onTrain(planTopic.id,mode,Math.max(1,recommendedCount))}>
          <Text style={styles.buttonText}>{plan.todayComplete?'אימון נוסף':'אימון להיום'} · {planTopic.name}</Text>
        </Pressable>}
      </React.Fragment>:<React.Fragment>
        <Text style={styles.copy}>שבוע אבחון, שבוע חיזוק, שבוע מהירות ודיוק, ו־9 ימי חזרה ושילוב. ההמלצות מותאמות לביצועים ולגישה הזמינה.</Text>
        <Pressable disabled={writing} accessibilityRole="button" style={styles.button} onPress={()=>void begin()}><Text style={styles.buttonText}>התחלת מסלול אישי</Text></Pressable>
      </React.Fragment>}
      {saved.error&&owned&&<Text accessibilityRole="alert" style={styles.copy}>לא ניתן לשמור או לטעון את המסלול במכשיר. אפשר לנסות שוב.</Text>}
      <Text style={styles.small}>תאריך ההתחלה נשמר במכשיר; ההתקדמות מחושבת מתוך עד 60 האימונים האחרונים שנשמרו בחשבון.</Text>
    </View>
    {recommended&&<View style={styles.card}>
      <Text style={styles.title}>מהירות מול דיוק · {recommended.name}</Text>
      {comparison&&!historyError?<React.Fragment>
        <Text style={styles.copy}>השוואה בין 10 תשובות אחרונות ל־10 הקודמות, באותו נושא ובאותו מצב תרגול. זו השוואת אימון תיאורית.</Text>
        {[{label:'10 אחרונות',v:comparison.recent},{label:'10 קודמות',v:comparison.earlier}].map(x=><View key={x.label} style={styles.sample}>
          <Text style={styles.lineText}>{x.label}</Text>
          <Text style={styles.metric}>{x.v.accuracy}% דיוק · {x.v.medianSeconds===null?'זמן לא מספיק':`${x.v.medianSeconds} שנ׳ חציון`} · קושי ממוצע {x.v.difficulty}</Text>
        </View>)}
      </React.Fragment>:<Text style={styles.copy}>{historyError?'לא ניתן לטעון היסטוריה כרגע':loading?'טוען נתוני תרגול…':'נדרשות לפחות 20 תשובות באותו נושא ובאותו מצב תרגול להשוואה.'}</Text>}
    </View>}
  </View>;
}
const styles=StyleSheet.create({
 group:{marginHorizontal:16,marginBottom:12,gap:12,minWidth:0},
 card:{backgroundColor:'#151C2D',borderColor:'#2A344B',borderWidth:1,borderRadius:16,padding:14,gap:9,minWidth:0},
 title:{fontFamily:FontFamily.bold,fontSize:17,color:Colors.text,textAlign:'right'},
 copy:{fontFamily:FontFamily.medium,fontSize:13,color:Colors.textSecondary,textAlign:'right',lineHeight:21},
 small:{fontFamily:FontFamily.regular,fontSize:11,color:Colors.textSecondary,textAlign:'right',lineHeight:17},
 line:{ direction: 'ltr', flexDirection:'row-reverse',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:8},
 lineText:{fontFamily:FontFamily.medium,color:Colors.text,fontSize:14,textAlign:'right'},
 metric:{fontFamily:FontFamily.medium,color:Colors.primaryLight,fontSize:13,textAlign:'right'},
 button:{backgroundColor:'#5A52D5',borderRadius:12,minHeight:48,justifyContent:'center',padding:10},
 buttonText:{color:'#fff',fontFamily:FontFamily.bold,fontSize:14,textAlign:'center'},
 track:{height:8,backgroundColor:'#293348',borderRadius:5,overflow:'hidden'},
 fill:{height:8,backgroundColor:'#A5A0FF',borderRadius:5},
 sample:{borderTopWidth:1,borderTopColor:'#2A344B',paddingTop:8,gap:5},
});
