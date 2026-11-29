import React, { useRef, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable,
  Animated,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from '../../utils/haptics';
import { useUserStore } from '../../store/userStore';
import { useAdminStore } from '../../store/adminStore';
import { Colors } from '../../constants/colors';
import { FontFamily, FontSize, Radius } from '../../constants/theme';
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
  const reducedMotion = useReducedMotion();
  const {
    name, streak, level, xp, badges,
    totalSessions, totalCorrect, totalAnswered,
    selectedTargetId, getTopicLevel, getTopicAccuracy, topicPerformance, isPremium, userId,
  } = useUserStore();

  const { dailyChallenges, targets, topics, appConfig, premiumConfig, practiceSettings, isAdmin, freePracticeLimit } = useAdminStore();

  const selectedTarget =
    targets.find(t => t.id === 'target_psychometric' && t.isActive !== false && !t.comingSoon);
  const targetTopics = selectedTarget ? visiblePracticeTopics(topics.filter(t => t.targetId === selectedTarget.id)) : [];

  // Daily challenges are keyed by the server's (Israel) calendar day.
  const today = serverDateKey();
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
  const hydrateTraining = usePracticeStore(s=>s.hydrateSession);
  useFocusEffect(React.useCallback(()=>{if(userId)void hydrateTraining(userId);},[hydrateTraining,userId]));
  const savedParams=resumeParams(activeTraining?.sourceKey,userId);
  const savedTopic=topics.find(t=>t.id===activeTraining?.topicId);
  const canResume=!!activeTraining&&!!savedParams&&(!savedTopic||canAccessTopic(savedTopic,isPremium,premiumConfig))&&canAccessMode(activeTraining.mode,isPremium,premiumConfig,practiceSettings.premiumOnlyModes)&&(activeTraining.mode!=='simulation'||isPremium)&&[...activeTraining.questions,...(activeTraining.adaptiveCandidates??[])].every(q=>canAccessQuestion(q,isPremium));
  const resumeTraining=()=>{if(canResume&&savedParams&&activeTraining)router.navigate({pathname:'/practice-session',params:{...savedParams,resumeSessionId:activeTraining.id}});};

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
    loadUserSessionHistory(userId, 60)
      .then(rows => { if (!cancelled) setRecentSessions(rows); })
      .catch(() => { if (!cancelled) setSessionsError(true); })
      .finally(() => { if (!cancelled) setSessionsLoading(false); });
    return () => { cancelled = true; };
  }, [userId, totalSessions]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'בוקר טוב' : hour < 17 ? 'שלום' : 'ערב טוב';

  // Animations
  const fadeIn = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(24)).current;
  const streakScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reducedMotion) {
      fadeIn.setValue(1);
      slideUp.setValue(0);
      streakScale.setValue(1);
      return;
    }

    Animated.parallel([
      Animated.timing(fadeIn, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.spring(slideUp, { toValue: 0, friction: 9, tension: 80, useNativeDriver: true }),
    ]).start();

    if (streak > 0) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(streakScale, { toValue: 1.08, duration: 900, useNativeDriver: true }),
          Animated.timing(streakScale, { toValue: 1, duration: 900, useNativeDriver: true }),
        ]),
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [streak, reducedMotion]); // eslint-disable-line

  const go = (topicId: string, opts?: { questionLimit?: string; mode?: string }) => {
    if (!topicId || !selectedTarget) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.navigate({
      pathname: '/practice-session',
      params: { topicId, targetId: selectedTarget?.id ?? '', mode: opts?.mode ?? 'practice', ...(opts?.questionLimit ? { questionLimit: opts.questionLimit } : {}) },
    });
  };

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#080A12', '#0D1020', '#14102A']}
        style={StyleSheet.absoluteFill}
      />
      {/* Ambient glow orbs */}
      <View style={[styles.orb, styles.orbTop]} />
      <View style={[styles.orb, styles.orbBottom]} />

      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 170 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* ── Header ── */}
          <Animated.View style={[styles.header, { opacity: fadeIn, transform: [{ translateY: slideUp }] }]}>
            <Animated.View style={[styles.streakPill, { transform: [{ scale: streakScale }] }]}>
              <Text style={styles.streakPillText}>🔥 {streak}</Text>
            </Animated.View>
            <View style={styles.headerText}>
              <Text style={styles.greetingText}>{greeting}</Text>
              <Text style={styles.nameText}>{name || 'מתאמן'}</Text>
            </View>
          </Animated.View>

          {canResume && <Pressable accessibilityRole="button" onPress={resumeTraining} style={{marginHorizontal:16,marginBottom:12,borderRadius:14,padding:14,borderWidth:1,borderColor:'#818cf8',backgroundColor:'#182238'}}><Text style={{fontFamily:FontFamily.bold,fontSize:17,color:Colors.text,textAlign:'right'}}>המשך אימון שמור ←</Text><Text style={{fontFamily:FontFamily.medium,color:Colors.textSecondary,textAlign:'right'}}>{activeTraining.answers.length} מתוך {activeTraining.questions.length} שאלות{activeTraining.mode==='simulation'||activeTraining.mode==='speed'?' · הזמן ממשיך במבחן מתוזמן':''}</Text></Pressable>}
          {/* ── Practice CTA ── */}
          <Animated.View style={[styles.ctaWrap, { opacity: fadeIn, transform: [{ translateY: slideUp }] }]}>
            <Pressable
              onPress={() => mainTopic && go(mainTopic.id, { mode: recommendedMode, questionLimit: String(recommendedCount) })}
              disabled={!mainTopic}
              accessibilityRole="button"
              accessibilityLabel={mainTopic ? `האימון המומלץ · ${mainTopic.name}` : 'אין כרגע נושאים זמינים לתרגול'}
              accessibilityState={{ disabled: !mainTopic }}
              style={({ pressed }) => [
                styles.ctaBtn,
                !mainTopic && { opacity: 0.5 },
                { transform: [{ scale: pressed && mainTopic ? 0.97 : 1 }] },
              ]}
            >
              <LinearGradient
                colors={['#7C6FF7', '#5A52D5']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={styles.ctaGrad}
              >
                <View style={styles.ctaShimmer} />
                <View style={styles.ctaRight}>
                  <Text style={styles.ctaTitle}>{mainTopic ? (totalAnswered > 0 ? 'האימון המומלץ עבורך' : 'האימון הראשון שלך') : 'אין נושאים זמינים כרגע'}</Text>
                  <Text style={styles.ctaSub}>
                    {mainTopic ? `${mainTopic.name} · ${recommendedMode === 'adaptive' ? 'תרגול מותאם לרמה' : 'תרגול ממוקד'} · ${recommendedCount} שאלות` : 'נסה לרענן או לחזור מאוחר יותר'}
                  </Text>
                </View>
                <View style={styles.ctaArrow}>
                  <Text style={styles.ctaArrowText}>←</Text>
                </View>
              </LinearGradient>
            </Pressable>
          </Animated.View>

          {/* Owner-scoped review shortcut; uses the existing authorized review engine. */}
          {mainTopic && canAccessMode('review', isPremium, premiumConfig, practiceSettings.premiumOnlyModes) && (() => {
            const latest = exposureMap(recentSessions.filter(s => s.userId === userId)
              .slice().sort((a,b) => (Date.parse(a.completedAt) || 0) - (Date.parse(b.completedAt) || 0))
              .flatMap(s => s.answers.map(a => ({ questionId: a.questionId, isCorrect: a.isCorrect, isSkipped: a.isSkipped, date: s.completedAt }))));
            const mistakes = [...latest.values()].filter(a => !a.correct).length;
            const reviewTopic = [...availableTopics].sort((a,b) =>
              (topicPerformance[b.id]?.history ?? []).slice(-20).filter(x => !x.isCorrect).length -
              (topicPerformance[a.id]?.history ?? []).slice(-20).filter(x => !x.isCorrect).length)[0];
            if (!reviewTopic) return null;
            return <Pressable accessibilityRole="button" onPress={() => go(reviewTopic.id, { mode: 'review', questionLimit: String(recommendedCount) })}
              style={{ marginHorizontal: 16, marginBottom: 12, padding: 14, minHeight: 48, borderRadius: 14, backgroundColor: '#151C2D', borderWidth: 1, borderColor: '#5C5C99', gap: 6 }}>
              <Text style={{ color: Colors.text, fontFamily: FontFamily.bold, fontSize: 17, textAlign: 'right' }}>מאמן טעויות וחזרה חכמה ←</Text>
              <Text style={{ color: Colors.textSecondary, fontFamily: FontFamily.medium, textAlign: 'right' }}>{mistakes > 0 ? `${mistakes} שאלות שנענו לא נכון בסשנים האחרונים · ` : ''}{reviewTopic.name} · תרגול חוזר מותאם</Text>
            </Pressable>;
          })()}

          <PersonalTrainingCard
            userId={userId}
            today={today}
            topics={availableTopics.map(t => ({id:t.id,name:t.name,attempts:estimateAbility(topicPerformance[t.id]?.history ?? []).attempts}))}
            recommendedTopicId={mainTopic?.id}
            sessions={recentSessions}
            loading={sessionsLoading}
            historyError={sessionsError}
            recommendedCount={recommendedCount}
            recommendedMode={recommendedMode}
            allowReview={canAccessMode('review', isPremium, premiumConfig, practiceSettings.premiumOnlyModes)}
            allowSpeed={appConfig.featureFlags.speedMode !== false && canAccessMode('speed', isPremium, premiumConfig, practiceSettings.premiumOnlyModes)}
            onTrain={(id,mode,count)=>go(id,{mode,questionLimit:String(count)})}
          />

          {/* ── Hero Card ── */}
          <Animated.View style={[styles.heroWrap, { opacity: fadeIn, transform: [{ translateY: slideUp }] }]}>
            <LinearGradient
              colors={['#1E1A4A', '#150F38', '#0E0B2A']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={styles.heroCard}
            >
              {/* Glow overlay */}
              <View style={styles.heroGlowOverlay} />
              {/* Grid texture */}
              <View style={styles.heroGrid} />

              <View style={styles.heroTop}>
                <View style={styles.heroBadge}>
                  <Text style={styles.heroBadgeText}>{title}</Text>
                </View>
                <Text style={styles.heroElo}>{totalAnswered > 0 ? `${accuracy}%` : '—'}</Text>
              </View>

              <Text style={styles.heroLabel}>דיוק כולל</Text>

              {/* XP progress */}
              <View style={styles.xpSection}>
                <View style={styles.xpHeader}>
                  <Text style={styles.xpPct}>{xpPercent}%</Text>
                  <Text style={styles.xpHint}>התקדמות לרמה {level + 1}</Text>
                </View>
                <View style={styles.xpTrack}>
                  <LinearGradient
                    colors={['#7C6FF7', '#C084FC']}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                    style={[styles.xpFill, { width: `${xpPercent}%` }]}
                  />
                </View>
              </View>

              {/* Stats row */}
              <View style={styles.heroStats}>
                {[
                  { val: String(xp), label: 'XP', color: Colors.primaryLight },
                  { val: String(streak), label: 'רצף', color: '#FBBF24' },
                  { val: `${accuracy}%`, label: 'דיוק', color: Colors.success },
                  { val: String(level), label: 'רמה', color: Colors.accent },
                ].map((s, i) => (
                  <View key={i} style={styles.heroStat}>
                    <Text style={[styles.heroStatVal, { color: s.color }]}>{s.val}</Text>
                    <Text style={styles.heroStatLbl}>{s.label}</Text>
                  </View>
                ))}
              </View>
            </LinearGradient>
          </Animated.View>

          <View style={{ marginHorizontal: 16, marginBottom: 12, gap: 10 }}>
            <Text style={[styles.sectionTitle, { textAlign: 'right' }]}>היכולות שלי</Text>
            {availableTopics.map(t => {
              const count = topicPerformance[t.id]?.history.length ?? 0;
              const pct = Math.max(0, Math.min(100, Math.round(getTopicAccuracy(t.id) * 100) || 0));
              const evidence = estimateAbility(topicPerformance[t.id]?.history ?? []);
              return (
                <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`תרגול ${t.name}`} onPress={() => go(t.id)}
                  style={{ borderRadius: 14, padding: 12, backgroundColor: '#151C2D', borderWidth: 1, borderColor: '#2A344B', gap: 7 }}>
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ flex: 1, color: Colors.text, fontFamily: FontFamily.bold, fontSize: 15, textAlign: 'right' }}>{t.name}</Text>
                    <Text style={{ color: Colors.textSecondary, fontFamily: FontFamily.medium, fontSize: 13 }}>{count ? `${pct}% · ${count} תשובות` : 'טרם תורגל'}</Text>
                  </View>
                  <Text style={{ color: Colors.textSecondary, fontFamily: FontFamily.medium, fontSize: 12, textAlign: 'right' }}>{evidence.attempts < 5 ? 'אין עדיין מספיק נתונים להערכת יכולת' : `מדד אימון פנימי: ${evidence.value}/10 · ${evidence.evidence === 'higher' ? 'יותר נתונים' : 'הערכה ראשונית'}`}</Text>
                  <View style={{ height: 6, backgroundColor: '#293348', borderRadius: 5, overflow: 'hidden' }}>
                    <View style={{ height: 6, width: `${count ? pct : 0}%`, backgroundColor: '#A5A0FF', borderRadius: 5 }} />
                  </View>
                </Pressable>
              );
            })}
            <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/practice')} style={{ minHeight: 48, justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: '#5C5C99' }}>
              <Text style={{ fontFamily: FontFamily.bold, color: '#C1BDFF', textAlign: 'center', fontSize: 15 }}>כל התרגולים והמבחנים ←</Text>
            </Pressable>
          </View>
          {/* ── Bento Grid: Topics ── */}
          <Animated.View style={[styles.section, { opacity: fadeIn }]}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTag}>בחר נושא</Text>
              <Text style={styles.sectionTitle}>תרגול מהיר</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.topicsRow}
              decelerationRate="fast"
            >
              {targetTopics.length === 0 ? (
                <View style={styles.emptyTopicsCard}>
                  <Text style={styles.emptyTopicsIcon}>🛠️</Text>
                  <Text style={styles.emptyTopicsTitle}>אין כרגע נושאים זמינים</Text>
                  <Text style={styles.emptyTopicsText}>התוכן מתעדכן. נסה לרענן את האפליקציה או לחזור בעוד מעט.</Text>
                </View>
              ) : targetTopics.map(t => {
                const meta = TOPIC_META[t.id] ?? TOPIC_META.topic_quantitative;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => go(t.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`תרגול ${t.name}`}
                    style={({ pressed }) => [styles.topicCard, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}
                  >
                    <LinearGradient
                      colors={meta.gradient}
                      start={{ x: 0.1, y: 0 }} end={{ x: 1, y: 1 }}
                      style={styles.topicGrad}
                    >
                      <View style={[styles.topicGlow, { shadowColor: meta.glow }]} />
                      <Text style={styles.topicIcon}>{meta.icon}</Text>
                      <Text style={styles.topicName}>{t.name}</Text>
                      <View style={styles.topicChip}>
                        <Text style={styles.topicChipText}>←</Text>
                      </View>
                    </LinearGradient>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Animated.View>

          {!isPremium && (
            <Animated.View style={[styles.section, { opacity: fadeIn }]}>
              <PremiumUpgradeCard
                title="יותר תרגול, בלי לעצור"
                body="קבל תרגול ללא הגבלה וללא מודעות, סימולציות מלאות, כל רמות הקושי וניתוח התקדמות מפורט."
              />
            </Animated.View>
          )}

          <AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="tabs" />

          {/* ── Stats Bento ── */}
          <Animated.View style={[styles.section, { opacity: fadeIn }]}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTag}>ביצועים</Text>
              <Text style={styles.sectionTitle}>הסטטיסטיקות שלי</Text>
            </View>
            <View style={styles.bentoGrid}>
              <View style={[styles.bentoCard, styles.bentoWide]}>
                <LinearGradient colors={['rgba(52,211,153,0.14)', 'rgba(52,211,153,0.04)']} style={styles.bentoGrad}>
                  <Text style={styles.bentoBig}>{totalCorrect}</Text>
                  <Text style={styles.bentoLabel}>תשובות נכונות</Text>
                  <View style={[styles.bentoAccent, { backgroundColor: Colors.success }]} />
                </LinearGradient>
              </View>
              <View style={styles.bentoCard}>
                <LinearGradient colors={['rgba(124,111,247,0.14)', 'rgba(124,111,247,0.04)']} style={styles.bentoGrad}>
                  <Text style={[styles.bentoBig, { color: Colors.primaryLight }]}>{accuracy}%</Text>
                  <Text style={styles.bentoLabel}>דיוק</Text>
                  <View style={[styles.bentoAccent, { backgroundColor: Colors.primary }]} />
                </LinearGradient>
              </View>
              <View style={styles.bentoCard}>
                <LinearGradient colors={['rgba(192,132,252,0.14)', 'rgba(192,132,252,0.04)']} style={styles.bentoGrad}>
                  <Text style={[styles.bentoBig, { color: Colors.accent }]}>{totalSessions}</Text>
                  <Text style={styles.bentoLabel}>סשנים</Text>
                  <View style={[styles.bentoAccent, { backgroundColor: Colors.accent }]} />
                </LinearGradient>
              </View>
            </View>
          </Animated.View>

          <Animated.View style={[styles.section, { opacity: fadeIn }]}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTag}>{Math.min(8,recentSessions.filter(item=>item.userId===userId).length)} אחרונים</Text>
              <Text style={styles.sectionTitle}>הסשנים שלי</Text>
            </View>
            <View style={styles.sessionHistoryList}>
              {sessionsLoading ? (
                <Text style={styles.sessionEmptyText}>טוען את היסטוריית הסשנים...</Text>
              ) : recentSessions.length === 0 ? (
                <Text style={styles.sessionEmptyText}>לא השלמת עדיין סשן. התוצאות יופיעו כאן לאחר התרגול הראשון.</Text>
              ) : recentSessions.filter(item=>item.userId===userId).slice(0,8).map(item => {
                const sessionTopic = topics.find(topic => topic.id === item.topicId);
                const durationMinutes = Math.floor(item.timeSpentSeconds / 60);
                const durationSeconds = item.timeSpentSeconds % 60;
                const completedDate = item.completedAt ? new Date(item.completedAt) : null;
                const validDate = completedDate && !Number.isNaN(completedDate.getTime());
                return (
                  <View key={item.id} style={styles.sessionHistoryCard}>
                    <View style={styles.sessionScoreBadge}>
                      <Text style={styles.sessionScoreValue}>{Math.round(item.score)}%</Text>
                    </View>
                    <View style={styles.sessionHistoryCopy}>
                      <Text style={styles.sessionHistoryTitle} numberOfLines={1}>
                        {sessionTopic?.icon ?? '🎯'} {sessionTopic?.name ?? item.templateName ?? 'תרגול פסיכוטכני'}
                      </Text>
                      <Text style={styles.sessionHistoryMeta}>
                        {item.correctAnswers}/{item.totalQuestions} נכונות · {durationMinutes}:{String(durationSeconds).padStart(2, '0')} דקות
                      </Text>
                      <Text style={styles.sessionHistoryDate}>
                        {validDate ? completedDate.toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }) : 'הושלם לאחרונה'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </Animated.View>

          {showDailyChallenge && (
            <>
                        {/* ── Daily Challenge ── */}
                        <Animated.View style={[styles.section, { opacity: fadeIn }]}>
                          <Pressable
                            onPress={() => {
                              if (dailyChallengeLocked) {
                                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                router.push('/paywall');
                                return;
                              }
                              if (todayChallenge) {
                                // Navigate to the specific challenge question in speed mode
                                router.push({
                                  pathname: '/practice-session',
                                  params: {
                                    targetId: selectedTarget?.id ?? 'target_psychometric',
                                    mode: challengeMode,
                                    questionLimit: '1',
                                    challengeQuestionId: todayChallenge.questionId,
                      challengeId: todayChallenge.id,
                                  },
                                });
                              } else if (mainTopic) {
                                go(mainTopic.id, { mode: challengeMode, questionLimit: '10' });
                              }
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={dailyChallengeLocked
                              ? 'אתגר יומי — זמין למנויי פרימיום'
                              : todayChallenge
                                ? `אתגר יומי — ${todayChallenge.title} — שאלה אחת`
                                : 'אתגר יומי — 10 שאלות'}
                            style={({ pressed }) => [styles.challengeBtn, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
                          >
                            <LinearGradient
                              colors={['#92400E', '#D97706', '#FBBF24']}
                              start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0 }}
                              style={styles.challengeGrad}
                            >
                              <View style={styles.challengeShimmer} />
                              <View style={styles.challengeRight}>
                                <Text style={styles.challengeTitle}>אתגר יומי</Text>
                                <Text style={styles.challengeSub}>
                                  {dailyChallengeLocked
                                    ? 'זמין למנויי פרימיום · לחץ לשדרוג ←'
                                    : todayChallenge
                                      ? `${todayChallenge.title} · ${todayChallenge.bonusXp} XP בונוס`
                                      : '10 שאלות · מיוחד להיום ← '}
                                </Text>
                              </View>
                              <Text style={styles.challengeEmoji}>{dailyChallengeLocked ? '🔒' : '⚡'}</Text>
                            </LinearGradient>
                          </Pressable>
                        </Animated.View>
              
              
            </>
          )}

          {/* ── Badges ── */}
          {recentBadges.length > 0 && (
            <Animated.View style={[styles.section, { opacity: fadeIn }]}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTag}>הישגים</Text>
                <Text style={styles.sectionTitle}>הישגים אחרונים</Text>
              </View>
              <View style={styles.badgesRow}>
                {recentBadges.map(badge => {
                  const info = BADGE_INFO[badge.badgeType] ?? { icon: '🏅', label: badge.badgeType };
                  return (
                    <View key={badge.id} style={styles.badgeCard}>
                      <LinearGradient
                        colors={['rgba(124,111,247,0.25)', 'rgba(192,132,252,0.12)']}
                        style={styles.badgeIconWrap}
                      >
                        <Text style={styles.badgeIcon}>{info.icon}</Text>
                      </LinearGradient>
                      <Text style={styles.badgeLabel}>{info.label}</Text>
                    </View>
                  );
                })}
              </View>
            </Animated.View>
          )}

          {/* ── First time CTA ── */}
          {totalSessions === 0 && (
            <Animated.View style={[styles.section, { opacity: fadeIn }]}>
              <View style={styles.firstCard}>
                <View style={styles.firstGlow} />
                <Text style={styles.firstEmoji}>🚀</Text>
                <Text style={styles.firstTitle}>מוכן להתחיל?</Text>
                <Text style={styles.firstSub}>סיים את הסשן הראשון שלך ורוויח את התג הראשון!</Text>
                <Pressable
                  onPress={() => go(mainTopic?.id ?? 'topic_quantitative')}
                  style={({ pressed }) => [styles.firstBtn, { opacity: pressed ? 0.85 : 1 }]}
                >
                  <LinearGradient colors={['#7C6FF7', '#C084FC']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.firstBtnGrad}>
                    <Text style={styles.firstBtnText}>התחל עכשיו ←</Text>
                  </LinearGradient>
                </Pressable>
              </View>
            </Animated.View>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
    paddingTop: 4,
  },

  emptyTopicsCard: {
    width: 260,
    minHeight: 150,
    borderRadius: Radius.xl,
    padding: 18,
    justifyContent: 'center',
    alignItems: 'flex-end',
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  emptyTopicsIcon: { fontSize: 26, marginBottom: 8 },
  emptyTopicsTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: Colors.text,
    textAlign: 'right',
    marginBottom: 4,
  },
  emptyTopicsText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'right',
    lineHeight: 20,
  },

  // Ambient
  orb: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    opacity: 0.12,
    pointerEvents: 'none',
  },
  orbTop: {
    top: -80, right: -60,
    backgroundColor: '#7C6FF7',
    shadowColor: '#7C6FF7',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 80,
  },
  orbBottom: {
    bottom: 120, left: -80,
    backgroundColor: '#C084FC',
    shadowColor: '#C084FC',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 80,
  },

  // Header
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
  },
  headerText: { alignItems: 'flex-end' },
  greetingText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'right',
  },
  nameText: {
    fontFamily: FontFamily.heading,
    fontSize: FontSize['2xl'],
    color: Colors.text,
    textAlign: 'right',
  },
  streakPill: {
    backgroundColor: 'rgba(251,191,36,0.15)',
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.35)',
    shadowColor: '#FBBF24',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 4,
  },
  streakPillText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#FBBF24',
  },

  // Hero Card
  heroWrap: { paddingHorizontal: 16, marginBottom: 14 },
  heroCard: {
    borderRadius: Radius['3xl'],
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(124,111,247,0.22)',
    overflow: 'hidden',
    shadowColor: '#7C6FF7',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 16,
  },
  heroGlowOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(124,111,247,0.05)',
  },
  heroGrid: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.03,
    backgroundColor: 'transparent',
  },
  heroTop: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  heroBadge: {
    backgroundColor: 'rgba(124,111,247,0.25)',
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(124,111,247,0.45)',
  },
  heroBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#C4B5FD',
    letterSpacing: 0.5,
  },
  heroElo: {
    fontFamily: FontFamily.heading,
    fontSize: FontSize['4xl'],
    color: '#F0F4FF',
    letterSpacing: -1,
  },
  heroLabel: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    textAlign: 'right',
    marginBottom: 18,
    letterSpacing: 0.3,
  },

  // XP Bar
  xpSection: { marginBottom: 20 },
  xpHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  xpPct: { fontFamily: FontFamily.semiBold, fontSize: FontSize.xs, color: '#C4B5FD' },
  xpHint: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary },
  xpTrack: {
    height: 5,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  xpFill: { height: 5, borderRadius: 3 },

  // Hero Stats
  heroStats: {
    flexDirection: 'row-reverse',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    paddingTop: 16,
    gap: 4,
  },
  heroStat: { flex: 1, alignItems: 'center', gap: 3 },
  heroStatVal: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    letterSpacing: -0.5,
  },
  heroStatLbl: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
  },

  // Practice CTA
  ctaWrap: { paddingHorizontal: 16, marginBottom: 6 },
  ctaBtn: {
    borderRadius: Radius['2xl'],
    overflow: 'hidden',
    shadowColor: '#7C6FF7',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.50,
    shadowRadius: 20,
    elevation: 14,
  },
  ctaGrad: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 20,
    gap: 14,
  },
  ctaShimmer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  ctaRight: { flex: 1, alignItems: 'flex-end' },
  ctaTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: '#fff',
    textAlign: 'right',
  },
  ctaSub: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'right',
    marginTop: 2,
  },
  ctaArrow: {
    width: 36, height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.20)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaArrowText: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff' },

  // Section
  section: { paddingHorizontal: 16, marginTop: 22 },
  sectionHead: { alignItems: 'flex-end', marginBottom: 12 },
  sectionTag: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xs,
    color: Colors.primaryLight,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  sectionTitle: {
    fontFamily: FontFamily.heading,
    fontSize: FontSize.xl,
    color: Colors.text,
    textAlign: 'right',
  },

  // Topics
  topicsRow: { gap: 10, flexDirection: 'row-reverse', paddingBottom: 4 },
  topicCard: {
    width: 130,
    borderRadius: Radius['2xl'],
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  topicGrad: {
    padding: 16,
    minHeight: 148,
    justifyContent: 'space-between',
  },
  topicGlow: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.12,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 30,
  },
  topicIcon: { fontSize: 28, textAlign: 'right', marginBottom: 6 },
  topicName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#fff',
    textAlign: 'right',
    lineHeight: 18,
    flex: 1,
  },
  topicChip: {
    alignSelf: 'flex-end',
    width: 28, height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicChipText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#fff' },

  // Bento Grid
  bentoGrid: { flexDirection: 'row-reverse', gap: 10, flexWrap: 'wrap' },
  bentoCard: {
    flex: 1,
    minWidth: 150,
    borderRadius: Radius['2xl'],
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  bentoWide: { flexBasis: '100%' },
  bentoGrad: {
    padding: 18,
    minHeight: 90,
    justifyContent: 'center',
    alignItems: 'flex-end',
    position: 'relative',
    overflow: 'hidden',
  },
  bentoAccent: {
    position: 'absolute',
    right: 0, top: 0, bottom: 0,
    width: 3,
    borderRadius: 2,
  },
  bentoBig: {
    fontFamily: FontFamily.heading,
    fontSize: FontSize['3xl'],
    color: Colors.success,
    textAlign: 'right',
    lineHeight: 36,
  },
  bentoLabel: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    textAlign: 'right',
    marginTop: 2,
  },

  sessionHistoryList: { gap: 10 },
  sessionHistoryCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.xl,
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sessionScoreBadge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(124,111,247,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(124,111,247,0.38)',
  },
  sessionScoreValue: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primaryLight, textAlign: 'center' },
  sessionHistoryCopy: { flex: 1, alignItems: 'flex-end' },
  sessionHistoryTitle: { width: '100%', fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right' },
  sessionHistoryMeta: { width: '100%', fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right', marginTop: 4 },
  sessionHistoryDate: { width: '100%', fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textTertiary, textAlign: 'right', marginTop: 3 },
  sessionEmptyText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'right',
    writingDirection: 'rtl',
    padding: 16,
    borderRadius: Radius.xl,
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  // Challenge
  challengeBtn: {
    borderRadius: Radius['2xl'],
    overflow: 'hidden',
    shadowColor: '#FBBF24',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.40,
    shadowRadius: 20,
    elevation: 12,
  },
  challengeGrad: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 18,
    gap: 14,
  },
  challengeShimmer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  challengeRight: { flex: 1, alignItems: 'flex-end' },
  challengeTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: '#fff',
    textAlign: 'right',
  },
  challengeSub: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: 'rgba(255,255,255,0.80)',
    marginTop: 2,
    textAlign: 'right',
  },
  challengeEmoji: { fontSize: 36 },

  // Badges
  badgesRow: { flexDirection: 'row-reverse', gap: 10 },
  badgeCard: {
    flex: 1,
    backgroundColor: Colors.surfaceCard,
    borderRadius: Radius['2xl'],
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(124,111,247,0.20)',
    gap: 8,
    shadowColor: '#7C6FF7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.20,
    shadowRadius: 8,
    elevation: 4,
  },
  badgeIconWrap: {
    width: 50, height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(124,111,247,0.30)',
  },
  badgeIcon: { fontSize: 24 },
  badgeLabel: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
  },

  // First-time CTA
  firstCard: {
    backgroundColor: Colors.surfaceCard,
    borderRadius: Radius['3xl'],
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(124,111,247,0.22)',
    overflow: 'hidden',
    shadowColor: '#7C6FF7',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 10,
  },
  firstGlow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(124,111,247,0.04)',
  },
  firstEmoji: { fontSize: 56, marginBottom: 12 },
  firstTitle: {
    fontFamily: FontFamily.heading,
    fontSize: FontSize['2xl'],
    color: Colors.text,
    marginBottom: 8,
    textAlign: 'center',
  },
  firstSub: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  firstBtn: { borderRadius: Radius.full, overflow: 'hidden' },
  firstBtnGrad: { paddingHorizontal: 28, paddingVertical: 14, alignItems: 'center' },
  firstBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
});
