import React, { useState, useRef, useMemo, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Animated, Alert, useWindowDimensions } from 'react-native';
import { Text } from "../../components/HebrewText";
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from '../../utils/haptics';
import { Colors } from '../../constants/colors';
import { FontFamily, FontSize, Radius, Shadow } from '../../constants/theme';
import { useUserStore } from '../../store/userStore';
import { useAdminStore, SmartExamTemplate, PremiumConfig } from '../../store/adminStore';
import { canAccessMode, canAccessPremiumFeature, canAccessTopic } from '../../lib/accessControl';
import { AdBanner } from '../../components/AdBanner';
import { Target, Topic } from '../../data/types';
import { visiblePracticeTopics } from '../../utils/topicVisibility';
import { useSettingsStore } from '../../store/settingsStore';
import { supabase } from '../../lib/supabase';
import { createFunnelJourney, trackPremiumFunnel } from '../../lib/premiumFunnel';

function openPracticePremium() {
  const journey = createFunnelJourney();
  trackPremiumFunnel(journey, 'upgrade_click', '/practice');
  router.push({ pathname: '/paywall', params: { source: '/practice', journey } });
}
import {
  emptyFreePracticeUsage,
  getFreePracticeBlock,
  loadFreePracticeUsage,
  type FreePracticeUsage,
} from '../../lib/freePracticeUsage';

type PracticeTab = 'free' | 'simulations';

type DifficultyFilter = 'all' | 'easy' | 'medium' | 'hard';
const DIFFICULTY_OPTIONS: { id: DifficultyFilter; label: string; icon: string; color: string }[] = [
  { id: 'all',    label: 'הכל',    icon: '🎯', color: Colors.primary },
  { id: 'easy',   label: 'קל',     icon: '🟢', color: Colors.success },
  { id: 'medium', label: 'בינוני', icon: '🟡', color: Colors.warning },
  { id: 'hard',   label: 'קשה',    icon: '🔴', color: Colors.danger },
];

const FREE_MODES = [
  { id: 'review', icon: '🔁', label: 'חזרה וטעויות', desc: 'תרגול טעויות קודמות וחזרה מרווחת; כשאין היסטוריה מוצגות שאלות חדשות', color: Colors.primary, gradient: Colors.gradients.primary },
  { id: 'adaptive', icon: '🎯', label: 'מותאם לרמה', desc: 'רמת הקושי מתעדכנת לפי הביצועים שלך', color: Colors.primary, gradient: Colors.gradients.primary },
  {
    id: 'practice',
    icon: '📖',
    label: 'תרגול חופשי',
    desc: 'תרגל בקצב שלך, קבל הסברים מיידיים',
    color: Colors.primary,
    gradient: Colors.gradients.primary,
  },
  {
    id: 'speed',
    icon: '⚡',
    label: 'מצב מהירות',
    desc: '60 שניות לשאלה — אתגר עצמך',
    color: Colors.warning,
    gradient: Colors.gradients.gold,
  },
];

const TAB_BAR_OVERLAY_HEIGHT = 76;
const START_BAR_HEIGHT = 104;
const MOBILE_CONTENT_SAFE_GAP = 20;
const PRIMARY_TARGET_ID = 'target_psychometric';


