import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Animated, Share, Platform } from 'react-native';
import { Text } from "../components/HebrewText";
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from '../utils/haptics';
import { Colors } from '../constants/colors';
import { FontFamily, FontSize, Radius, Shadow } from '../constants/theme';
import { VisualImage } from '../components/VisualImage';
import { AdBanner } from '../components/AdBanner';
import { SponsoredOfferCard } from '../components/SponsoredOfferCard';
import { calcAllScores, getPerformanceLevel, formatTime } from '../utils/scoring';
import { calcSmartExamScore } from '../utils/smartExam';
import { StatCard } from '../components/StatCard';
import { usePracticeStore, readCompletedPracticeSession, type ActiveSession } from '../store/practiceStore';
import { useAdminStore } from '../store/adminStore';
import { useUserStore } from '../store/userStore';
import { Question } from '../data/types';
import { detectDir, textAlign as ta, formatQuestionText, isolateInlineText } from '../utils/textDirection';
import { canShowAdsForUser, showInterstitialAfterSession } from '../lib/ads';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { PremiumUpgradeCard } from '../components/PremiumUpgradeCard';
import { summarizeBehavior } from '../utils/trainingEngine';
import { personalResult } from '../utils/guidedPractice';
import { trackGrowth } from '../lib/growth';
import { ownerOfSource } from '../utils/trainingSafety';
import { canAccessQuestion } from '../lib/accessControl';


function getTrustedBreakdown(answers: any[]) {
  return calcAllScores(answers);
}

