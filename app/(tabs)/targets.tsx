import React, { useState, useRef, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Animated, RefreshControl, Platform } from 'react-native';
import { Text } from "../../components/HebrewText";
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from '../../utils/haptics';
import { TargetCard } from '../../components/TargetCard';
import { ProgressBar } from '../../components/ProgressBar';
import { Colors } from '../../constants/colors';
import { FontFamily, FontSize, Radius, Shadow } from '../../constants/theme';
import { useUserStore } from '../../store/userStore';
import { useAdminStore } from '../../store/adminStore';
import { AdBanner } from '../../components/AdBanner';
import { LEVEL_LABELS } from '../../utils/adaptive';
import { canAccessTopic } from '../../lib/accessControl';
import { visiblePracticeTopics } from '../../utils/topicVisibility';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const BOTTOM_TAB_CLEARANCE = 170;
const PRIMARY_TARGET_ID = 'target_psychometric';

// Animated topics container that springs in when a target is expanded
function AnimatedTopicsContainer({
  visible,
  children,
  reducedMotion,
}: {
  visible: boolean;
  children: React.ReactNode;
  reducedMotion: boolean;
}) {
  const translateY = useRef(new Animated.Value(visible ? 0 : 20)).current;
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const [shouldRender, setShouldRender] = useState(visible);

  useEffect(() => {
    if (reducedMotion) {
      setShouldRender(visible);
      translateY.setValue(0);
      opacity.setValue(visible ? 1 : 0);
      return;
    }

    if (visible) {
      setShouldRender(true);
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true,
          tension: 160,
          friction: 14,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 20,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setShouldRender(false);
        // Reset for next open after animation completes
        translateY.setValue(20);
      });
    }
  }, [visible, reducedMotion]);

  if (!shouldRender) return null;

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

