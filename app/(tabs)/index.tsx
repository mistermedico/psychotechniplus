import React, { useRef, useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Animated } from 'react-native';
import { Text } from "../../components/HebrewText";
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { DailyTrainingCard } from '../../components/DailyTrainingCard';
import { dailyPracticeCount,mergePracticeHistory } from '../../utils/guidedPractice';
import { loadLocalTrainingReports } from '../../lib/trainingReports';
import { trackGrowth } from '../../lib/growth';
import * as Haptics from '../../utils/haptics';
import { useUserStore } from '../../store/userStore';
import { useAdminStore } from '../../store/adminStore';
import { Colors } from '../../constants/colors';
import { FontFamily } from '../../constants/theme';
import { LEVEL_LABELS } from '../../utils/adaptive';
import { recommendTopic, estimateAbility, exposureMap } from '../../utils/trainingEngine';
import { resumeParams } from '../../utils/trainingSafety';
import { usePracticeStore } from '../../store/practiceStore';
import { useFocusEffect } from 'expo-router';
import { visiblePracticeTopics } from '../../utils/topicVisibility';
import { serverDateKey } from '../../utils/date';
import { canAccessMode, canAccessPremiumFeature, canAccessTopic, canAccessQuestion } from '../../lib/accessControl';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { PremiumUpgradeCard } from '../../components/PremiumUpgradeCard';
import { PersonalTrainingCard } from '../../components/PersonalTrainingCard';
import { AdBanner } from '../../components/AdBanner';
import { loadUserSessionHistory, type SessionRecord } from '../../lib/db';

const TOPIC_META: Record<string, { icon: string; gradient: [string, string]; glow: string }> = {
  topic_quantitative: { icon: '⚡', gradient: ['#5A52D5', '#7C6FF7'], glow: '#7C6FF7' },
  topic_verbal:       { icon: '📖', gradient: ['#10B981', '#34D399'], glow: '#34D399' },
  topic_logic:        { icon: '🧩', gradient: ['#A855F7', '#C084FC'], glow: '#C084FC' },
  topic_spatial:      { icon: '◈',  gradient: ['#F59E0B', '#FBBF24'], glow: '#FBBF24' },
};

const BADGE_INFO: Record<string, { icon: string; label: string }> = {
  first_session: { icon: '🌱', label: 'סשן ראשון' },
  streak_7: { icon: '🔥', label: '7 ימים' },
  streak_30: { icon: '🌟', label: '30 ימים' },
  perfect_score: { icon: '💯', label: 'מושלם' },
  speed_master: { icon: '⚡', label: 'מהיר' },
  topic_complete: { icon: '🏆', label: 'נושא' },
  simulation_pass: { icon: '🎖️', label: 'סימולציה' },
  level_up: { icon: '⬆️', label: 'רמה' },
};