export default function Results() {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const params = useLocalSearchParams<{
    topicId: string;
    targetId: string;
    score: string;
    correct: string;
    total: string;
    timeSpent: string;
    percentile: string;
    difficultyScore: string;
    speedScore: string;
    stability: string;
    sessionId?: string;
    mode?: string;
    templateId?: string;
    passingScore?: string;
    passed?: string;
  }>();

  const safeInt = (value: string | undefined, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER) => {
    const parsed = Number.parseInt(value ?? '', 10);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
  };

  const allTopics=useAdminStore(s=>s.topics);
  const isAdmin = useAdminStore(s => s.isAdmin);
  const examSettings = useAdminStore(s => s.examSettings);
  const allTemplates=useAdminStore(s=>s.templates);
  const socialSharingEnabled = useAdminStore(s => s.appConfig.featureFlags.socialSharing);
  const isPremium = useUserStore(s => s.isPremium);
  const completedSessions = useUserStore(s => s.totalSessions);
  const userId = useUserStore(s=>s.userId);
  const completedSession = usePracticeStore(s => s.completedSession);
  const [restored,setRestored]=useState<ActiveSession|null>(null);
  const [restoring,setRestoring]=useState(false);
  const isLoaded=useUserStore(s=>s.isLoaded);
  const resultId=typeof params.sessionId==='string'?params.sessionId:'';
  const owned=(s:ActiveSession|null)=>!!s&&s.id===resultId&&ownerOfSource(s.sourceKey)===userId&&s.questions.every(q=>canAccessQuestion(q,isPremium||isAdmin))&&(s.mode!=='simulation'||isPremium||isAdmin);
  const reviewSession=isLoaded?(owned(completedSession)?completedSession:owned(restored)?restored:null):null;
  useEffect(()=>{
    let active=true;
    setRestored(null);
    if(!isLoaded||!userId||!resultId||owned(completedSession)){setRestoring(!isLoaded);return;}
    setRestoring(true);
    void readCompletedPracticeSession(userId,resultId).then(s=>{if(active)setRestored(s);}).finally(()=>{if(active)setRestoring(false);});
    return()=>{active=false;};
  },[userId,resultId,completedSession,isPremium,isAdmin,isLoaded]);
  const trustedTopicId=reviewSession?.topicId??'';
  const trustedTargetId=reviewSession?.targetId??'';
  const trustedTemplateId=reviewSession?.sourceKey?.split('|')[3]??'';
  const topic=allTopics.find(t=>t.id===trustedTopicId);
  const template=allTemplates.find(t=>t.id===trustedTemplateId);
  const behavior = summarizeBehavior(reviewSession?.answers ?? []);
  const total = reviewSession?.answers.length ?? 0;
  const correct = reviewSession?.answers.filter(answer => answer.isCorrect).length ?? 0;
  const timeSpent = reviewSession?.answers.reduce((sum, answer) => sum + answer.timeSpent, 0) ?? 0;
  const guided=reviewSession?.guidedStarter===true;
  const advice=personalResult(reviewSession?.answers??[],topic?.name??'הנושא הזה');
  const scrollRef=useRef<ScrollView>(null);
  const reviewY=useRef(0);
  const statsY=useRef(0);
  const resultTracked=useRef('');
  useEffect(()=>{if(guided&&reviewSession&&resultTracked.current!==reviewSession.id){resultTracked.current=reviewSession.id;trackGrowth('starter_result');}},[guided,reviewSession?.id]);
  const isSimulationReview = reviewSession?.mode === 'simulation';
  const passingScore = isSimulationReview
    ? safeInt(String(reviewSession?.simulation?.passingScore ?? template?.passingScore ?? examSettings.defaultPassingScore), 60, 0, 100)
    : null;
  // Simulations use the same weighted exam score that finishSession saved and used for the pass badge.
  const simulationScores = reviewSession && isSimulationReview
    ? calcSmartExamScore(
        reviewSession.answers.map(answer => ({
          isCorrect: answer.isCorrect,
          timeSpent: answer.timeSpent,
          difficulty: answer.questionDifficulty,
          isSkipped: answer.isSkipped,
        })),
        passingScore ?? 0,
      )
    : null;
  const trustedBreakdown = reviewSession && !simulationScores ? getTrustedBreakdown(reviewSession.answers) : null;
  const breakdown = simulationScores ?? trustedBreakdown;
  const score = simulationScores
    ? simulationScores.score
    : total > 0 ? Math.round((correct / total) * 100) : 0;
  const percentile = breakdown?.percentileRank ?? 0;
  const difficultyScore = breakdown?.difficultyWeightedScore ?? 0;
  const speedScore = breakdown?.speedAdjustedScore ?? 0;
  const stability = breakdown?.stabilityScore ?? 0;
  const passed = simulationScores ? simulationScores.passed : null;
  const { label, color } = getPerformanceLevel(score);

  const [displayScore, setDisplayScore] = useState(score);
  const scoreAnim = useRef(new Animated.Value(1)).current;
  const cardAnim = useRef(new Animated.Value(1)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    setDisplayScore(score);
    scaleAnim.setValue(1);
    scoreAnim.setValue(1);
    cardAnim.setValue(1);
    if (reviewSession) {
      Haptics.notificationAsync(
        score >= 80 ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning
      );
    }
  }, [score, reviewSession, scaleAnim, scoreAnim, cardAnim]);


  useEffect(() => {
    if (!reviewSession || guided || !canShowAdsForUser(isPremium, isAdmin)) return;
    const timer = setTimeout(() => {
      showInterstitialAfterSession().catch(() => null);
    }, 1300);
    return () => clearTimeout(timer);
  }, [isPremium, isAdmin, reviewSession?.id,guided]);

  const avgTime = total > 0 ? Math.round(timeSpent / total) : 0;

  const gradientColors: [string, string] = score >= 80
    ? Colors.gradients.success
    : score >= 60
    ? Colors.gradients.primary
    : Colors.gradients.danger;

  const handleShare = async () => {
    try {
      await Share.share({ message: `השגתי ${score}% במבחן ${topic?.name ?? ''} ב-PsychoTechniPlus! 🎯` });
    } catch (_e) {
      // ignore
    }
  };

  if (!reviewSession) {
    return (
      <LinearGradient colors={['#060912', '#0D1425', '#1A0F2E']} style={{ flex: 1 }}>
        <SafeAreaView style={[styles.safe, { justifyContent: 'center', padding: 24 }]} edges={['top', 'bottom']}>
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>{restoring?'טוען את הדוח השמור...':'אין תוצאה שמורה להצגה'}</Text>
            <Text style={{ alignSelf: 'stretch',  color: Colors.textSecondary, textAlign: 'right', fontFamily: FontFamily.regular, fontSize: FontSize.base, lineHeight: 24, marginTop: 10 }}>
              {restoring?'הדוח נטען מהאחסון המקומי.':'אפשר למצוא את נתוני האימונים הקודמים במסך ההתקדמות. נתונים שמוזנים בכתובת אינם משמשים לחישוב התוצאה.'}
            </Text>
            <Pressable onPress={() => router.replace('/(tabs)/progress')} style={{ marginTop: 20, alignSelf: 'center', backgroundColor: Colors.primary, borderRadius: Radius.lg, paddingHorizontal: 22, paddingVertical: 12 }}>
              <Text style={{ color: '#fff', fontFamily: FontFamily.bold }}>להיסטוריית האימונים</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#060912', '#0D1425', '#1A0F2E']} style={{ flex: 1 }}>
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}
        showsVerticalScrollIndicator={false}
        bounces={true}
      >
        {/* ── Score Hero ── */}
        <LinearGradient
          colors={['#1E1B4B', '#312E81', '#4C1D95']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <Text style={styles.heroLabel}>
            {isSimulationReview
              ? `🏁 ${template?.name ?? 'תוצאות סימולציה'}`
              : topic ? `${topic.icon} ${topic.name}` : '📊 תוצאות'}
          </Text>

          <Animated.View style={[styles.scoreBadge, { transform: [{ scale: scaleAnim }], opacity: scoreAnim }]}>
            <LinearGradient colors={gradientColors} style={styles.scoreBadgeGrad}>
              <Text style={styles.scoreNumber}>{displayScore}</Text>
              <Text style={styles.scorePercent}>%</Text>
            </LinearGradient>
          </Animated.View>

          <View style={[styles.performanceBadge, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
            <Text style={styles.performanceText}>{guided?'כל שאלה היא הזדמנות ללמוד':label}</Text>
          </View>

          {isSimulationReview && passingScore !== null && (
            <View style={[
              styles.passBadge,
              { backgroundColor: passed ? 'rgba(52,211,153,0.18)' : 'rgba(248,113,113,0.18)' },
            ]}>
              <Text style={[styles.passBadgeText, { color: passed ? Colors.success : Colors.danger }]}>
                {passed ? 'עבר את הסימולציה' : 'לא עבר את הסימולציה'} · סף {passingScore}%
              </Text>
            </View>
          )}

          <Text style={styles.heroSummary}>
            {correct} מתוך {total} שאלות נכונות
          </Text>

          {socialSharingEnabled && (
            <Pressable
              onPress={handleShare}
              style={({ pressed }) => [styles.shareBtn, { opacity: pressed ? 0.75 : 1 }]}
            >
              <Text style={styles.shareBtnText}>שתף תוצאות 🔗</Text>
            </Pressable>
          )}
        </LinearGradient>

        {!isSimulationReview&&<View style={styles.personalCard}>
          <Text accessibilityRole="header" style={styles.personalTitle}>{guided?'התוצאה האישית הראשונה שלך':advice.title}</Text>
          <Text style={styles.personalCopy}>{topic?.name ?? 'האימון הזה'} · {total === 1 ? (correct ? 'תשובה נכונה אחת' : 'לא נרשמה תשובה נכונה') : `${correct} מתוך ${total} תשובות נכונות`}. {guided?'התוצאה מתייחסת לתרגול הזה בלבד.':''}</Text>
          <Text style={styles.personalCopy}>{advice.focus}</Text>
          <Pressable accessibilityRole="button" style={styles.personalButton} onPress={()=>scrollRef.current?.scrollTo({y:statsY.current+reviewY.current,animated:!reducedMotion})}><Text style={styles.personalButtonText}>{advice.mistakes||advice.skipped?'בואו נבין את התשובות':'לקריאת דרכי הפתרון'}</Text></Pressable>
          <Text style={styles.personalCopy}>במסך הבית תוכלו לבחור יעד יומי ולעקוב אחרי רצף התרגול שלכם.</Text>
          <Pressable accessibilityRole="button" style={styles.personalSecondary} onPress={()=>router.replace('/(tabs)')}><Text style={styles.personalLink}>לתוכנית האימון שלי ←</Text></Pressable>
        </View>}
        {/* ── Main stats ── */}
        <Animated.View onLayout={event=>{statsY.current=event.nativeEvent.layout.y;}} style={{ opacity: cardAnim, transform: [{ translateY: cardAnim.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }] }}>
          <View style={styles.statsGrid}>
            <StatCard icon="✅" label="נכון" value={`${correct}/${total}`} color={Colors.success} />
            <StatCard icon="⏱️" label="זמן ממוצע" value={formatTime(avgTime)} color={Colors.primary} />
            {!guided&&(!isSimulationReview || examSettings.showPercentileRankInResults) && (
              <StatCard icon="📊" label="מדד פנימי" value={`${percentile}%`} color={Colors.accent} />
            )}
          </View>

          {!guided&&(!isSimulationReview || examSettings.showDetailedScoreBreakdown) && (
            <>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionSub}>BREAKDOWN</Text>
                <Text style={styles.sectionTitle}>ניקוד מפורט</Text>
              </View>

              <View style={styles.advancedCard}>
                <ScoreRow icon="⚖️" label="ניקוד משוקלל קושי" value={difficultyScore} desc="מתחשב ברמת קושי כל שאלה" color={Colors.primary} />
                <ScoreRow icon="⚡" label="ניקוד מהירות" value={speedScore} desc="בונוס על תשובות מהירות לשאלות קשות" color={Colors.warning} />
                <ScoreRow icon="📈" label="עקביות" value={stability} desc="מדד תנודות, לא רמת יכולת. גם טעויות עקביות עשויות לקבל ערך גבוה." color={Colors.success} isLast />
              </View>
            </>
          )}

          {!guided&&(!isSimulationReview || examSettings.showPercentileRankInResults) && (
            <View style={styles.percentileCard}>
              <Text style={styles.percentileTitle}>📊 מדד ביצוע פנימי</Text>
              <Text style={styles.percentileDesc}>
                מדד פנימי המבוסס על נוסחת הציון והקושי. אינו אחוזון אוכלוסייה, אבחון או ציון IQ.
              </Text>
              <View style={styles.percentileBarTrack}>
                <View style={[styles.percentileBarFill, { width: `${percentile}%` as any, backgroundColor: color }]} />
                <View style={[styles.percentileMarker, { right: `${percentile}%` as any }]}>
                  <Text style={styles.percentileMarkerText}>אתה</Text>
                </View>
              </View>
            </View>
          )}

          {(!isSimulationReview || examSettings.showCorrectAnswersAfterExam) && reviewSession && (
            <>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionSub}>REVIEW</Text>
                <Text style={styles.sectionTitle}>פתרונות והסברים</Text>
              </View>
              <View style={styles.reviewList} onLayout={event=>{reviewY.current=event.nativeEvent.layout.y;}}>
                {reviewSession.questions.map((q, index) => (
                  <ReviewQuestionCard
                    key={q.id}
                    question={q}
                    index={index}
                    selectedAnswerId={reviewSession.answers.find(a => a.questionId === q.id)?.selectedAnswerId ?? ''}
                  />
                ))}
              </View>
            </>
          )}

          <View style={[styles.advancedCard,{gap:8,padding:14}]}>
            <Text style={styles.sectionTitle}>ניתוח התנהגות באימון</Text>
            {[
              ['דיוק מבין שאלות שנענו', behavior.accuracy===null?'—':behavior.accuracy+'%'],
              ['דילוגים',String(behavior.skipped)],
              ['זמן חציוני לפתרון',behavior.medianMs===null?'—':(behavior.medianMs/1000).toFixed(1)+' שנ׳'],
              ['שאלות שבהן שונתה תשובה',behavior.tracked?behavior.changed+' מתוך '+behavior.tracked:'—'],
              ['זמן ממוצע עד בחירה ראשונה',behavior.firstMeanMs===null?'—':(behavior.firstMeanMs/1000).toFixed(1)+' שנ׳'],
            ].map(([label,value])=><View key={label} style={{ direction: 'ltr', flexDirection:'row-reverse',justifyContent:'space-between',gap:10}}><Text style={{flex:1,color:Colors.textSecondary,fontFamily:FontFamily.medium,textAlign:'right'}}>{label}</Text><Text style={{color:Colors.text,fontFamily:FontFamily.bold}}>{value}</Text></View>)}
            <Text style={{fontFamily:FontFamily.regular,color:Colors.textSecondary,fontSize:12,textAlign:'right'}}>זמני פתרון עשויים לכלול זמן ברקע. הנתונים מתארים התנהגות באימון, ולא אבחון של קשב או יכולת.</Text>
          </View>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionSub}>NEXT STEPS</Text>
            <Text style={styles.sectionTitle}>מה הלאה?</Text>
          </View>

          <View style={styles.recsContainer}>
            {score < 70 && (
              <RecommendCard
                icon="🎯" title="חזרה על טעויות" desc="תרגל שאלות שטעית בהן וחזרות שהגיע זמנן" color={Colors.danger}
                onPress={() => router.replace({ pathname: '/practice-session', params: { topicId: trustedTopicId, targetId: trustedTargetId, mode: 'review', questionLimit: String(Math.min(30,Math.max(1,total))) } })}
              />
            )}
            <RecommendCard
              icon="🔄" title="תרגל שוב" desc="חזור על אותו נושא לחיזוק" color={Colors.primary}
              onPress={() => router.replace({ pathname: '/practice-session', params: { topicId: trustedTopicId, targetId: trustedTargetId, mode: 'practice', questionLimit: String(Math.min(30,Math.max(1,total))) } })}
            />
            <RecommendCard
              icon="⚡" title="אתגר מהירות" desc="נסה את אותו נושא במצב מהירות" color={Colors.warning}
              onPress={() => router.replace({ pathname: '/practice-session', params: { topicId: trustedTopicId, targetId: trustedTargetId, mode: 'speed', questionLimit: String(Math.min(30,Math.max(1,total))) } })}
            />
          </View>

          {!isPremium && (
            <PremiumUpgradeCard
              compact
              title="הפוך את התוצאה לתוכנית שיפור"
              body="פתח תרגול אדפטיבי, סימולציות מלאות וניתוח ביצועים מתקדם."
            />
          )}

          {!guided&&<AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="session" />}
          {!guided&&<SponsoredOfferCard
            isPremium={isPremium}
            isAdmin={isAdmin}
            completedSessions={completedSessions}
          />}
        </Animated.View>
      </ScrollView>

      <View style={[styles.bottomCtas, { paddingBottom: Math.max(insets.bottom + 4, 20), backgroundColor: 'rgba(10,14,28,0.95)' }]}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.replace('/(tabs)');
          }}
          style={({ pressed }) => [styles.homeBtn, { opacity: pressed ? 0.75 : 1 }]}
        >
          <Text style={styles.homeBtnText}>חזרה לבית</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            if(guided){router.replace('/(tabs)');return;}
            if (isSimulationReview && trustedTemplateId) {
              router.replace({
                pathname: '/practice-session',
                params: {
                  topicId: trustedTopicId,
                  targetId: trustedTargetId,
                  mode: 'simulation',
                  templateId: trustedTemplateId,
                },
              });
              return;
            }
            router.replace({ pathname: '/practice-session', params: { topicId: trustedTopicId, targetId: trustedTargetId, mode: 'practice', questionLimit: String(Math.min(30,Math.max(1,total))) } });
          }}
          style={({ pressed }) => [styles.againBtn, { opacity: pressed ? 0.75 : 1 }]}
        >
          <LinearGradient colors={Colors.gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.againBtnGrad}>
            <Text style={styles.againBtnText}>{guided?'לתוכנית שלי ←':isSimulationReview ? 'נסה סימולציה חדשה ←' : 'תרגול נוסף ←'}</Text>
          </LinearGradient>
        </Pressable>
      </View>
    </SafeAreaView>
    </LinearGradient>
  );
}