export default function PracticeTab() {
  const [activeTab, setActiveTab] = useState<PracticeTab>('free');
  const [selectedMode, setSelectedMode] = useState('practice');
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [questionCount, setQuestionCount] = useState(10);
  const defaultDifficulty = useSettingsStore(s => s.defaultDifficulty);
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyFilter>(
    defaultDifficulty === 'auto' ? 'all' : defaultDifficulty
  );
  const paywallAutoShownRef = useRef(false);

  const { getTopicAccuracy, getTopicLevelLabel, isPremium, isGuest, userId } = useUserStore();
  const { freePracticeLimit, templates, appConfig, practiceSettings, premiumConfig, targets, topics: allTopics, isAdmin } = useAdminStore();
  const featureFlags = appConfig.featureFlags;
  const premiumOnlyModes = practiceSettings.premiumOnlyModes;
  const [usage, setUsage] = useState<FreePracticeUsage>(emptyFreePracticeUsage);
  const freeSessionMax = Math.min(
    30,
    Math.max(1, Math.floor(freePracticeLimit || 30)),
    Math.max(1, Math.floor(premiumConfig.freeUserDailyQuestionLimit || 30)),
  );

  useEffect(() => {
    setQuestionCount(current => Math.min(Math.max(1, current), isPremium ? 30 : freeSessionMax));
  }, [freeSessionMax, isPremium]);

  const target =
    targets.find(t => t.id === PRIMARY_TARGET_ID && t.isActive !== false && !t.comingSoon);
  const topics = target ? visiblePracticeTopics(allTopics.filter(t => t.targetId === target.id)) : [];

  const activeTemplates = useMemo(
    () => target ? templates.filter(t => t.isActive && t.targetId === target.id) : [],
    [templates, target?.id]
  );

  useEffect(() => {
    if (topics.length === 0) {
      if (selectedTopicId !== null) setSelectedTopicId(null);
      return;
    }
    if (!selectedTopicId || !topics.some(topic => topic.id === selectedTopicId)) {
      setSelectedTopicId(topics[0].id);
    }
  }, [topics, selectedTopicId]);

  useEffect(() => {
    setSelectedDifficulty(defaultDifficulty === 'auto' ? 'all' : defaultDifficulty);
  }, [defaultDifficulty]);

  const enabledModes = useMemo(
    () => FREE_MODES.filter(mode =>
      (mode.id !== 'speed' || featureFlags.speedMode !== false) &&
      canAccessMode(mode.id, isPremium, premiumConfig, premiumOnlyModes)
    ),
    [featureFlags.speedMode, isPremium, premiumConfig, premiumOnlyModes]
  );

  useEffect(() => {
    if (enabledModes.some(mode => mode.id === selectedMode)) return;
    setSelectedMode(enabledModes[0]?.id ?? 'practice');
  }, [enabledModes, selectedMode]);

  useEffect(() => {
    if (!userId) {
      setUsage(emptyFreePracticeUsage());
      return;
    }
    let active=true;
    setUsage(emptyFreePracticeUsage());
    loadFreePracticeUsage(userId, isGuest)
      .then(value=>{if(active&&useUserStore.getState().userId===userId)setUsage(value);})
      .catch(()=>undefined);
    return()=>{active=false;};
  }, [userId, isGuest]);

  useEffect(() => {
    if (!userId || isGuest) return;

    let active=true;
    const refreshUsage = () => {
      loadFreePracticeUsage(userId, false)
        .then(value=>{if(active&&useUserStore.getState().userId===userId)setUsage(value);})
        .catch(() => null);
    };

    const channel = supabase
      .channel(`free-practice-usage-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'free_practice_usage',
          filter: `user_id=eq.${userId}`,
        },
        refreshUsage,
      )
      .subscribe();

    return () => {
      active=false;
      supabase.removeChannel(channel);
    };
  }, [userId, isGuest]);

  const usageBlock = isPremium
    ? null
    : getFreePracticeBlock(
        usage,
        Math.max(1, premiumConfig.freeUserSessionLimit),
        Math.max(0, appConfig.sessionCooldownMinutes),
      );

  useEffect(() => {
    if (!usageBlock) {
      paywallAutoShownRef.current = false;
      return;
    }
    if (!isGuest || isPremium || paywallAutoShownRef.current) return;
    paywallAutoShownRef.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    openPracticePremium();
  }, [isGuest, isPremium, usageBlock]);

  const switchTab = (tab: PracticeTab) => {
    Haptics.selectionAsync();
    setActiveTab(tab);
  };

  const handleStartFree = () => {
    if (!selectedTopicId) return;
    const selectedTopic = topics.find(t => t.id === selectedTopicId);
    if (selectedTopic && !canAccessTopic(selectedTopic, isPremium, premiumConfig)) {
      Alert.alert('פרימיום בלבד', 'הנושא הזה כלול בפרימיום. אפשר לבחור נושא פתוח או להציג את התוכניות.', [
        { text: 'שדרג', onPress: () => openPracticePremium() },
        { text: 'ביטול', style: 'cancel' },
      ]);
      return;
    }
    if (!isPremium && usageBlock) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      Alert.alert('מכסת התרגול הסתיימה', usageBlock, [
        { text: 'שדרג לפרימיום', onPress: () => openPracticePremium() },
        { text: 'הבנתי', style: 'cancel' },
      ]);
      return;
    }
    // Check if mode is premium-only
    if (!canAccessMode(selectedMode, isPremium, premiumConfig, premiumOnlyModes)) {
      Alert.alert(
        'פרימיום בלבד',
        'מצב זה זמין למנויי פרימיום בלבד. שדרג את החשבון שלך.',
        [
          { text: 'שדרג', onPress: () => openPracticePremium() },
          { text: 'ביטול', style: 'cancel' },
        ]
      );
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    router.navigate({
      pathname: '/practice-session',
      params: {
        topicId: selectedTopicId,
        targetId: target?.id ?? '',
        mode: selectedMode,
        difficulty: selectedDifficulty,
        questionLimit: String(Math.min(30, Math.max(1, questionCount))),
      },
    });
  };

  const handleStartSimulation = (templateId: string) => {
    const tmpl = templates.find(t => t.id === templateId);
    if (!tmpl) return;
    if (!isPremium) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      openPracticePremium();
      return;
    }
    if (!canAccessPremiumFeature('simulations', isPremium, premiumConfig)) {
      Alert.alert('פרימיום בלבד', 'מבחנים חכמים נעולים לפי הגדרות המנהל.', [
        { text: 'שדרג', onPress: () => openPracticePremium() },
        { text: 'ביטול', style: 'cancel' },
      ]);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    router.navigate({
      pathname: '/practice-session',
      params: {
        mode: 'simulation',
        templateId,
        targetId: target?.id ?? '',
        topicId: tmpl.rules[0]?.topicId ?? '',
      },
    });
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Header row with home button + tab bar */}
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => router.replace('/(tabs)')}
            accessibilityRole="button"
            accessibilityLabel="חזרה למסך הבית"
            style={({ pressed }) => [styles.homeBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={styles.homeBtnText}>🏠</Text>
          </Pressable>

          <View style={styles.tabBarWrap}>
            <View style={styles.tabBar}>
              <Pressable
                hitSlop={8}
                onPress={() => switchTab('free')}
                style={[styles.tabBtn, activeTab === 'free' && styles.tabBtnActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === 'free' }}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.tabBtnText, activeTab === 'free' && styles.tabBtnTextActive]}
                >
                  📖 תרגול חופשי
                </Text>
              </Pressable>
              <Pressable
                hitSlop={8}
                onPress={() => switchTab('simulations')}
                style={[styles.tabBtn, activeTab === 'simulations' && styles.tabBtnActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === 'simulations' }}
              >
                <View style={styles.tabBtnInner}>
                  <Text
                    numberOfLines={1}
                    style={[styles.tabBtnText, activeTab === 'simulations' && styles.tabBtnTextActive]}
                  >
                    סימולציות
                  </Text>
                  {activeTemplates.length > 0 && (
                    <View style={styles.tabCount}>
                      <Text style={styles.tabCountText}>{activeTemplates.length}</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            </View>
          </View>
        </View>

        {activeTab === 'free' ? (
          <FreePracticePane
            topics={topics}
            selectedMode={selectedMode}
            setSelectedMode={setSelectedMode}
            selectedTopicId={selectedTopicId}
            setSelectedTopicId={setSelectedTopicId}
            selectedDifficulty={selectedDifficulty}
            setSelectedDifficulty={setSelectedDifficulty}
            getTopicAccuracy={getTopicAccuracy}
            getTopicLevelLabel={getTopicLevelLabel}
            isPremium={isPremium}
            freePracticeLimit={isPremium ? 30 : freeSessionMax}
            questionCount={questionCount}
            setQuestionCount={setQuestionCount}
            canStart={selectedTopicId !== null}
            onStart={handleStartFree}
            showSpeedMode={featureFlags.speedMode}
            dailyLimit={premiumConfig.freeUserSessionLimit}
            dailyUsed={usage.date === emptyFreePracticeUsage().date ? usage.count : 0}
            cooldownMinutes={appConfig.sessionCooldownMinutes}
            usageBlock={usageBlock}
            premiumConfig={premiumConfig}
            premiumOnlyModes={premiumOnlyModes}
            isAdmin={isAdmin}
          />
        ) : featureFlags.simulations !== false ? (
          <SimulationsPane
            templates={activeTemplates}
            target={target}
            topics={visiblePracticeTopics(allTopics)}
            onStart={handleStartSimulation}
            onLockedPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              openPracticePremium();
            }}
            isPremium={isPremium}
            canStartSimulations={isPremium}
          />
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateEmoji}>🔒</Text>
            <Text style={styles.emptyStateTitle}>מבחנים חכמים אינם זמינים כרגע</Text>
            <Text style={styles.emptyStateSub}>תכונה זו הושבתה זמנית</Text>
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

function FreePracticePane({
  topics, selectedMode, setSelectedMode,
  selectedTopicId, setSelectedTopicId,
  selectedDifficulty, setSelectedDifficulty,
  getTopicAccuracy, getTopicLevelLabel,
  isPremium, freePracticeLimit, canStart, onStart, showSpeedMode,
  questionCount, setQuestionCount,
  dailyLimit, dailyUsed, cooldownMinutes, usageBlock,
  premiumConfig,
  premiumOnlyModes,
  isAdmin,
}: {
  topics: Topic[];
  selectedMode: string; setSelectedMode: (m: string) => void;
  selectedTopicId: string | null; setSelectedTopicId: (id: string | null) => void;
  selectedDifficulty: DifficultyFilter; setSelectedDifficulty: (d: DifficultyFilter) => void;
  getTopicAccuracy: (id: string) => number;
  getTopicLevelLabel: (id: string) => string;
  isPremium: boolean; freePracticeLimit: number;
  questionCount: number; setQuestionCount: (count: number) => void;
  canStart: boolean; onStart: () => void;
  showSpeedMode?: boolean;
  dailyLimit: number;
  dailyUsed: number;
  cooldownMinutes: number;
  usageBlock: string | null;
  premiumConfig: PremiumConfig;
  premiumOnlyModes: string[];
  isAdmin: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 390;
  const maxQuestionCount = isPremium ? 30 : Math.min(30, Math.max(1, freePracticeLimit));
  return (
    <>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + TAB_BAR_OVERLAY_HEIGHT + START_BAR_HEIGHT + MOBILE_CONTENT_SAFE_GAP }]}
        showsVerticalScrollIndicator={false}
        bounces={true}
      >
        <Text style={[styles.sectionLabel, { marginTop: 0 }]}>בחר איך להתאמן</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="פתיחת מעבדת מיומנויות פסיכוטכניות"
          onPress={() => router.push('/cognitive-lab')}
          style={({ pressed }) => [styles.cognitiveCard, pressed && { opacity: 0.82 }]}
        >
          <LinearGradient colors={['#123044', '#302D72']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cognitiveGradient}>
            <View style={styles.cognitiveIcon}><Text style={styles.cognitiveIconText}>🧠</Text></View>
            <View style={styles.cognitiveCopy}>
              <Text style={styles.cognitiveTitle}>מעבדת ביצועים</Text>
              <Text style={styles.cognitiveBody}>זיכרון, קשב, גמישות מחשבתית, זריזות ודיוק תחת לחץ</Text>
              <Text style={styles.cognitiveMeta}>תרגילים חינמיים ותרגילי פרימיום מתקדמים</Text>
            </View>
            <Text style={styles.cognitiveArrow}>‹</Text>
          </LinearGradient>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="פתיחת מבחני חשיבה וריכוז"
          onPress={() => router.push('/reasoning-tests')}
          style={({ pressed }) => [styles.cognitiveCard, pressed && { opacity: 0.82 }]}
        >
          <LinearGradient colors={['#173153', '#352658']} style={styles.cognitiveGradient}>
            <View style={styles.cognitiveIcon}><Text style={styles.cognitiveIconText}>◈</Text></View>
            <View style={styles.cognitiveCopy}>
              <Text style={styles.cognitiveTitle}>מבחני חשיבה וריכוז</Text>
              <Text style={styles.cognitiveBody}>מבחנים מתוזמנים, מעבדת חשיבה וחיפוש חזותי אינטראקטיבי</Text>
              <Text style={styles.cognitiveMeta}>תרגול עצמאי · לא מבחן מתוקנן</Text>
            </View>
            <Text style={styles.cognitiveArrow}>‹</Text>
          </LinearGradient>
        </Pressable>
        {/* Access badge row */}
        <View style={styles.accessRow}>
          <View style={[styles.accessBadge, isPremium ? styles.accessPremium : styles.accessFree]}>
            <Text style={styles.accessBadgeText}>
              {isPremium ? '💎 פרימיום — תרגול ללא הגבלה' : `🆓 חינמי — עד ${freePracticeLimit} שאלות לסשן`}
            </Text>
          </View>
          {!isPremium && (
            <Pressable
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); openPracticePremium(); }}
              style={({ pressed }) => [styles.upgradeChip, { opacity: pressed ? 0.75 : 1 }]}
            >
              <LinearGradient colors={Colors.gradients.primary} style={styles.upgradeChipGrad}>
                <Text style={styles.upgradeChipText}>שדרג 💎</Text>
              </LinearGradient>
            </Pressable>
          )}
        </View>

        {!isPremium && (
          <View style={[styles.quotaCard, usageBlock && styles.quotaCardBlocked]}>
            <Text style={styles.quotaTitle}>
              {usageBlock ? 'מגבלת תרגול פעילה' : `נותרו ${Math.max(0, dailyLimit - dailyUsed)} מתוך ${dailyLimit} סשנים היום`}
            </Text>
            <Text style={styles.quotaText}>
              {usageBlock ?? `כל סשן חינמי מוגבל לעד ${freePracticeLimit} שאלות${cooldownMinutes > 0 ? `, עם המתנה של ${cooldownMinutes} דקות בין סשנים` : ''}.`}
            </Text>
          </View>
        )}

        {/* Mode label */}
        <Text style={styles.sectionLabel}>מצב תרגול</Text>

        {/* Mode chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.modesRow}
          directionalLockEnabled
          style={styles.modesRowOuter}
        >
          {FREE_MODES.filter(mode => mode.id !== 'speed' || showSpeedMode !== false).map(mode => {
            const isLocked = !canAccessMode(mode.id, isPremium, premiumConfig, premiumOnlyModes);
            return (
              <ModeChip
                key={mode.id}
                mode={mode}
                isSelected={!isLocked && selectedMode === mode.id}
                isLocked={isLocked}
                onPress={() => {
                  if (isLocked) {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    openPracticePremium();
                    return;
                  }
                  Haptics.selectionAsync();
                  setSelectedMode(mode.id);
                }}
              />
            );
          })}
        </ScrollView>

        {/* Mode detail card */}
        {FREE_MODES.filter(m => m.id === selectedMode).map(mode => (
          <View key={mode.id} style={styles.modeDetailCard}>
            <Text style={styles.modeDetailIcon}>{mode.icon}</Text>
            <View style={styles.modeDetailText}>
              <Text style={[styles.modeDetailLabel, { color: mode.color }]}>{mode.label}</Text>
              <Text style={styles.modeDetailDesc}>{mode.desc}</Text>
            </View>
          </View>
        ))}

        <Text style={styles.sectionLabel}>מספר שאלות בסשן</Text>
        <View style={styles.questionCountCard}>
          <View style={styles.questionCountCopy}>
            <Text style={styles.questionCountTitle}>{questionCount} שאלות</Text>
            <Text style={styles.questionCountHint}>
              {isPremium ? 'בחר את אורך התרגול הרצוי' : `בסשן חינמי ניתן לבחור עד ${maxQuestionCount} שאלות`}
            </Text>
          </View>
          <View style={styles.questionCountControls}>
            <Pressable
              onPress={() => setQuestionCount(Math.min(maxQuestionCount, questionCount + 1))}
              disabled={questionCount >= maxQuestionCount}
              accessibilityRole="button"
              accessibilityLabel="הוספת שאלה לסשן"
              style={[styles.countButton, questionCount >= maxQuestionCount && styles.countButtonDisabled]}
            >
              <Text style={styles.countButtonText}>+</Text>
            </Pressable>
            <Text style={styles.countValue}>{questionCount}</Text>
            <Pressable
              onPress={() => setQuestionCount(Math.max(1, questionCount - 1))}
              disabled={questionCount <= 1}
              accessibilityRole="button"
              accessibilityLabel="הפחתת שאלה מהסשן"
              style={[styles.countButton, questionCount <= 1 && styles.countButtonDisabled]}
            >
              <Text style={styles.countButtonText}>−</Text>
            </Pressable>
          </View>
          <View style={styles.quickCountRow}>
            {[5, 10, 15, 20, 25, 30].filter(value => value <= maxQuestionCount).map(value => (
              <Pressable
                key={value}
                onPress={() => setQuestionCount(value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: questionCount === value }}
                style={[styles.quickCountChip, questionCount === value && styles.quickCountChipActive]}
              >
                <Text style={[styles.quickCountText, questionCount === value && styles.quickCountTextActive]}>{value}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Difficulty selector */}
        <>
            <Text style={styles.sectionLabel}>רמת קושי</Text>
            <View style={styles.difficultyRow}>
              {DIFFICULTY_OPTIONS.map(opt => {
                const isActive = selectedDifficulty === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => { Haptics.selectionAsync(); setSelectedDifficulty(opt.id); }}
                    accessibilityRole="radio"
                    accessibilityLabel={`רמת קושי ${opt.label}`}
                    accessibilityState={{ checked: isActive }}
                    style={({ pressed }) => [
                      styles.difficultyChip,
                      isActive && { borderColor: opt.color, backgroundColor: opt.color + '22' },
                      { opacity: pressed ? 0.75 : 1 },
                    ]}
                  >
                    <Text style={styles.difficultyChipIcon}>{opt.icon}</Text>
                    <Text style={[styles.difficultyChipLabel, isActive && { color: opt.color }]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
        </>

        {/* Topic section */}
        <Text style={styles.sectionLabel}>בחר נושא</Text>
        <View style={styles.topicsGrid}>
          {topics.map(topic => {
            const accuracy = getTopicAccuracy(topic.id);
            const levelLabel = getTopicLevelLabel(topic.id);
            const isSelected = selectedTopicId === topic.id;
            const isLocked = !canAccessTopic(topic, isPremium, premiumConfig);
            return (
              <Pressable
                key={topic.id}
                accessibilityRole="radio"
                accessibilityLabel={`${topic.name}${isLocked ? ', פרימיום בלבד' : ''}`}
                accessibilityState={{ checked: isSelected }}
                onPress={() => {
                  if (isLocked) {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    openPracticePremium();
                    return;
                  }
                  Haptics.selectionAsync();
                  setSelectedTopicId(topic.id);
                }}
                style={({ pressed }) => [
                  styles.topicCard,
                  isSelected && { borderColor: topic.color, borderWidth: 2 },
                  isLocked && styles.topicCardLocked,
                  { opacity: pressed && !isLocked ? 0.75 : 1 },
                ]}
              >
                {isSelected && (
                  <LinearGradient
                    colors={[topic.color + '30', topic.color + '10']}
                    style={[StyleSheet.absoluteFill, { borderRadius: Radius.xl }]}
                  />
                )}
                {isLocked && (
                  <View style={styles.lockBadge}>
                    <Text style={styles.lockBadgeText}>💎</Text>
                  </View>
                )}
                {isSelected && !isLocked && (
                  <View style={[styles.checkBadge, { backgroundColor: topic.color }]}>
                    <Text style={styles.checkBadgeText}>✓</Text>
                  </View>
                )}
                <Text style={styles.topicCardIcon}>{topic.icon}</Text>
                <Text
                  style={[
                    styles.topicCardName,
                    isSelected && !isLocked && { color: topic.color },
                    isLocked && { color: 'rgba(255,255,255,0.35)' },
                  ]}
                  numberOfLines={2}
                >
                  {topic.name}
                </Text>
                <Text style={[styles.topicCardElo, { color: isLocked ? 'rgba(255,255,255,0.35)' : topic.color }]}>
                  {isLocked ? '💎' : accuracy > 0 ? `${Math.round(accuracy * 100)}% · ${levelLabel}` : levelLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {canStart && !isPremium && (
          <View style={styles.limitInfo}>
            <Text style={styles.limitInfoText}>
              סשן זה יכלול {questionCount} שאלות מתוך המאגר החינמי
            </Text>
          </View>
        )}

        {topics.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateEmoji}>📚</Text>
            <Text style={styles.emptyStateTitle}>אין נושאים זמינים</Text>
            <Text style={styles.emptyStateSub}>נושאים יתווספו בקרוב למסלול זה</Text>
          </View>
        )}
        <AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="practice" />
      </ScrollView>

      {/* Sticky start button */}
      <View style={[styles.stickyBar, { bottom: TAB_BAR_OVERLAY_HEIGHT + Math.max(insets.bottom, 8), paddingBottom: compact ? 8 : 12 }]}>
        <Pressable
          onPress={onStart}
          disabled={!canStart}
          accessibilityRole="button"
          accessibilityLabel={canStart ? 'התחלת תרגול' : 'יש לבחור נושא לפני התחלת התרגול'}
          accessibilityState={{ disabled: !canStart }}
          style={({ pressed }) => [
            styles.startPressable,
            { opacity: pressed && canStart ? 0.75 : 1 },
          ]}
        >
          <LinearGradient
            colors={canStart ? Colors.gradients.primary : ['rgba(255,255,255,0.1)', 'rgba(255,255,255,0.06)']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
            style={[styles.startBtn, compact && { paddingVertical: 13 }, !canStart && { shadowOpacity: 0 }]}
          >
            <Text style={[styles.startBtnText, !canStart && { color: 'rgba(255,255,255,0.4)' }]}>
              {usageBlock
                ? 'מגבלת שימוש חינמי פעילה'
                : canStart
                ? `התחל תרגול ← (${questionCount} שאלות)`
                : 'בחר נושא להתחלה'}
            </Text>
          </LinearGradient>
        </Pressable>
      </View>
    </>
  );
}

function ModeChip({
  mode, isSelected, isLocked = false, onPress,
}: { mode: typeof FREE_MODES[0]; isSelected: boolean; isLocked?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={`${mode.label}${isLocked ? ', פרימיום בלבד' : ''}`}
      accessibilityState={{ checked: isSelected }}
      style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}
    >
      {isSelected ? (
        <LinearGradient
          colors={mode.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.modeChip}
        >
          <Text style={styles.modeChipIcon}>{mode.icon}</Text>
          <Text style={[styles.modeChipLabel, { color: '#fff' }]}>{mode.label}</Text>
        </LinearGradient>
      ) : (
        <View style={[styles.modeChip, styles.modeChipInactive, isLocked && { opacity: 0.55 }]}>
          <Text style={styles.modeChipIcon}>{isLocked ? '💎' : mode.icon}</Text>
          <Text style={[styles.modeChipLabel, { color: 'rgba(255,255,255,0.6)' }]}>{mode.label}</Text>
        </View>
      )}
    </Pressable>
  );
}

function SimulationsPane({
  templates, target, topics, onStart, onLockedPress, canStartSimulations,
}: {
  templates: SmartExamTemplate[];
  target: Target | undefined;
  topics: Topic[];
  onStart: (id: string) => void;
  onLockedPress: () => void;
  isPremium: boolean;
  canStartSimulations: boolean;
}) {
  const insets = useSafeAreaInsets();
  if (templates.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyStateEmoji}>🏗️</Text>
        <Text style={styles.emptyStateTitle}>אין מבחנים חכמים זמינים</Text>
        <Text style={styles.emptyStateSub}>מבחנים חדשים יופיעו כאן כשהם יהיו זמינים.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + TAB_BAR_OVERLAY_HEIGHT + MOBILE_CONTENT_SAFE_GAP + 32 }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.simHeader}>
        מבחנים חכמים לוקחים את השאלות הכי מתאימות לרמתך ובונים מבחן אישי בכל פעם מחדש.
      </Text>

      {templates.map(tmpl => {
        const totalQ = tmpl.smartRules && tmpl.smartRules.length > 0
          ? tmpl.smartRules.reduce((s: number, r) => s + r.count, 0)
          : tmpl.rules.reduce((s: number, r) => s + r.count, 0);

        return (
          <View key={tmpl.id} style={styles.simCard}>
            {/* Card header with gradient strip */}
            <LinearGradient
              colors={['#1E1A4A', Colors.primary, Colors.accent]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.simCardHeader}
            >
              <View style={styles.simCardHeaderRight}>
                <Text style={styles.simCardName}>{tmpl.name}</Text>
                {tmpl.description ? (
                  <Text style={styles.simCardDesc}>{tmpl.description}</Text>
                ) : null}
              </View>
              <Text style={styles.simCardIcon}>🏗️</Text>
            </LinearGradient>

            <View style={styles.simCardBody}>
              <View style={styles.simStats}>
                <SimStat icon="❓" label="שאלות" value={String(totalQ)} />
                <SimStat icon="⏱️" label="דקות" value={String(tmpl.timeLimitMinutes)} />
                <SimStat icon="📊" label="מעבר%" value={String(tmpl.passingScore)} />
                <SimStat icon="📋" label="חלקים" value={String(tmpl.rules.length)} />
              </View>

              <View style={styles.simRulesBox}>
                {(tmpl.smartRules ?? tmpl.rules).map((r) => {
                  const topic = topics.find(t => t.id === r.topicId);
                  const count = r.count;
                  const minD = r.minDifficulty ?? 1;
                  const maxD = r.maxDifficulty ?? 10;
                  return (
                    <View key={r.id} style={styles.simRuleRow}>
                      <Text style={styles.simRuleText}>
                        {topic?.icon} {topic?.name ?? r.topicId}
                      </Text>
                      <Text style={styles.simRuleMeta}>
                        {count} שאלות · רמה {minD}–{maxD}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {tmpl.restTimeBetweenRules && tmpl.restTimeBetweenRules > 0 ? (
                <Text style={styles.simRestNote}>
                  😴 {tmpl.restTimeBetweenRules} שניות מנוחה בין חלקים
                </Text>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (canStartSimulations) {
                    onStart(tmpl.id);
                  } else {
                    onLockedPress();
                  }
                }}
                hitSlop={10}
                style={({ pressed }) => [styles.simStartPressable, { opacity: pressed ? 0.75 : 1 }]}
              >
                <LinearGradient
                  pointerEvents="none"
                  colors={canStartSimulations ? Colors.gradients.primary : ['rgba(255,255,255,0.12)', 'rgba(255,255,255,0.07)']}
                  style={styles.simStartGrad}
                >
                  <Text style={styles.simStartText}>
                    {canStartSimulations ? 'התחל מבחן' : 'נעול לפרימיום'} - {totalQ} שאלות, {tmpl.timeLimitMinutes} דקות
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

function SimStat({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={ssStyles.wrap}>
      <Text style={ssStyles.icon}>{icon}</Text>
      <Text style={ssStyles.value}>{value}</Text>
      <Text style={ssStyles.label}>{label}</Text>
    </View>
  );
}
const ssStyles = StyleSheet.create({
  wrap: {
    direction: 'ltr',
    flex: 1,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: Radius.lg,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  icon: { fontSize: 14, marginBottom: 2 },
  value: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#F1F5F9' },
  label: { fontFamily: FontFamily.regular, fontSize: 10, color: 'rgba(255,255,255,0.45)' },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  safe: { flex: 1, backgroundColor: 'transparent' },
  scroll: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
    padding: 16,
    gap: 4,
  },

  /* ── Header row with home btn + tab switcher ── */
  headerRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    gap: 8,
    zIndex: 20,
    elevation: 20,
  },
  homeBtn: {
    direction: 'ltr',
    width: 44,
    height: 44,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeBtnText: { fontSize: 18 },

  tabBarWrap: { flex: 1, zIndex: 21 },
  tabBar: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: Radius.full,
    padding: 4,
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    zIndex: 22,
  },
  tabBtn: {
    direction: 'ltr',
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 23,
    elevation: 23,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabBtnActive: {
    backgroundColor: 'rgba(99,102,241,0.24)',
    borderColor: 'rgba(99,102,241,0.45)',
  },
  tabBtnInner: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', gap: 6 },
  tabBtnText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.55)',
    textAlign: 'center',
  },
  tabBtnTextActive: { color: '#F1F5F9', fontFamily: FontFamily.bold },
  tabCount: {
    direction: 'ltr',
    backgroundColor: Colors.primary,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tabCountText: { fontFamily: FontFamily.bold, fontSize: 10, color: '#fff' },

  /* ── Access badge row ── */
  accessRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
    marginTop: 4,
  },
  accessBadge: { borderRadius: Radius.full, paddingHorizontal: 14, paddingVertical: 8 },
  accessFree: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  accessPremium: {
    backgroundColor: 'rgba(245,158,11,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.4)',
  },
  accessBadgeText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: '#F1F5F9' },
  upgradeChip: { borderRadius: Radius.full, overflow: 'hidden' },
  upgradeChipGrad: { paddingHorizontal: 14, paddingVertical: 8 },
  upgradeChipText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: '#fff' },
  cognitiveCard: { borderRadius: Radius.lg, overflow: 'hidden', marginBottom: 14 },
  cognitiveGradient: {
    direction: 'ltr',
    minHeight: 116,
    padding: 16,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: 'rgba(34,211,238,0.28)',
  },
  cognitiveIcon: { direction: 'ltr', width: 58, height: 58, borderRadius: Radius.md, backgroundColor: 'rgba(34,211,238,0.15)', alignItems: 'center', justifyContent: 'center' },
  cognitiveIconText: { fontSize: 28 },
  cognitiveCopy: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  cognitiveTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.lg, textAlign: 'right' },
  cognitiveBody: { color: 'rgba(255,255,255,0.82)', fontFamily: FontFamily.regular, fontSize: FontSize.sm, textAlign: 'right', writingDirection: 'rtl', marginTop: 3 },
  cognitiveMeta: { color: Colors.cyan, fontFamily: FontFamily.medium, fontSize: FontSize.xs, textAlign: 'right', marginTop: 7 },
  cognitiveArrow: { color: '#fff', fontSize: 28 },

  /* ── Section label ── */
  quotaCard: {
    direction: 'ltr',
    backgroundColor: 'rgba(124,111,247,0.12)',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(124,111,247,0.3)',
    padding: 12,
    marginBottom: 12,
    alignItems: 'flex-end',
  },
  quotaCardBlocked: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderColor: 'rgba(239,68,68,0.35)',
  },
  quotaTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#F1F5F9',
    textAlign: 'right',
    marginBottom: 4,
  },
  quotaText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'right',
    lineHeight: 18,
  },

  sectionLabel: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.primaryLight,
    textAlign: 'right',
    marginBottom: 12,
    marginTop: 8,
  },

  /* ── Difficulty chips ── */
  difficultyRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    gap: 8,
    marginBottom: 8,
  },
  difficultyChip: {
    direction: 'ltr',
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: Radius.xl,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.12)',
    minHeight: 60,
    justifyContent: 'center',
  },
  difficultyChipIcon: { fontSize: 16 },
  difficultyChipLabel: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.55)',
  },

  /* ── Mode chips ── */
  modesRowOuter: { marginHorizontal: -20 },
  modesRow: { direction: 'ltr', paddingHorizontal: 20, flexDirection: 'row-reverse', gap: 10, paddingBottom: 4 },
  modeChip: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    borderRadius: Radius.full,
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 7,
  },
  modeChipInactive: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
  },
  modeChipIcon: { fontSize: 16 },
  modeChipLabel: { fontFamily: FontFamily.bold, fontSize: FontSize.sm },

  /* ── Mode detail card ── */
  modeDetailCard: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: Radius.xl,
    padding: 16,
    marginBottom: 8,
    gap: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
  },
  modeDetailIcon: { fontSize: 32 },
  modeDetailText: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  modeDetailLabel: { fontFamily: FontFamily.bold, fontSize: FontSize.base, textAlign: 'right', marginBottom: 3 },
  modeDetailDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'right',
    lineHeight: 20,
  },

  questionCountCard: {
    direction: 'ltr',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(124,111,247,0.32)',
    padding: 16,
    marginBottom: 10,
    alignItems: 'stretch',
    gap: 14,
  },
  questionCountCopy: { direction: 'ltr', alignItems: 'flex-end' },
  questionCountTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#F8FAFC', textAlign: 'right' },
  questionCountHint: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.6)', textAlign: 'right', marginTop: 3 },
  questionCountControls: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 18 },
  countButton: {
    direction: 'ltr',
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
  },
  countButtonDisabled: { opacity: 0.3 },
  countButtonText: { fontFamily: FontFamily.bold, fontSize: 26, color: '#fff', lineHeight: 30 },
  countValue: { minWidth: 54, textAlign: 'center', fontFamily: FontFamily.heading, fontSize: FontSize['2xl'], color: Colors.text },
  quickCountRow: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  quickCountChip: {
    direction: 'ltr',
    minWidth: 42,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  quickCountChipActive: { backgroundColor: 'rgba(124,111,247,0.24)', borderColor: Colors.primaryLight },
  quickCountText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.textSecondary },
  quickCountTextActive: { color: '#fff' },

  /* ── Topics grid ── */
  topicsGrid: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12, marginBottom: 8 },
  topicCard: {
    direction: 'ltr',
    width: '47%',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: Radius.xl,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.13)',
    padding: 16,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    minHeight: 130,
    position: 'relative',
    overflow: 'hidden',
  },
  topicCardLocked: { opacity: 0.45 },
  lockBadge: { position: 'absolute', top: 10, right: 10 },
  lockBadgeText: { fontSize: 16 },
  checkBadge: {
    direction: 'ltr',
    position: 'absolute',
    top: 10,
    right: 10,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBadgeText: { fontFamily: FontFamily.bold, fontSize: 11, color: '#fff' },
  topicCardIcon: { fontSize: 36, marginBottom: 8 },
  topicCardName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#F1F5F9',
    textAlign: 'right',
    marginBottom: 4,
  },
  topicCardElo: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, textAlign: 'right' },

  /* ── Limit info ── */
  limitInfo: {
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderRadius: Radius.lg,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.3)',
  },
  limitInfoText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(245,158,11,0.9)',
    textAlign: 'right',
  },

  /* ── Empty state ── */
  emptyState: { direction: 'ltr', flex: 1, alignItems: 'center', justifyContent: 'center', padding: 48, marginTop: 60 },
  emptyStateEmoji: { fontSize: 64, marginBottom: 16 },
  emptyStateTitle: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: '#F1F5F9',
    marginBottom: 8,
    textAlign: 'right',
  },
  emptyStateSub: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: 'rgba(255,255,255,0.35)',
    textAlign: 'right',
    lineHeight: 20,
  },

  /* ── Sticky start button ── */
  stickyBar: {
    direction: 'ltr',
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: 'rgba(6,9,18,0.85)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 20,
    paddingTop: 12,
    zIndex: 30,
    elevation: 30,
    alignItems: 'center',
  },
  startPressable: {
    width: '100%',
    maxWidth: 940,
  },
  startBtn: {
    direction: 'ltr',
    width: '100%',
    borderRadius: Radius.xl,
    paddingVertical: 18,
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  startBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },

  /* ── Simulations ── */
  simHeader: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'right',
    lineHeight: 22,
    marginBottom: 16,
    marginTop: 8,
  },
  simCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: Radius.xl,
    overflow: 'hidden',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
  },
  simCardHeader: {
    direction: 'ltr',
    padding: 18,
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  simCardHeaderRight: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  simCardName: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff', textAlign: 'right' },
  simCardDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'right',
    marginTop: 4,
    lineHeight: 16,
  },
  simCardIcon: { fontSize: 28 },
  simCardBody: { padding: 16 },
  simStats: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  simRulesBox: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: Radius.lg,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  simRuleRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  simRuleText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: '#F1F5F9' },
  simRuleMeta: { fontFamily: FontFamily.regular, fontSize: 10, color: 'rgba(255,255,255,0.35)' },
  simRestNote: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'right',
    marginBottom: 12,
  },
  simStartPressable: { borderRadius: Radius.xl, overflow: 'hidden' },
  simStartGrad: { direction: 'ltr', borderRadius: Radius.xl, paddingVertical: 16, alignItems: 'center' },
  simStartText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
});
