import React,{useCallback,useState} from 'react';
import { View, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from "./HebrewText";
import {useFocusEffect} from 'expo-router';
import {useUserStore} from '../store/userStore';
import {loadUserSessionHistory} from '../lib/db';
import {loadLocalTrainingReports,loadTrainingReports,type TrainingReport} from '../lib/trainingReports';
import {summarizeBehavior} from '../utils/trainingEngine';
import {Colors} from '../constants/colors';
import {FontFamily} from '../constants/theme';

export function TrainingHistory(){
  const userId=useUserStore(s=>s.userId);
  const [reports,setReports]=useState<TrainingReport[]>([]);
  const [expanded,setExpanded]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  const [limit,setLimit]=useState(5);
  useFocusEffect(useCallback(()=>{
    let canceled=false;
    setLoading(true);setExpanded(null);setReports([]);
    if(!userId){setLoading(false);return;}
    void (async()=>{
      const local=await loadLocalTrainingReports(userId);
      if(!canceled){setReports(local);setLoading(false);}
      const [remote,canonical]=await Promise.all([
        loadTrainingReports(userId).catch(()=>local),
        loadUserSessionHistory(userId,50).catch(()=>[]),
      ]);
      if(canceled)return;
      const map=new Map(remote.map(r=>[r.id,r]));
      for(const session of canonical){
        const old=map.get(session.id);
        // Ordinary server scores remain authoritative. Behavioral metadata
        // can come from the optional observational report.
        map.set(session.id,{
          id:session.id,userId,kind:'practice',title:old?.title??session.templateName??'תרגול פסיכוטכני',
          topicId:session.topicId,startedAt:session.startedAt,completedAt:session.completedAt,
          total:session.totalQuestions,correct:session.correctAnswers,skipped:session.skippedQuestions,
          score:session.score,durationMs:session.timeSpentSeconds*1000,canonicalSaved:true,
          answers:session.answers.map(a=>{
            const metrics=old?.answers?.find(x=>x.questionId===a.questionId&&x.isCorrect===a.isCorrect&&!!x.isSkipped===!!a.isSkipped);
            return {...a,questionDifficulty:a.difficulty,timeSpentMs:metrics?.timeSpentMs,firstSelectionMs:metrics?.firstSelectionMs,answerChanges:metrics?.answerChanges};
          }),
        });
      }
      setReports([...map.values()].sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt)).slice(0,50));
    })().catch(()=>{if(!canceled)setLoading(false);});
    return()=>{canceled=true;};
  },[userId]));
  if(!userId)return null;
  const visible=reports.filter(r=>r.userId===userId);
  return <View style={styles.root}>
    <Text accessibilityRole="header" style={styles.heading}>היסטוריית אימונים ודוחות</Text>
    <Text style={styles.note}>תרגולים, מבחני חשיבה ומעבדות ביצועים. ציוני המעבדות הם מדדי אימון בלבד.</Text>
    {loading?<ActivityIndicator color={Colors.primaryLight}/>:visible.length===0?<Text style={styles.note}>לא נמצאו דוחות שמורים עדיין.</Text>:visible.slice(0,limit).map(report=>{
      const open=expanded===report.id;
      const b=summarizeBehavior(report.answers??[]);
      const d=new Date(report.completedAt);
      return <View key={report.id} style={styles.card}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setExpanded(open?null:report.id)} style={styles.header}>
          <View style={{flex:1,minWidth:0}}><Text style={styles.title}>{report.title}</Text><Text style={styles.note}>{Number.isNaN(d.getTime())?'':d.toLocaleDateString('he-IL')} · {report.total} משימות</Text></View>
          <Text style={styles.score}>{report.score===null?'—':report.score+'%'}</Text>
          <Text style={styles.note}>{open?'−':'+'}</Text>
        </Pressable>
        {open&&<View style={{gap:8,paddingTop:8}}>
          <Text style={styles.note}>{report.kind==='practice'?'נכונות':'נכונות מלאות'}: {report.correct} · ללא תשובה: {report.skipped}</Text>
          <Text style={styles.note}>זמן כולל: {Math.round(report.durationMs/1000)} שניות</Text>
          {report.cognitiveMetrics&&<>
            <Text style={styles.title}>מדדי המשחק · רמה {report.cognitiveMetrics.level}</Text>
            {report.cognitiveMetrics.game==='reverse-memory'
              ? <Text style={styles.note}>רצפים נכונים: {report.cognitiveMetrics.sequenceCorrect} · שגויים: {report.cognitiveMetrics.sequenceWrong} · לא הושלמו: {report.cognitiveMetrics.omissions}{'\n'}מיקומים נכונים: {report.cognitiveMetrics.positionCorrect} מתוך {report.cognitiveMetrics.positionTotal}</Text>
              : <Text style={styles.note}>פגיעות: {report.cognitiveMetrics.hits} · לחיצות שווא: {report.cognitiveMetrics.falseAlarms} · דחיות נכונות: {report.cognitiveMetrics.correctRejections}{'\n'}תשובת ״לא״ למטרה: {report.cognitiveMetrics.misses} · {report.cognitiveMetrics.game==='go-no-go'?'מטרות ללא לחיצה':'סבבים ללא תשובה'}: {report.cognitiveMetrics.omissions}</Text>}
            <Text style={styles.note}>{report.cognitiveMetrics.timedHits?`זמן ממוצע לתגובה נכונה: ${Math.round(report.cognitiveMetrics.responseTimeMsTotal/report.cognitiveMetrics.timedHits)} מילישניות`:'אין תגובות נכונות למדידת זמן.'} · השוו רק לאותו משחק ולאותה רמה.</Text>
          </>}
          {report.kind==='practice'&&report.canonicalSaved===false&&<Text style={styles.note}>נשמר במכשיר, ממתין לאימות שמירה בחשבון.</Text>}
          {!!report.answers?.length&&<>
            <Text style={styles.title}>מדדי פתרון</Text>
            <Text style={styles.note}>דיוק מתוך נענו: {b.accuracy===null?'—':b.accuracy+'%'} · זמן חציוני: {b.medianMs===null?'—':(b.medianMs/1000).toFixed(1)+' שנ׳'}</Text>
            <Text style={styles.note}>שינוי תשובה: {b.tracked?b.changed+' מתוך '+b.tracked:'לא נמדד'}</Text>
            {report.answers.slice(0,100).map((answer,i)=><View key={answer.questionId+'_'+i} style={styles.answer}><Text style={{flex:1,color:Colors.textSecondary,fontFamily:FontFamily.regular,textAlign:'right'}}>שאלה {i+1} · קושי {answer.questionDifficulty}/10 · {answer.timeSpent} שנ׳</Text><Text style={{color:answer.isSkipped?Colors.textSecondary:answer.isCorrect?Colors.success:Colors.danger,fontFamily:FontFamily.bold}}>{answer.isSkipped?'דולגה':answer.isCorrect?'נכון':'שגוי'}</Text></View>)}
          </>}
        </View>}
      </View>
    })}
    {visible.length>limit&&<Pressable accessibilityRole="button" onPress={()=>setLimit(v=>v+5)} style={{minHeight:44,justifyContent:'center'}}><Text style={[styles.title,{ alignSelf: 'stretch', color:Colors.primaryLight,textAlign:'right'}]}>הצג דוחות נוספים</Text></Pressable>}
  </View>;
}
const styles=StyleSheet.create({
 root:{marginHorizontal:12,marginVertical:12,padding:14,borderRadius:18,borderWidth:1,borderColor:'#34415B',backgroundColor:'#11192A',gap:10},
 heading:{color:Colors.text,fontFamily:FontFamily.bold,fontSize:19,textAlign:'right'},
 note:{color:Colors.textSecondary,fontFamily:FontFamily.regular,fontSize:12,lineHeight:19,textAlign:'right'},
 card:{backgroundColor:'#1A2539',borderRadius:12,padding:12,gap:8},
 header:{ direction: 'ltr', flexDirection:'row-reverse',alignItems:'center',gap:10,minHeight:44},
 title:{color:Colors.text,fontFamily:FontFamily.bold,fontSize:15,textAlign:'right'},
 score:{color:Colors.primaryLight,fontFamily:FontFamily.bold,fontSize:19},
 answer:{ direction: 'ltr', flexDirection:'row-reverse',gap:8,alignItems:'center',paddingVertical:5,borderTopWidth:1,borderTopColor:'#34415B'},
});