function ReviewQuestionCard({ question, index, selectedAnswerId }: { question: Question; index: number; selectedAnswerId: string }) {
  const selected = question.options.find(o => o.id === selectedAnswerId);
  const correct = question.options.find(o => o.id === question.correctAnswer);
  const isCorrect = selectedAnswerId === question.correctAnswer;
  return (
    <View style={reviewStyles.card}>
      <View style={reviewStyles.header}>
        <Text style={[reviewStyles.status, { color: isCorrect ? Colors.success : Colors.danger }]}>
          {isCorrect ? 'נכון' : selectedAnswerId ? 'לא נכון' : 'דולג'}
        </Text>
        <Text style={reviewStyles.title}>שאלה {index + 1}</Text>
      </View>
      <Text style={[reviewStyles.questionText, { textAlign: ta(question.questionText), writingDirection: detectDir(question.questionText) }]}>
        {formatQuestionText(question.questionText)}
      </Text>
      {question.mediaUrl && question.mediaType === 'image' ? (
        <VisualImage uri={question.mediaUrl} style={reviewStyles.image} resizeMode="contain" />
      ) : null}
      <View style={reviewStyles.answerBox}>
        <Text style={reviewStyles.answerLine}>התשובה שלך: {isolateInlineText(selected ? selected.text || selected.id.toUpperCase() : 'לא נבחרה תשובה')}</Text>
        <Text style={reviewStyles.answerLine}>התשובה הנכונה: {isolateInlineText(correct ? correct.text || correct.id.toUpperCase() : question.correctAnswer)}</Text>
      </View>
      <Text style={reviewStyles.explanationLabel}>הסבר:</Text>
      {question.explanationImageUrl ? (
        <VisualImage uri={question.explanationImageUrl} style={reviewStyles.image} resizeMode="contain" />
      ) : null}
      <Text style={[reviewStyles.explanation, { textAlign: ta(question.explanation), writingDirection: detectDir(question.explanation) }]}>
        {formatQuestionText(question.explanation)}
      </Text>
    </View>
  );
}