export default function TargetsTab() {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [selectedId, setSelectedId] = useState<string | null>(PRIMARY_TARGET_ID);
  const [refreshing, setRefreshing] = useState(false);
  const { getTopicAccuracy, getTopicLevel, totalSessions, isPremium } = useUserStore();
  const { premiumConfig, targets, topics: allTopics, loadPublicData, isAdmin } = useAdminStore();

  const visibleTargets = targets.filter(
    t => t.id === PRIMARY_TARGET_ID && t.isActive !== false && !t.comingSoon
  );
  const selected = visibleTargets.find(t => t.id === selectedId);
  const selectedTopics = selected ? visiblePracticeTopics(allTopics.filter(t => t.targetId === selected.id)) : [];

  const handleTargetPress = (id: string, comingSoon: boolean) => {
    if (comingSoon) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedId(id);
  };

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await loadPublicData(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
    <SafeAreaView style={styles.safe} edges={['top']}>
      <LinearGradient
        colors={Colors.gradients.primary}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <Text style={styles.heroTitle}>פסיכוטכני כללי</Text>
        <Text style={styles.heroSubtitle}>בחר נושא לחיזוק, תרגל בקצב שלך ועקוב אחרי השליטה בכל מיומנות</Text>
        <View style={styles.heroBadge}>
          <Text style={styles.heroBadgeText}>🏆 {totalSessions} סשנים</Text>
        </View>
      </LinearGradient>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + BOTTOM_TAB_CLEARANCE }]}
        showsVerticalScrollIndicator={false}
        bounces={Platform.OS === 'ios'}
        decelerationRate={Platform.OS === 'ios' ? 'normal' : 'fast'}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={Colors.primary}
          />
        }
      >
        <AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="practice" />
        {visibleTargets.map(target => {
          const topics = visiblePracticeTopics(allTopics.filter(t => t.targetId === target.id));
          const accuracies = topics.map(t => getTopicAccuracy(t.id));
          const avgAccuracy = accuracies.length > 0
            ? accuracies.reduce((s, a) => s + a, 0) / accuracies.length
            : 0;
          const progress = avgAccuracy;
          const progressPct = Math.round(progress * 100);
          const isExpanded = selectedId === target.id;

          return (
            <View key={target.id}>
              {/* TargetCard with coming-soon overlay */}
              <View style={styles.cardWrapper}>
                <TargetCard
                  target={target}
                  progress={progress}
                  sessionsCount={totalSessions}
                  onPress={() => handleTargetPress(target.id, !!target.comingSoon)}
                />
                {/* Progress percentage badge */}
                <View style={styles.progressPctBadge}>
                  <Text style={styles.progressPctText}>{progressPct}%</Text>
                </View>
                {/* Coming-soon overlay */}
                {target.comingSoon && (
                  <View style={styles.comingSoonOverlay}>
                    <View style={styles.comingSoonBadge}>
                      <Text style={styles.comingSoonText}>בקרוב</Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Expanded topics section — animates in with spring */}
              <AnimatedTopicsContainer visible={isExpanded && !target.comingSoon} reducedMotion={reducedMotion}>
                <View style={styles.topicsContainer}>
                  <Text style={styles.topicsTitle}>הנושאים שלך</Text>

                  {selectedTopics.length === 0 ? (
                    <Text style={styles.emptyTopics}>אין נושאים זמינים</Text>
                  ) : (
                    selectedTopics.map((topic, index) => {
                      const topicAccuracy = getTopicAccuracy(topic.id);
                      const topicLevel = getTopicLevel(topic.id);
                      const topicPct = Math.round(topicAccuracy * 100);
                      const isLast = index === selectedTopics.length - 1;
                      const isLocked = !canAccessTopic(topic, isPremium, premiumConfig);

                      return (
                        <View
                          key={topic.id}
                          style={[
                            styles.topicRow,
                            isLocked && styles.topicLocked,
                            isLast && styles.topicRowLast,
                          ]}
                        >
                          {/* Right side: icon + name + accuracy */}
                          <View style={styles.topicInfo}>
                            <Text style={styles.topicIcon}>{topic.icon}</Text>
                            <View style={styles.topicTextBlock}>
                              <Text style={styles.topicName}>{topic.name}</Text>
                              <Text style={styles.topicElo}>
                                {LEVEL_LABELS[topicLevel]}
                              </Text>
                              <View style={styles.topicProgressRow}>
                                <View style={styles.topicProgressWrap}>
                                  <ProgressBar
                                    progress={topicAccuracy}
                                    color={topic.color}
                                    height={4}
                                  />
                                </View>
                                <Text style={[styles.topicProgressPct, { color: topic.color }]}>
                                  {topicAccuracy > 0 ? `${topicPct}%` : '—'}
                                </Text>
                              </View>
                            </View>
                          </View>

                          {/* Left side: "תרגל ←" chip or 💎 lock */}
                          {isLocked ? (
                            <Text style={styles.lockIcon}>💎</Text>
                          ) : (
                            <Pressable
                              style={({ pressed }) => [
                                styles.practiceChip,
                                { borderColor: topic.color, backgroundColor: topic.color + '18' },
                                pressed && { opacity: 0.75, transform: [{ scale: 0.96 }] },
                              ]}
                              onPress={() => {
                                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                router.push({
                                  pathname: '/practice-session',
                                  params: {
                                    topicId: topic.id,
                                    targetId: target.id,
                                    mode: 'practice',
                                  },
                                });
                              }}
                            >
                              <Text style={[styles.practiceChipText, { color: topic.color }]}>
                                תרגל ←
                              </Text>
                            </Pressable>
                          )}
                        </View>
                      );
                    })
                  )}

                </View>
              </AnimatedTopicsContainer>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: 'transparent' },
  hero: {
    width: '92%',
    maxWidth: 948,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
  },
  heroTitle: {
    fontFamily: FontFamily.heading,
    fontSize: FontSize['3xl'],
    color: '#fff',
    textAlign: 'right',
    fontWeight: 'bold',
  },
  heroSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'right',
    marginTop: 4,
  },
  heroBadge: {
    alignSelf: 'flex-end',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 10,
  },
  heroBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#fff',
  },
  scroll: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
    padding: 16,
    gap: 12,
  },

  // Wrapper for TargetCard + overlays
  cardWrapper: {
    position: 'relative',
  },

  // Progress percentage badge — top-right corner (RTL: visually top-right)
  progressPctBadge: {
    position: 'absolute',
    top: 14,
    right: 14,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    zIndex: 2,
  },
  progressPctText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#fff',
  },

  // Coming-soon overlay covers the entire card
  comingSoonOverlay: {
    direction: 'ltr',
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8,10,18,0.72)',
    borderRadius: Radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    zIndex: 10,
  },
  comingSoonBadge: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.lg,
    paddingHorizontal: 18,
    paddingVertical: 8,
    ...Shadow.primary,
  },
  comingSoonText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: '#fff',
  },

  // Expanded topics container
  topicsContainer: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: Radius.xl,
    padding: 18,
    marginTop: 4,
    ...Shadow.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    borderTopWidth: 3,
    borderTopColor: Colors.primary,
  },
  topicsTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: Colors.text,
    textAlign: 'right',
    marginBottom: 12,
  },
  emptyTopics: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textTertiary,
    textAlign: 'right',
    paddingVertical: 16,
  },

  // Topic row: right side = info, left side = chip
  topicRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 12,
  },
  topicRowLast: {
    borderBottomWidth: 0,
  },
  topicLocked: { opacity: 0.5 },

  // Right side: icon + text block
  topicInfo: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  topicIcon: { fontSize: 24 },
  topicTextBlock: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  topicName: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.base,
    color: Colors.text,
    textAlign: 'right',
  },
  topicElo: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    textAlign: 'right',
    marginTop: 2,
  },
  topicProgressRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  topicProgressWrap: { flex: 1 },
  topicProgressPct: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    minWidth: 32,
    textAlign: 'right',
  },

  lockIcon: { fontSize: 18 },

  // "תרגל ←" chip button
  practiceChip: {
    direction: 'ltr',
    borderWidth: 1.5,
    borderRadius: Radius.xl,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    minHeight: 44,
    minWidth: 72,
  },
  practiceChipText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },

});