export default function Dashboard() {
  const insets = useSafeAreaInsets();
  const entry=useLocalSearchParams<{start?:string}>();
  const launchRef=useRef(false);
  const [now,setNow]=useState(Date.now());
  useFocusEffect(React.useCallback(()=>{launchRef.current=false;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),60000);return()=>clearInterval(timer);},[]));
  const reducedMotion = useReducedMotion();
  const {
    name, streak, level, xp, badges,
    totalSessions, totalCorrect, totalAnswered,
    getTopicLevel, getTopicAccuracy, topicPerformance, isPremium, userId, isLoaded,
  } = useUserStore();

  const { dailyChallenges, targets, topics, appConfig, premiumConfig, practiceSettings, isAdmin, freePracticeLimit } = useAdminStore();

  const selectedTarget =
    targets.find(t => t.id === 'target_psychometric' && t.isActive !== false && !t.comingSoon);
  const targetTopics = selectedTarget ? visiblePracticeTopics(topics.filter(t => t.targetId === selectedTarget.id)) : [];

  // Daily challenges are keyed by the server's (Israel) calendar day.
  const today = serverDateKey(new Date(now));
  const firstPractice=totalAnswered===0&&totalSessions===0;
  const todayChallenge = dailyChallenges.find(c => c.date === today);
  const availableTopics = targetTopics.filter(t => canAccessTopic(t, isPremium, premiumConfig));
  const mainTopic = recommendTopic(availableTopics, topicPerformance, Date.now());
  const recommendedCount = isPremium ? 10 : Math.max(1, Math.min(10, freePracticeLimit || 10, premiumConfig.freeUserDailyQuestionLimit || 10));
  const recommendedMode = canAccessMode('adaptive', isPremium, premiumConfig, practiceSettings.premiumOnlyModes) ? 'adaptive' : 'practice';
  const showDailyChallenge =
    appConfig.featureFlags.dailyChallenge !== false &&
    (Boolean(todayChallenge) || (Boolean(mainTopic) && appConfig.featureFlags.speedMode !== false));
  const dailyChallengeLocked = !canAccessPremiumFeature('dailyChallenge', isPremium, premiumConfig);
  const challengeMode =
    appConfig.featureFlags.speedMode !== false &&
    canAccessMode('speed', isPremium, premiumConfig, practiceSettings.premiumOnlyModes)
      ? 'speed'
      : 'practice';
  const title = mainTopic ? LEVEL_LABELS[getTopicLevel(mainTopic.id)] : LEVEL_LABELS['beginner'];
  const accuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  const xpPercent = Math.min(100, Math.round((xp / (level * 100)) * 100));
  const recentBadges = badges.slice(-3);
  const [recentSessions, setRecentSessions] = useState<SessionRecord[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState(false);
  const activeTraining = usePracticeStore(s=>s.session);
  const trainingReady=usePracticeStore(s=>s.hasHydratedSession&&s.hydratedOwner===userId&&!s.hydrationFailed);
  const hydrateTraining = usePracticeStore(s=>s.hydrateSession);
  useFocusEffect(React.useCallback(()=>{if(userId)void hydrateTraining(userId);},[hydrateTraining,userId]));
  const savedParams=resumeParams(activeTraining?.sourceKey,userId);
  const savedTopic=topics.find(t=>t.id===activeTraining?.topicId);
  const canResume=!!activeTraining&&!!savedParams&&(!savedTopic||canAccessTopic(savedTopic,isPremium,premiumConfig))&&canAccessMode(activeTraining.mode,isPremium,premiumConfig,practiceSettings.premiumOnlyModes)&&(activeTraining.mode!=='simulation'||isPremium)&&[...activeTraining.questions,...(activeTraining.adaptiveCandidates??[])].every(q=>canAccessQuestion(q,isPremium));
  const resumeTraining=()=>{if(launchRef.current)return;if(canResume&&savedParams&&activeTraining){launchRef.current=true;router.navigate({pathname:'/practice-session',params:{...savedParams,resumeSessionId:activeTraining.id}});}};

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setRecentSessions([]);
      setSessionsLoading(false);
      setSessionsError(false);
      return;
    }
    setRecentSessions(old=>old.filter(r=>r.userId===userId));
    setSessionsLoading(true);
    setSessionsError(false);
    Promise.allSettled([loadUserSessionHistory(userId,60),loadLocalTrainingReports(userId)])
      .then(([remote,local])=>{if(cancelled)return;setRecentSessions(mergePracticeHistory(userId,remote.status==='fulfilled'?remote.value:[],local.status==='fulfilled'?local.value:[]));setSessionsError(remote.status==='rejected'||local.status==='rejected');})
      .finally(() => { if (!cancelled) setSessionsLoading(false); });
    return () => { cancelled = true; };
  }, [userId, totalSessions]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'בוקר טוב' : hour < 17 ? 'שלום' : 'ערב טוב';

  // Animations
  const fadeIn = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(24)).current;
  useEffect(() => {
    if (reducedMotion) { fadeIn.setValue(1); slideUp.setValue(0); return; }
    const entrance = Animated.parallel([
      Animated.timing(fadeIn, { toValue: 1, duration: 320, useNativeDriver: true }),
      Animated.timing(slideUp, { toValue: 0, duration: 320, useNativeDriver: true }),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [reducedMotion, fadeIn, slideUp]);

  const go = (topicId: string, opts?: { questionLimit?: string; mode?: string; starter?:boolean }) => {
    if (!topicId || !selectedTarget || launchRef.current) return;
    launchRef.current=true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.navigate({
      pathname: '/practice-session',
      params: { topicId, targetId: selectedTarget?.id ?? '', mode: opts?.mode ?? 'practice', ...(opts?.questionLimit ? { questionLimit: opts.questionLimit } : {}),...(opts?.starter?{starter:'1'}:{}) },
    });
  };

  const starterSeen=useRef('');
  useEffect(()=>{if(isLoaded&&userId&&firstPractice&&starterSeen.current!==userId){starterSeen.current=userId;trackGrowth('starter_view');}},[isLoaded,userId,firstPractice]);
  useEffect(()=>{
    if(entry.start!=='1'||!isLoaded||!userId||!trainingReady||!selectedTarget||!mainTopic)return;
    router.setParams({start:undefined});
    if(canResume)resumeTraining();
    else if(firstPractice)go(mainTopic.id,{mode:'practice',questionLimit:'5',starter:true});
  },[entry.start,isLoaded,userId,trainingReady,selectedTarget?.id,mainTopic?.id,canResume,firstPractice]);
  const [showPlan, setShowPlan] = useState(false);
  const [showAllSessions, setShowAllSessions] = useState(false);
  const ownedSessions = recentSessions.filter(item => item.userId === userId);
  const latest = exposureMap(ownedSessions.slice().sort((a,b) => (Date.parse(a.completedAt)||0)-(Date.parse(b.completedAt)||0)).flatMap(s => s.answers.map(a => ({ questionId:a.questionId,isCorrect:a.isCorrect,isSkipped:a.isSkipped,date:s.completedAt }))));
  const mistakes = [...latest.values()].filter(a => !a.correct).length;
  const reviewTopic = [...availableTopics].sort((a,b) => (topicPerformance[b.id]?.history??[]).slice(-20).filter(x=>!x.isCorrect).length-(topicPerformance[a.id]?.history??[]).slice(-20).filter(x=>!x.isCorrect).length)[0];
  const startChallenge = () => {
    if (dailyChallengeLocked) { router.push('/paywall'); return; }
    if (todayChallenge) router.push({pathname:'/practice-session',params:{targetId:selectedTarget?.id??'target_psychometric',mode:challengeMode,questionLimit:'1',challengeQuestionId:todayChallenge.questionId,challengeId:todayChallenge.id}});
    else if(mainTopic) go(mainTopic.id,{mode:challengeMode,questionLimit:'10'});
  };

  return <View style={styles.root}><SafeAreaView style={styles.safe} edges={['top']}>
    <ScrollView contentContainerStyle={[styles.content,{paddingBottom:insets.bottom+116}]} showsVerticalScrollIndicator={false}>
      <Animated.View style={[styles.header,{opacity:fadeIn}]}>
        <View style={styles.copy}><Text style={styles.eyebrow}>{greeting}, {name||'מתאמן'}</Text><Text style={styles.pageTitle}>כל אימון הוא התקדמות.</Text><Text style={styles.subtitle}>צעד קטן היום. יותר ביטחון למבחן.</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="הפרופיל שלי" onPress={()=>router.push('/(tabs)/profile')} style={({pressed})=>[styles.avatar,pressed&&styles.pressed]}><Ionicons name="person-outline" size={23} color="#C8C2FF"/></Pressable>
      </Animated.View>
      <Animated.View style={[styles.section,{opacity:fadeIn,transform:[{translateY:slideUp}]}]}>
        <LinearGradient colors={['#292448','#191B31']} start={{x:1,y:0}} end={{x:0,y:1}} style={styles.hero}>
          <View style={styles.row}><View style={styles.heroTag}><View style={styles.dot}/><Text style={styles.tagText}>{canResume?'האימון שלך מחכה':'הצעד הבא שלך'}</Text></View><Ionicons name={canResume?'play-circle-outline':'sparkles-outline'} size={24} color="#C8C2FF"/></View>
          <Text style={styles.heroTitle}>{canResume?'ממשיכים מאיפה שעצרת':mainTopic?totalAnswered?'האימון המומלץ עבורך':'אימון קצר. תוצאה אישית. צעד הבא.':'התוכן מתעדכן'}</Text>
          <Text style={styles.heroCopy}>{canResume&&activeTraining
            ? `${savedTopic?.name??'אימון שמור'} · ${activeTraining.answers.length} מתוך ${activeTraining.questions.length} שאלות הושלמו${activeTraining.mode==='simulation'||activeTraining.mode==='speed'?'\nהזמן ממשיך במבחן מתוזמן':''}`
            : mainTopic?firstPractice?`${mainTopic.name} · עד 5 שאלות פתיחה\nבוחרים תשובה, לומדים מההסבר ומגלים מה כדאי לתרגל מחר.`:`${mainTopic.name} · ${recommendedCount} שאלות\n${recommendedMode==='adaptive'?'תרגול שמתאים את עצמו לרמה שלך':'תרגול ממוקד, שאלה אחת בכל פעם'}`:'נושאי התרגול יופיעו כאן כשיהיו זמינים.'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={canResume?'המשך אימון שמור':mainTopic?`התחלת אימון · ${mainTopic.name}`:'אין כרגע נושאים זמינים לתרגול'} disabled={!canResume&&!mainTopic} accessibilityState={{disabled:!canResume&&!mainTopic}}
            onPress={canResume?resumeTraining:()=>mainTopic&&go(mainTopic.id,{mode:firstPractice?'practice':recommendedMode,questionLimit:String(firstPractice?5:recommendedCount),starter:firstPractice})} style={({pressed})=>[styles.primaryButton,pressed&&styles.pressed,!canResume&&!mainTopic&&{opacity:0.45}]}>
            <Text style={styles.primaryLabel}>{canResume?'המשך אימון':firstPractice?'מתחילים ב־5 שאלות':'מתחילים את האימון'}</Text><Ionicons name="arrow-back" size={21} color="#151329"/>
          </Pressable>
        </LinearGradient>
      </Animated.View>
      {userId&&mainTopic&&<DailyTrainingCard owner={userId} today={today} topicName={mainTopic.name} answered={dailyPracticeCount(recentSessions,userId,today,serverDateKey)} streak={streak} max={isPremium?15:recommendedCount} loading={sessionsLoading} partial={sessionsError} onStart={count=>go(mainTopic.id,{mode:firstPractice?'practice':recommendedMode,questionLimit:String(firstPractice?5:count),starter:firstPractice})}/>}
      <View style={styles.section}><View style={styles.progressCard}>
        <View style={styles.metrics}>{[{value:String(totalSessions),label:'אימונים הושלמו'},{value:totalAnswered?`${accuracy}%`:'—',label:'דיוק כולל'},{value:String(streak),label:'ימים ברצף'}].map(metric=><View key={metric.label} style={styles.metric}><Text style={styles.metricValue}>{metric.value}</Text><Text style={styles.metricLabel}>{metric.label}</Text></View>)}</View>
        <View style={styles.levelRow}><Text style={styles.levelLabel}>רמה {level} · {title}</Text><Text style={styles.levelValue}>{xp} XP</Text></View>
        <View accessibilityRole="progressbar" accessibilityLabel={`התקדמות לרמה ${level+1}`} accessibilityValue={{min:0,max:100,now:xpPercent}} style={styles.track}><View style={[styles.fill,{width:`${xpPercent}%`}]}/></View>
      </View></View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>מגלים עוד דרכים להתאמן</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="אימון IQ · חשיבה, דפוסים ופתרון בעיות" onPress={()=>router.push('/iq')} style={({pressed})=>[styles.iqCard,pressed&&styles.pressed]}>
          <View style={styles.iqIcon}><Ionicons name="extension-puzzle-outline" size={26} color="#C8C2FF"/></View><View style={styles.copy}><Text style={styles.cardTitle}>אימון IQ</Text><Text style={styles.cardCopy}>חשיבה, דפוסים ופתרון בעיות</Text></View><Ionicons name="arrow-back" size={20} color="#C8C2FF"/>
        </Pressable>
        <View style={styles.discoveryRow}>
          <Pressable accessibilityRole="button" onPress={()=>router.push('/cognitive-lab')} style={({pressed})=>[styles.discoveryCard,pressed&&styles.pressed]}><Ionicons name="flash-outline" size={23} color="#89DBCD"/><Text style={styles.discoveryTitle}>מעבדה קוגניטיבית</Text><Text style={styles.cardCopy}>זיכרון, ריכוז ומהירות</Text><Ionicons name="arrow-back" size={18} color="#89DBCD"/></Pressable>
          <Pressable accessibilityRole="button" onPress={()=>router.push('/reasoning-tests')} style={({pressed})=>[styles.discoveryCard,pressed&&styles.pressed]}><Ionicons name="shapes-outline" size={23} color="#B2BDFB"/><Text style={styles.discoveryTitle}>מבחני חשיבה</Text><Text style={styles.cardCopy}>כללים, צורות והיגיון</Text><Ionicons name="arrow-back" size={18} color="#B2BDFB"/></Pressable>
        </View>
      </View>
      <View style={styles.section}>
        <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>תרגול לפי נושא</Text><Pressable accessibilityRole="button" onPress={()=>router.push('/(tabs)/practice')} style={styles.textButton}><Text style={styles.linkText}>לכל התרגולים</Text><Ionicons name="chevron-back" size={15} color="#C0B9FF"/></Pressable></View>
        <View style={styles.list}>{targetTopics.length===0?<Text style={styles.emptyCopy}>אין כרגע נושאים זמינים. אפשר לחזור בעוד מעט.</Text>:targetTopics.map((topic,index)=>{
          const meta=TOPIC_META[topic.id]??TOPIC_META.topic_quantitative;
          const history=topicPerformance[topic.id]?.history??[];
          const evidence=estimateAbility(history);
          const pct=Math.max(0,Math.min(100,Math.round(getTopicAccuracy(topic.id)*100)||0));
          const locked=!canAccessTopic(topic,isPremium,premiumConfig);
          return <Pressable key={topic.id} accessibilityRole="button" accessibilityLabel={`תרגול ${topic.name}${locked?' · פרימיום':''}`} onPress={()=>go(topic.id)} style={({pressed})=>[styles.listRow,index>0&&styles.topBorder,pressed&&styles.pressed]}>
            <View style={[styles.topicIcon,{backgroundColor:`${meta.glow}18`}]}><Text style={styles.symbol}>{meta.icon}</Text></View>
            <View style={styles.copy}><Text style={styles.topicTitle}>{topic.name}</Text><Text style={styles.cardCopy}>{locked?'זמין בפרימיום':history.length?`${pct}% דיוק · ${history.length} תשובות`:'מקום טוב להתחיל'}</Text>{evidence.attempts>=5&&!locked&&<Text style={styles.smallCopy}>מדד אימון פנימי: {evidence.value}/10 · {evidence.evidence==='higher'?'יותר נתונים':'הערכה ראשונית'}</Text>}</View><Ionicons name={locked?'lock-closed-outline':'chevron-back'} size={18} color="#8F99B3"/>
          </Pressable>;
        })}</View>
      </View>
      {totalAnswered>0&&reviewTopic&&canAccessMode('review',isPremium,premiumConfig,practiceSettings.premiumOnlyModes)&&<View style={styles.section}><Pressable accessibilityRole="button" onPress={()=>go(reviewTopic.id,{mode:'review',questionLimit:String(recommendedCount)})} style={({pressed})=>[styles.supportCard,pressed&&styles.pressed]}><Ionicons name="refresh-outline" size={23} color="#89DBCD"/><View style={styles.copy}><Text style={styles.cardTitle}>חוזרים, מבינים, משתפרים</Text><Text style={styles.cardCopy}>{mistakes?`${mistakes} שאלות לחזרה · `:''}{reviewTopic.name} · מאמן טעויות</Text></View><Ionicons name="chevron-back" size={18} color="#89DBCD"/></Pressable></View>}
      <View style={styles.section}><Pressable accessibilityRole="button" accessibilityState={{expanded:showPlan}} onPress={()=>setShowPlan(value=>!value)} style={styles.planToggle}><View style={styles.copy}><Text style={styles.cardTitle}>בונים הרגל, יום אחרי יום</Text><Text style={styles.cardCopy}>אבחון ראשוני ומסלול אימונים ל־30 יום</Text></View><Ionicons name={showPlan?'chevron-up':'chevron-down'} size={19} color="#C0B9FF"/></Pressable></View>
      {showPlan&&<PersonalTrainingCard userId={userId} today={today} topics={availableTopics.map(t=>({id:t.id,name:t.name,attempts:estimateAbility(topicPerformance[t.id]?.history??[]).attempts}))}
        recommendedTopicId={mainTopic?.id} sessions={recentSessions.filter(r=>r.mode!=='local')} loading={sessionsLoading} historyError={sessionsError} recommendedCount={recommendedCount} recommendedMode={recommendedMode}
        allowReview={canAccessMode('review',isPremium,premiumConfig,practiceSettings.premiumOnlyModes)} allowSpeed={appConfig.featureFlags.speedMode!==false&&canAccessMode('speed',isPremium,premiumConfig,practiceSettings.premiumOnlyModes)}
        onTrain={(id,mode,count)=>go(id,{mode,questionLimit:String(count)})}/>}
      <View style={styles.section}><View style={styles.sectionHeading}><Text style={styles.sectionTitle}>האימונים האחרונים</Text>{ownedSessions.length>3&&<Pressable accessibilityRole="button" accessibilityState={{expanded:showAllSessions}} onPress={()=>setShowAllSessions(value=>!value)} style={styles.textButton}><Text style={styles.linkText}>{showAllSessions?'הצג פחות':'הצג עוד'}</Text></Pressable>}</View>
        <View style={styles.list}>{sessionsLoading?<Text style={styles.emptyCopy}>טוען את האימונים האחרונים…</Text>:sessionsError&&ownedSessions.length===0?<Text accessibilityRole="alert" style={styles.emptyCopy}>לא ניתן לטעון את ההיסטוריה כרגע. נסו שוב בהמשך.</Text>:ownedSessions.length===0?<View style={styles.emptyHistory}><Ionicons name="trail-sign-outline" size={25} color="#8993AF"/><Text style={styles.topicTitle}>הדרך שלך מתחילה כאן</Text><Text style={styles.cardCopy}>אחרי האימון הראשון, התוצאות יחכו לך כאן.</Text></View>:ownedSessions.slice(0,showAllSessions?8:3).map((item,index)=>{
          const topic=topics.find(t=>t.id===item.topicId);
          const date=item.completedAt?new Date(item.completedAt):null;
          const dateLabel=date&&!Number.isNaN(date.getTime())?date.toLocaleString('he-IL',{dateStyle:'short',timeStyle:'short'}):'הושלם לאחרונה';
          const minutes=Math.floor(item.timeSpentSeconds/60),seconds=Math.floor(item.timeSpentSeconds%60);
          return <View key={item.id} style={[styles.listRow,index>0&&styles.topBorder]}><View style={styles.copy}><Text style={styles.topicTitle}>{topic?.name??item.templateName??'תרגול פסיכוטכני'}</Text><Text style={styles.cardCopy}>{item.correctAnswers}/{item.totalQuestions} נכונות · {minutes}:{String(seconds).padStart(2,'0')} דקות</Text><Text style={styles.smallCopy}>{dateLabel}</Text></View><View style={styles.scoreBadge}><Text style={styles.scoreText}>{Math.round(item.score)}%</Text></View></View>;
        })}</View>
      </View>
      {showDailyChallenge&&<View style={styles.section}><Pressable accessibilityRole="button" accessibilityLabel={dailyChallengeLocked?'אתגר יומי · זמין למנויי פרימיום':todayChallenge?`אתגר יומי · ${todayChallenge.title} · שאלה אחת`:'אתגר יומי · 10 שאלות'} onPress={startChallenge} style={({pressed})=>[styles.supportCard,styles.challengeCard,pressed&&styles.pressed]}><Ionicons name="sunny-outline" size={24} color="#E3C38D"/><View style={styles.copy}><Text style={styles.cardTitle}>אתגר יומי</Text><Text style={styles.cardCopy}>{dailyChallengeLocked?'זמין למנויי פרימיום':todayChallenge?`${todayChallenge.title} · ${todayChallenge.bonusXp} XP בונוס`:'10 שאלות · אתגר קטן להיום'}</Text></View><Ionicons name={dailyChallengeLocked?'lock-closed-outline':'chevron-back'} size={18} color="#E3C38D"/></Pressable></View>}
      {!isPremium&&<View style={styles.section}><PremiumUpgradeCard title="יותר תרגול, בלי לעצור" body="תרגול ללא הגבלה וללא מודעות, סימולציות מלאות, כל רמות הקושי וניתוח התקדמות מפורט."/></View>}
      <AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="tabs"/>
      {recentBadges.length>0&&<View style={styles.section}><Text style={styles.sectionTitle}>הישגים קטנים, התקדמות גדולה</Text><View style={styles.badgesRow}>{recentBadges.map(badge=>{const info=BADGE_INFO[badge.badgeType]??{icon:'🏅',label:badge.badgeType};return <View key={badge.id} style={styles.badge}><Text style={styles.symbol}>{info.icon}</Text><Text style={styles.badgeLabel}>{info.label}</Text></View>;})}</View></View>}
    </ScrollView>
  </SafeAreaView></View>;
}

const hebrew = {textAlign:'right',writingDirection:'rtl'} as const;
const physicalRow = {direction:'ltr',flexDirection:'row-reverse'} as const;
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:'#0B0F1A',direction:'ltr'},safe:{flex:1},content:{width:'100%',maxWidth:760,alignSelf:'center',paddingTop:10},
 section:{marginHorizontal:18,marginBottom:22,minWidth:0},
 header:{...physicalRow,alignItems:'flex-start',gap:14,marginHorizontal:20,paddingTop:8,marginBottom:26},
 copy:{flex:1,minWidth:0,gap:5},eyebrow:{...hebrew,fontFamily:FontFamily.medium,fontSize:14,color:'#A9B1C6'},
 pageTitle:{...hebrew,fontFamily:FontFamily.bold,fontSize:27,lineHeight:37,color:Colors.text},
 subtitle:{...hebrew,fontFamily:FontFamily.regular,fontSize:13,lineHeight:21,color:'#A9B1C6'},
 avatar:{ direction: 'ltr', width:46,height:46,borderRadius:18,backgroundColor:'#1C2034',borderWidth:1,borderColor:'#34334D',alignItems:'center',justifyContent:'center',marginTop:3},
 hero:{borderRadius:24,padding:22,borderWidth:1,borderColor:'#484060',gap:14,overflow:'hidden'},
 row:{...physicalRow,alignItems:'center',justifyContent:'space-between',gap:10},
 heroTag:{...physicalRow,alignItems:'center',gap:7,flexShrink:1},dot:{width:6,height:6,borderRadius:3,backgroundColor:'#A9E5CF'},
 tagText:{...hebrew,fontFamily:FontFamily.medium,fontSize:12,color:'#D2CDEE'},
 heroTitle:{...hebrew,fontFamily:FontFamily.bold,fontSize:25,lineHeight:34,color:'#FCFAFF'},
 heroCopy:{...hebrew,fontFamily:FontFamily.regular,fontSize:14,lineHeight:24,color:'#CAC5DD'},
 primaryButton:{...physicalRow,justifyContent:'space-between',alignItems:'center',gap:10,paddingHorizontal:18,paddingVertical:13,minHeight:52,borderRadius:14,backgroundColor:'#D8D1FF',marginTop:3},
 primaryLabel:{...hebrew,flexShrink:1,fontFamily:FontFamily.bold,fontSize:16,color:'#151329'},pressed:{opacity:0.76},
 progressCard:{borderRadius:20,padding:16,backgroundColor:'#141A28',borderWidth:1,borderColor:'#242D40'},
 metrics:{...physicalRow,paddingBottom:17,gap:10},metric:{flex:1,minWidth:0,gap:4},
 metricValue:{fontFamily:FontFamily.bold,fontSize:24,color:'#EEEFFC',textAlign:'center',writingDirection:'ltr'},
 metricLabel:{ alignSelf: 'stretch', fontFamily:FontFamily.regular,fontSize:11,lineHeight:17,color:'#A9B1C6',textAlign:'right',writingDirection:'rtl'},
 levelRow:{...physicalRow,flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6,borderTopWidth:1,borderTopColor:'#283044',paddingTop:13,paddingBottom:9},
 levelLabel:{...hebrew,fontFamily:FontFamily.medium,fontSize:12,color:'#B9B1EA'},levelValue:{fontFamily:FontFamily.medium,fontSize:12,color:'#A9B1C6',writingDirection:'ltr'},
 track:{ direction: 'ltr', height:5,borderRadius:3,backgroundColor:'#2D3449',overflow:'hidden',alignItems:'flex-end'},fill:{height:5,borderRadius:3,backgroundColor:'#A99CFA'},
 sectionTitle:{...hebrew,fontFamily:FontFamily.bold,fontSize:18,lineHeight:27,color:'#EAEDF8',flexShrink:1,marginBottom:10},
 sectionHeading:{...physicalRow,justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',columnGap:10},
 textButton:{...physicalRow,gap:3,alignItems:'center',minHeight:44,paddingHorizontal:2,marginBottom:3},linkText:{...hebrew,fontFamily:FontFamily.medium,fontSize:12,color:'#C0B9FF'},
 iqCard:{...physicalRow,alignItems:'center',gap:13,borderRadius:19,padding:17,backgroundColor:'#211D35',borderWidth:1,borderColor:'#423858',marginBottom:10},
 iqIcon:{ direction: 'ltr', width:44,height:48,borderRadius:13,backgroundColor:'#352C50',alignItems:'center',justifyContent:'center'},
 cardTitle:{...hebrew,fontFamily:FontFamily.bold,fontSize:16,lineHeight:24,color:'#ECEFFA'},cardCopy:{...hebrew,fontFamily:FontFamily.regular,fontSize:12,lineHeight:20,color:'#A9B1C6'},
 discoveryRow:{...physicalRow,flexWrap:'wrap',gap:10},discoveryCard:{ direction: 'ltr', flexGrow:1,flexBasis:120,minWidth:0,backgroundColor:'#141A28',borderWidth:1,borderColor:'#283044',borderRadius:18,padding:15,gap:7,alignItems:'flex-end'},
 discoveryTitle:{...hebrew,fontFamily:FontFamily.bold,fontSize:15,lineHeight:23,color:'#EAEDF8',alignSelf:'stretch'},
 list:{borderRadius:19,backgroundColor:'#141A28',borderWidth:1,borderColor:'#283044',overflow:'hidden'},
 listRow:{...physicalRow,alignItems:'center',gap:12,padding:15,minHeight:83},topicIcon:{ direction: 'ltr', width:39,height:43,borderRadius:13,alignItems:'center',justifyContent:'center'},
 symbol:{fontSize:22,textAlign:'center',writingDirection:'ltr'},topicTitle:{...hebrew,fontFamily:FontFamily.semiBold,fontSize:15,lineHeight:23,color:'#EAEDF8'},
 smallCopy:{...hebrew,fontFamily:FontFamily.regular,fontSize:11,lineHeight:18,color:'#939DB7'},topBorder:{borderTopWidth:1,borderTopColor:'#283044'},
 supportCard:{...physicalRow,alignItems:'center',gap:12,borderRadius:18,padding:16,backgroundColor:'#152325',borderWidth:1,borderColor:'#2A4241'},challengeCard:{backgroundColor:'#252219',borderColor:'#433D2F'},
 planToggle:{...physicalRow,alignItems:'center',gap:12,paddingVertical:12,minHeight:64,borderBottomWidth:1,borderBottomColor:'#283044'},
 scoreBadge:{minWidth:53,paddingVertical:9,paddingHorizontal:9,borderRadius:12,backgroundColor:'#263332'},scoreText:{fontFamily:FontFamily.bold,fontSize:17,color:'#A0DACA',textAlign:'center',writingDirection:'ltr'},
 emptyHistory:{ direction: 'ltr', padding:20,alignItems:'flex-end',gap:8},emptyCopy:{...hebrew,fontFamily:FontFamily.regular,fontSize:13,lineHeight:22,color:'#A9B1C6',padding:16},
 badgesRow:{...physicalRow,flexWrap:'wrap',gap:8},badge:{...physicalRow,alignItems:'center',gap:7,paddingVertical:9,paddingHorizontal:13,borderRadius:13,backgroundColor:'#191D2D',borderWidth:1,borderColor:'#2E3347'},
 badgeLabel:{...hebrew,fontFamily:FontFamily.medium,fontSize:12,color:'#C2C7DA'},
});