function ScoreRow({ icon, label, value, desc, color, isLast }: { icon: string; label: string; value: number; desc: string; color: string; isLast?: boolean }) {
  const barAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(barAnim, { toValue: value / 100, friction: 8, useNativeDriver: false }).start();
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const barWidth = barAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <View style={[scoreRowStyles.row, isLast && scoreRowStyles.rowLast]}>
      <View style={scoreRowStyles.left}>
        <Text style={[scoreRowStyles.value, { color }]}>{value}%</Text>
        <View style={scoreRowStyles.barTrack}>
          <Animated.View style={[scoreRowStyles.barFill, { width: barWidth, backgroundColor: color }]} />
        </View>
      </View>
      <View style={scoreRowStyles.right}>
        <Text style={scoreRowStyles.label}>{icon} {label}</Text>
        <Text style={scoreRowStyles.desc}>{desc}</Text>
      </View>
    </View>
  );
}

const scoreRowStyles = StyleSheet.create({
  row: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 16 },
  rowLast: { borderBottomWidth: 0 },
  right: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  left: { direction: 'ltr', width: 80, alignItems: 'flex-end' },
  value: { fontFamily: FontFamily.bold, fontSize: FontSize.xl, textAlign: 'right' },
  barTrack: { height: 5, width: 70, backgroundColor: Colors.surfaceTertiary, borderRadius: 3, marginTop: 6, overflow: 'hidden' },
  barFill: { height: 5, borderRadius: 3 },
  label: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right' },
  desc: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary, textAlign: 'right', marginTop: 2 },
});

function RecommendCard({ icon, title, desc, color, onPress }: { icon: string; title: string; desc: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [recStyles.card, { borderColor: color + '40', opacity: pressed ? 0.75 : 1 }]}>
      <LinearGradient colors={[color + '12', color + '06']} style={[StyleSheet.absoluteFill, { borderRadius: Radius.xl }]} />
      <Text style={[recStyles.arrow, { color }]}>←</Text>
      <View style={recStyles.left}>
        <View>
          <Text style={[recStyles.title, { color }]}>{title}</Text>
          <Text style={recStyles.desc}>{desc}</Text>
        </View>
        <Text style={recStyles.icon}>{icon}</Text>
      </View>
    </Pressable>
  );
}

const recStyles = StyleSheet.create({
  card: { direction: 'ltr', borderRadius: Radius.xl, borderWidth: 1.5, padding: 16, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden', ...Shadow.sm, marginBottom: 10 },
  left: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', gap: 14, flex: 1 },
  icon: { fontSize: 30 },
  title: { fontFamily: FontFamily.bold, fontSize: FontSize.base, textAlign: 'right' },
  desc: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right', marginTop: 2 },
  arrow: { fontFamily: FontFamily.bold, fontSize: FontSize.xl },
});

const styles = StyleSheet.create({
  personalCard:{direction:'ltr',marginHorizontal:20,marginBottom:20,padding:18,gap:12,borderRadius:20,borderWidth:1,borderColor:'#35544D',backgroundColor:'#122822'},
  personalTitle:{textAlign:'right',writingDirection:'rtl',fontFamily:FontFamily.bold,fontSize:22,lineHeight:30,color:'#E2FFF3'},
  personalCopy:{textAlign:'right',writingDirection:'rtl',fontFamily:FontFamily.regular,fontSize:14,lineHeight:24,color:'#CBDED8'},
  personalButton:{minHeight:48,justifyContent:'center',borderRadius:13,backgroundColor:'#A7E5CB',padding:12},
  personalButtonText:{textAlign:'right',writingDirection:'rtl',fontFamily:FontFamily.bold,color:'#10251D',fontSize:15},
  personalSecondary:{minHeight:44,justifyContent:'center'},personalLink:{textAlign:'right',writingDirection:'rtl',fontFamily:FontFamily.bold,color:'#A7E5CB',fontSize:15},
  safe: { flex: 1, backgroundColor: 'transparent' },
  scroll: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
  },

  hero: { direction: 'ltr', padding: 32, paddingTop: 44, paddingBottom: 36, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  heroLabel: { alignSelf: 'stretch', textAlign: 'right', fontFamily: FontFamily.medium, fontSize: FontSize.base, color: 'rgba(255,255,255,0.75)', marginBottom: 24 },

  scoreBadge: { marginBottom: 16, ...Shadow.primary },
  scoreBadgeGrad: { direction: 'ltr', width: 140, height: 140, borderRadius: 70, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', borderWidth: 4, borderColor: 'rgba(255,255,255,0.25)' },
  scoreNumber: { fontFamily: FontFamily.heading, fontSize: 52, color: '#fff', lineHeight: 60 },
  scorePercent: { fontFamily: FontFamily.heading, fontSize: 24, color: 'rgba(255,255,255,0.75)', lineHeight: 40, marginTop: 12 },

  performanceBadge: { alignSelf: 'flex-end', borderRadius: Radius.full, paddingHorizontal: 20, paddingVertical: 7, marginTop: 4, marginBottom: 12 },
  performanceText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  passBadge: { alignSelf: 'flex-end', borderRadius: Radius.full, paddingHorizontal: 16, paddingVertical: 7, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  passBadgeText: { alignSelf: 'stretch',  fontFamily: FontFamily.bold, fontSize: FontSize.sm, textAlign: 'right' },
  heroSummary: { alignSelf: 'stretch', textAlign: 'right', fontFamily: FontFamily.regular, fontSize: FontSize.base, color: 'rgba(255,255,255,0.8)', marginBottom: 20 },

  shareBtn: { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: Radius.full, paddingHorizontal: 20, paddingVertical: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  shareBtnText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: '#fff' },

  statsGrid: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', padding: 16, gap: 10 },

  sectionHeaderRow: { direction: 'ltr', paddingHorizontal: 20, marginBottom: 12, marginTop: 4, alignItems: 'flex-end' },
  sectionSub: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.primary, textAlign: 'right', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 3 },
  sectionTitle: { fontFamily: FontFamily.heading, fontSize: FontSize.xl, color: Colors.text, textAlign: 'right' },

  advancedCard: { backgroundColor: 'rgba(255,255,255,0.08)', marginHorizontal: 20, borderRadius: Radius.xl, paddingHorizontal: 16, ...Shadow.md, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)' },

  percentileCard: { backgroundColor: Colors.primaryLighter, marginHorizontal: 20, borderRadius: Radius.xl, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: Colors.primary + '30' },
  percentileTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.primary, textAlign: 'right', marginBottom: 6 },
  percentileDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right', lineHeight: 20, marginBottom: 14 },
  percentileBarTrack: { height: 10, backgroundColor: Colors.border, borderRadius: 5, overflow: 'visible', position: 'relative' },
  // Fill and marker are both anchored to the right edge (RTL: higher percentile grows leftwards),
  // so the "אתה" marker always sits at the end of the fill on web and native alike.
  percentileBarFill: { position: 'absolute', top: 0, right: 0, height: 10, borderRadius: 5 },
  percentileMarker: { direction: 'ltr', position: 'absolute', top: -20, width: 32, marginRight: -16, alignItems: 'center' },
  percentileMarkerText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.primary },

  reviewList: { paddingHorizontal: 20, gap: 12, marginBottom: 16 },

  recsContainer: { paddingHorizontal: 20, marginBottom: 8 },

  bottomCtas: {
    direction: 'ltr',
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
    flexDirection: 'row-reverse',
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 12,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  homeBtn: { flexShrink: 1, minWidth: 104, paddingVertical: 17, paddingHorizontal: 14, borderRadius: Radius.xl, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.15)', justifyContent: 'center' },
  homeBtnText: { fontFamily: FontFamily.medium, fontSize: FontSize.base, color: 'rgba(255,255,255,0.65)' },
  againBtn: { flex: 1, borderRadius: Radius.xl, overflow: 'hidden', ...Shadow.primary },
  againBtnGrad: { direction: 'ltr', paddingVertical: 17, alignItems: 'center' },
  againBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
});

const reviewStyles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    padding: 16,
    ...Shadow.sm,
  },
  header: { direction: 'ltr', flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  title: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.text, textAlign: 'right' },
  status: { fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  questionText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, color: Colors.text, lineHeight: 24, marginBottom: 10 },
  image: { width: '100%', height: 230, borderRadius: Radius.lg, backgroundColor: Colors.surfaceSecondary, marginBottom: 10 },
  answerBox: { backgroundColor: 'rgba(15,23,42,0.72)', borderRadius: Radius.lg, padding: 12, gap: 6, marginBottom: 10 },
  answerLine: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right', writingDirection: 'rtl' },
  explanationLabel: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primaryLight, textAlign: 'right', writingDirection: 'rtl', marginBottom: 4 },
  explanation: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.text, lineHeight: 22 },
});
