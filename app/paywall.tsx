import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, ScrollView, Pressable, ActivityIndicator, Alert, Animated, Platform, Linking } from 'react-native';
import { Text } from "../components/HebrewText";
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useRootNavigationState, useLocalSearchParams } from 'expo-router';
import * as Haptics from '../utils/haptics';
import { usePurchaseStore } from '../store/purchaseStore';
import { useUserStore } from '../store/userStore';
import { PurchasePackage } from '../lib/purchases';
import { Colors } from '../constants/colors';
import { FontFamily, FontSize, Radius } from '../constants/theme';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { createFunnelJourney, trackPremiumFunnel } from '../lib/premiumFunnel';
import { useOfferExperiment } from '../lib/offerExperiment';
import { IntroOffer } from '../components/IntroOffer';
import { normalizePurchaseReturn } from '../components/purchaseReturn';

const BENEFITS = [
  { icon: '🎯', title: 'יותר אפשרויות לתרגל', desc: 'כל רמות הקושי, הסימולציות ותרגול מעבר למכסה החינמית' },
  { icon: '🧠', title: 'כל התחומים במקום אחד', desc: 'מבחני IQ, אימוני המעבדה ומבחני החשיבה כלולים' },
  { icon: '✨', title: 'זמן להתמקד', desc: 'ללא פרסומות, עם פתרונות ומעקב אחר התרגול שלך' },
];

const PLAN_META: Record<string, { label: string; badge?: string; period: string; badgeColor: string }> = {
  weekly:   { label: 'שבועי',    period: 'לשבוע',    badgeColor: Colors.cyan,    badge: undefined },
  monthly:  { label: 'חודשי',    period: 'לחודש',    badgeColor: Colors.primary, badge: 'מתחדש מדי חודש' },
  lifetime: { label: 'לצמיתות', period: 'חד-פעמי',  badgeColor: Colors.warning, badge: 'ללא מנוי' },
};



export default function PaywallScreen() {
  const reducedMotion = useReducedMotion();
  const {
    packages, isPurchasing, isRestoring, loadError,
    fetchOfferings, purchase, restore,
  } = usePurchaseStore();
  const { isPremium, isGuest, userId, totalAnswered, totalSessions, topicPerformance } = useUserStore();
  const params = useLocalSearchParams<{ source?: string; journey?: string; plan?: string; topicId?: string; reason?: string; returned?: string }>();
  const journey = useRef(typeof params.journey === 'string' && /^purchase_[a-z0-9_]{6,90}$/.test(params.journey) ? params.journey : createFunnelJourney()).current;
  const source = typeof params.source === 'string' ? params.source : undefined;
  const intent = normalizePurchaseReturn({ ...params, redirect: 'paywall' });
  const { variant, ready } = useOfferExperiment();
  const viewedFor = useRef('');
  const track = (stage: Parameters<typeof trackPremiumFunnel>[1], plan?: string) => trackPremiumFunnel(journey, stage, source, plan);
  useEffect(() => {
    const audience = isGuest || !userId ? 'guest' : userId;
    if (isPremium || viewedFor.current === audience) return;
    viewedFor.current = audience;
    trackPremiumFunnel(journey, 'paywall_view', source);
    if (params.returned === '1') trackPremiumFunnel(journey, 'auth_return', source, intent?.plan);
  }, [userId, isGuest, isPremium, journey, source, params.returned, intent?.plan]);
  const isNativeStore = Platform.OS === 'ios' || Platform.OS === 'android';
  const storeName = Platform.OS === 'android' ? 'Google Play' : 'App Store';
  const [selected, setSelected] = useState<string | null>(intent?.plan || null);
  const defaultPlan = variant === 'monthly_first' ? 'monthly' : 'weekly';
  const order = defaultPlan === 'monthly' ? ['monthly', 'weekly', 'lifetime'] : ['weekly', 'monthly', 'lifetime'];
  const orderedPackages = [...packages].sort((a, b) => order.indexOf(a.identifier) - order.indexOf(b.identifier));
  const selectedPkg: PurchasePackage | undefined = ready ? packages.find(p => p.identifier === (selected || defaultPlan)) ?? orderedPackages[0] : undefined;
  const needsAuth = isGuest || !userId;
  const priceState = useRef('');
  useEffect(() => {
    const state = packages.length ? 'prices_ready' : loadError ? 'prices_failed' : '';
    if (isNativeStore && ready && state && priceState.current !== state) { priceState.current = state; trackPremiumFunnel(journey, state, source); }
  }, [packages.length, loadError, isNativeStore, ready, journey, source]);
  const requestAuth = (mode: 'register' | 'login') => {
    track('auth_required', selectedPkg?.identifier);
    router.push({ pathname: '/auth', params: { redirect: 'paywall', mode, journey, source: source ?? 'other', plan: selectedPkg?.identifier || '', topicId: intent?.topicId || '', reason: intent?.reason || '' } });
  };

  const fadeIn = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(28)).current;

  useEffect(() => {
    if (reducedMotion) {
      fadeIn.setValue(1);
      slideUp.setValue(0);
    } else {
      Animated.parallel([
        Animated.timing(fadeIn, { toValue: 1, duration: 500, useNativeDriver: Platform.OS !== 'web' }),
        Animated.spring(slideUp, { toValue: 0, friction: 9, tension: 70, useNativeDriver: Platform.OS !== 'web' }),
      ]).start();
    }

    if (isNativeStore && packages.length === 0) {
      fetchOfferings().catch(() => null);
    }
  }, [isGuest, isNativeStore, reducedMotion]); // eslint-disable-line react-hooks/exhaustive-deps

  // Single idempotent close: the premium effect and the success alerts can
  // both fire, and a second router.back() would pop the screen underneath.
  const closedRef = useRef(false);
  const close = () => {
    if (closedRef.current) return;
    closedRef.current = true;
    if (!isPremium && !isPurchasing) track('paywall_close');
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  // Already premium — close paywall
  // (wait for the root navigator: navigating before it mounts throws on web)
  const rootNavigationKey = useRootNavigationState()?.key;
  useEffect(() => {
    if (!rootNavigationKey || !isPremium) return;
    const timer = setTimeout(close, 0);
    return () => clearTimeout(timer);
  }, [isPremium, rootNavigationKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const purchaseStartedRef = useRef(false);
  const handlePurchase = async () => {
    if (isPurchasing || isRestoring || purchaseStartedRef.current || !isNativeStore) return;
    const currentUser = useUserStore.getState();
    if (currentUser.isPremium) return;
    if (currentUser.isGuest || !currentUser.userId) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      requestAuth('register');
      return;
    }

    const pkg = selectedPkg;
    if (!pkg) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    track('plan_select', pkg.identifier);
    track('checkout_start', pkg.identifier);
    purchaseStartedRef.current = true;
    const result = await purchase(pkg).catch(() => ({ success: false, cancelled: false, error: 'הרכישה לא הושלמה. נסה שנית.' })).finally(() => { purchaseStartedRef.current = false; });

    if (useUserStore.getState().userId !== currentUser.userId || useUserStore.getState().isGuest) return;
    if (result.cancelled) { track('checkout_cancel', pkg.identifier); return; }

    if (result.success) {
      track('checkout_success', pkg.identifier);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        '🎉 ברוך הבא לפרימיום!',
        'גישה מלאה הופעלה בהצלחה. תודה שהצטרפת!',
        [{ text: 'בוא נתחיל ←', onPress: close }],
      );
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      track('checkout_error', pkg.identifier);
      Alert.alert('שגיאה ברכישה', result.error ?? 'הרכישה לא הושלמה. נסה שנית.');
    }
  };

  const handleRestore = async () => {
    Haptics.selectionAsync();
    if (isRestoring || isPurchasing || purchaseStartedRef.current) return;
    const currentUser = useUserStore.getState();
    if (currentUser.isGuest || !currentUser.userId) { requestAuth('login'); return; }
    purchaseStartedRef.current = true;
    track('restore_start');
    const result = await restore().catch(() => ({ isPremium: false, error: 'לא ניתן לשחזר כרגע' })).finally(() => { purchaseStartedRef.current = false; });
    if (useUserStore.getState().userId !== currentUser.userId || useUserStore.getState().isGuest) return;
    if ('cancelled' in result && result.cancelled) return;
    if (result.isPremium) {
      track('restore_success');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('✅ שוחזר', 'המנוי שלך שוחזר בהצלחה', [{ text: 'המשך', onPress: close }]);
    } else if (result.error) {
      track('restore_error');
      Alert.alert('שגיאה', result.error);
    } else {
      Alert.alert('לא נמצא מנוי', 'לא נמצאו רכישות קודמות לשחזור עבור חשבון זה.');
    }
  };

  const topicNames: Record<string, string> = { topic_quantitative: 'חשיבה כמותית', topic_verbal: 'חשיבה מילולית', topic_logic: 'חשיבה לוגית', topic_spatial: 'צורות ומרחב' };
  const history = Object.entries(topicPerformance).filter(([id, p]) => topicNames[id] && p.history.length >= 5)
    .map(([id, p]) => ({ id, total: p.history.length, correct: p.history.filter(a => a.isCorrect).length }));
  const focus = history.find(p => p.id === intent?.topicId) ?? history.sort((a, b) => a.correct / a.total - b.correct / b.total)[0];
  const personalMessage = focus
    ? `בתרגול שלך ב${topicNames[focus.id]} נענו נכון ${focus.correct} מתוך ${focus.total} שאלות שנשמרו. אפשר להמשיך לתרגל את התחום ולחזור על הפתרונות בקצב שלך.`
    : source === '/iq' ? 'כל מבחני ה־IQ, יחד עם יתר תחומי התרגול, כלולים בפרימיום. אפשר גם לרכוש תחום IQ בודד במסך המבחנים.'
    : 'כל תחומי התרגול, הסימולציות ואימוני החשיבה במקום אחד. אפשר להרחיב כשמתאים לך ולהמשיך גם בתרגול החינמי.';

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#0F0C24', '#1A1040', '#0E0B2A']}
        style={StyleSheet.absoluteFill}
      />
      {/* Glow orbs */}
      <View style={styles.orbLeft} />
      <View style={styles.orbRight} />

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Close button */}
          <Pressable
            onPress={close}
            style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.7 : 1 }]}
            accessibilityLabel="סגור"
            accessibilityRole="button"
          >
            <Text style={styles.closeBtnText}>✕</Text>
          </Pressable>

          {/* Hero */}
          <Animated.View style={[styles.hero, { opacity: fadeIn, transform: [{ translateY: slideUp }] }]}>
            <View style={styles.crownWrap}>
              <LinearGradient
                colors={[Colors.warning, '#F59E0B']}
                style={styles.crownGrad}
              >
                <Text style={styles.crownEmoji}>👑</Text>
              </LinearGradient>
            </View>
            <Text accessibilityRole="header" style={styles.heroTitle}>הצעד הבא בתרגול שלך</Text>
            <View style={styles.heroPremiumBadge}>
              <Text style={styles.heroPremiumBadgeText}>פרימיום</Text>
            </View>
            <Text style={styles.heroSub}>{personalMessage}</Text>
            {totalAnswered > 0 && <Text style={styles.progressNote}>{totalAnswered === 1 ? 'שאלה אחת נענתה' : `${totalAnswered} שאלות נענו`}{totalSessions === 1 ? ' · אימון אחד הושלם' : totalSessions > 1 ? ` · ${totalSessions} אימונים הושלמו` : ''}</Text>}
          </Animated.View>

          {params.returned === '1' && !needsAuth && <Text accessibilityLiveRegion="polite" style={styles.unlockNote}>החשבון מוכן והתוכנית שבחרת נשמרה. הרכישה דורשת אישור נפרד בחנות.</Text>}
          {/* Plans */}
          <Animated.View style={{ opacity: fadeIn, transform: [{ translateY: slideUp }] }}>
            <Text style={styles.plansTitle}>{isNativeStore ? 'בחר תוכנית' : 'איך מצטרפים לפרימיום?'}</Text>
            {isNativeStore && <Text style={[styles.unlockNote, { alignSelf: 'stretch',  textAlign: 'right', writingDirection: 'rtl', marginBottom: 12 }]}>אותה גישה מלאה · בחר את תקופת החיוב המתאימה לך. המחירים מעודכנים מהחנות.</Text>}

            {!isNativeStore && (
              <View style={styles.storeNotice}>
                <Text style={styles.storeNoticeText}>
                  רכישה חדשה מתבצעת באפליקציית iPhone/Android דרך החנות. אם כבר רכשת פרימיום באפליקציה, הגישה תסתנכרן לחשבון הזה אוטומטית.
                </Text>
              </View>
            )}
            {isNativeStore && loadError && packages.length === 0 && (
              <View style={styles.storeNotice}>
                <Text style={styles.storeNoticeText}>לא הצלחנו לטעון כרגע מחירים מאומתים מ-{storeName}. אפשר לנסות שוב.</Text>
                <Pressable onPress={() => fetchOfferings().catch(() => null)} style={styles.retryBtn}>
                  <Text style={styles.retryBtnText}>נסה שוב</Text>
                </Pressable>
              </View>
            )}
            {isNativeStore && loadError && packages.length > 0 && (
              <View style={styles.storeNotice}>
                <Text style={styles.storeNoticeText}>המחירים יוצגו ויאושרו דרך {storeName} לפני כל חיוב.</Text>
                <Pressable onPress={() => fetchOfferings().catch(() => null)} style={styles.retryBtn}>
                  <Text style={styles.retryBtnText}>רענן מחירים</Text>
                </Pressable>
              </View>
            )}

            {isNativeStore && (!ready || (packages.length === 0 && !loadError)) && (
              <ActivityIndicator color={Colors.primaryLight} style={{ marginVertical: 24 }} />
            )}

            {isNativeStore && ready && orderedPackages.map(pkg => {
              const isSelected = pkg.identifier === selectedPkg?.identifier;
              const meta = PLAN_META[pkg.identifier] ?? PLAN_META.monthly;
              return (
                <Pressable
                  key={pkg.identifier}
                  disabled={isPurchasing || isRestoring}
                  onPress={() => { setSelected(pkg.identifier); track('plan_select', pkg.identifier); Haptics.selectionAsync(); }}
                  style={({ pressed }) => [
                    styles.planCard,
                    isSelected && styles.planCardSelected,
                    { opacity: pressed ? 0.88 : 1 },
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={`${meta.label} · ${pkg.priceString} ${meta.period}`}
                >
                  {isSelected && (
                    <LinearGradient
                      colors={['rgba(124,111,247,0.18)', 'rgba(124,111,247,0.06)']}
                      style={StyleSheet.absoluteFill}
                    />
                  )}
                  {meta.badge && (
                    <View style={[styles.planBadge, { backgroundColor: meta.badgeColor }]}>
                      <Text style={styles.planBadgeText}>{meta.badge}</Text>
                    </View>
                  )}
                  <View style={styles.planCardInner}>
                    {/* Radio */}
                    <View style={[styles.radio, isSelected && styles.radioActive]}>
                      {isSelected && <View style={styles.radioDot} />}
                    </View>
                    {/* Info */}
                    <View style={styles.planInfo}>
                      <Text style={[styles.planName, isSelected && { color: Colors.text }]}>{meta.label}</Text>
                      <Text style={styles.planPeriod}>
                        {pkg.isSubscription ? 'מתחדש אוטומטית' : 'תשלום חד-פעמי · לא מתחדש'}
                      </Text>
                    </View>
                    {/* Price */}
                    <View style={styles.planPriceWrap}>
                      <Text style={[styles.planPrice, isSelected && { color: Colors.primaryLight }]}>
                        {pkg.priceString}
                      </Text>
                      <Text style={styles.planPricePeriod}>{meta.period}</Text>
                    </View>
                  </View>
                  <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}><IntroOffer plan={pkg.identifier} /></View>
                </Pressable>
              );
            })}
          </Animated.View>

          {isNativeStore && (
            <>
                        {/* CTA */}
                        <Pressable
                          onPress={handlePurchase}
                          disabled={isPurchasing || isRestoring || !selectedPkg}
                          accessibilityRole="button"
                          accessibilityLabel={needsAuth ? 'יצירת חשבון והמשך לתוכנית שבחרתי' : selectedPkg ? `המשך לרכישה · ${selectedPkg.priceString}` : 'טוען מחירים'}
                          accessibilityState={{ disabled: isPurchasing || isRestoring || !selectedPkg }}
                          style={({ pressed }) => [
                            styles.purchaseBtn,
                            { transform: [{ scale: pressed ? 0.97 : 1 }], opacity: !selectedPkg ? 0.6 : 1 },
                          ]}
                        >
                          <LinearGradient
                            colors={[Colors.primary, Colors.primaryDark]}
                            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                            style={styles.purchaseBtnGrad}
                          >
                            <View style={styles.purchaseBtnShimmer} />
                            {isPurchasing
                              ? <ActivityIndicator color="#fff" />
                              : <Text style={styles.purchaseBtnText}>
                                  {needsAuth ? 'יצירת חשבון והמשך לתוכנית שבחרתי' : selectedPkg
                                    ? `המשך לרכישה · ${selectedPkg.priceString} ${PLAN_META[selectedPkg.identifier]?.period ?? ''}`
                                    : 'טוען...'}
                                </Text>
                            }
                          </LinearGradient>
                        </Pressable>

                        {needsAuth && <>
                          <Text style={styles.unlockNote}>יצירת החשבון חינמית. חוזרים לתוכנית שבחרת לאחר ההרשמה; חיוב יתבצע רק באישור נפרד בחנות.</Text>
                          <Pressable onPress={() => requestAuth('login')} accessibilityRole="button" style={styles.restoreBtn}><Text style={styles.guestSecondaryText}>כבר יש לי חשבון</Text></Pressable>
                        </>}
                        {/* Restore */}
                        <Pressable
                          onPress={handleRestore}
                          disabled={isRestoring || isPurchasing}
                          accessibilityRole="button"
                          accessibilityLabel="שחזר רכישה קודמת"
                          accessibilityState={{ disabled: isRestoring }}
                          style={[styles.restoreBtn, { opacity: isRestoring ? 0.6 : 1 }]}
                        >
                          <Text style={styles.restoreBtnText}>
                            {isRestoring ? 'משחזר רכישות...' : 'שחזר רכישה קודמת'}
                          </Text>
                        </Pressable>

                        <Text style={styles.legal}>לשחזור יש להיכנס לחשבון האפליקציה שבו רכשת, עם אותו חשבון חנות. אין צורך לרכוש שוב.</Text>
                        {/* Legal text */}
                        {selectedPkg?.isSubscription && (
                          <Text style={styles.legal}>
                            המנוי מתחדש אוטומטית במחיר ובתקופה המוצגים, אלא אם מבטלים לפני מועד החידוש. התשלום מתבצע דרך חשבון {Platform.OS === 'android' ? 'Google Play' : 'Apple ID'} שלך.
                            החידוש האוטומטי והביטול מנוהלים דרך הגדרות המנויים של {storeName}.
                          </Text>
                        )}
                        {selectedPkg && !selectedPkg.isSubscription && (
                          <Text style={styles.legal}>
                            רכישה חד-פעמית · לא מתחדשת · גישה לצמיתות לכל התכנים הנוכחיים.
                          </Text>
                        )}
                          </>
                        )}


          {/* Benefits */}
          <Animated.View style={[styles.benefitsCard, { opacity: fadeIn }]}>
            <View style={styles.cardGlow} />
            {BENEFITS.map((b, i) => (
              <View key={b.title} style={[styles.benefitRow, i < BENEFITS.length - 1 && styles.benefitBorder]}>
                <Text style={styles.benefitCheck}>✓</Text>
                <View style={styles.benefitInfo}>
                  <Text style={styles.benefitTitle}>{b.title}</Text>
                  <Text style={styles.benefitDesc}>{b.desc}</Text>
                </View>
                <Text style={styles.benefitIcon}>{b.icon}</Text>
              </View>
            ))}
          </Animated.View>

          {!isNativeStore && (
            <Pressable accessibilityRole="link" accessibilityLabel="פתיחת פסיכוטכני פלוס ב-App Store" style={styles.purchaseBtn}
              onPress={() => Linking.openURL('https://apps.apple.com/app/id6776568241').catch(() => Alert.alert('לא ניתן לפתוח את החנות כרגע'))}>
              <LinearGradient colors={Colors.gradients.primary} style={styles.purchaseBtnGrad}>
                <Text style={styles.purchaseBtnText}>פתיחת האפליקציה ב-App Store ←</Text>
              </LinearGradient>
            </Pressable>
          )}
          <Pressable onPress={close} accessibilityRole="button" style={styles.restoreBtn}><Text style={styles.guestSecondaryText}>אפשר להמשיך בתרגול החינמי</Text></Pressable>
          {/* Legal links */}
          <View style={styles.legalLinks}>
            <Pressable
              onPress={() => router.push('/privacy')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="link"
              accessibilityLabel="מדיניות פרטיות"
            >
              <Text style={styles.legalLink}>מדיניות פרטיות</Text>
            </Pressable>
            <Text style={styles.legalSep}> · </Text>
            <Pressable
              onPress={() => router.push('/terms')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="link"
              accessibilityLabel="תנאי שימוש"
            >
              <Text style={styles.legalLink}>תנאי שימוש</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, direction: 'ltr' },
  progressNote: { alignSelf: 'stretch', color: '#A6E8D8', fontFamily: FontFamily.medium, fontSize: 14, lineHeight: 23, textAlign: 'right', writingDirection: 'rtl' },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingBottom: 40,
  },

  orbLeft: {
    position: 'absolute', bottom: 80, left: -60,
    width: 220, height: 220, borderRadius: 110,
    backgroundColor: Colors.primary, opacity: 0.12,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1, shadowRadius: 80, pointerEvents: 'none',
  },
  orbRight: {
    position: 'absolute', top: 100, right: -60,
    width: 180, height: 180, borderRadius: 90,
    backgroundColor: Colors.accent, opacity: 0.10,
    shadowColor: Colors.accent, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1, shadowRadius: 60, pointerEvents: 'none',
  },

  closeBtn: {
    direction: 'ltr',
    alignSelf: 'flex-end', width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center',
    marginTop: 12, marginBottom: 4,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  closeBtnText: { color: Colors.textSecondary, fontSize: 16, fontFamily: FontFamily.bold },

  // Hero
  hero: { direction: 'ltr', alignItems: 'center', paddingVertical: 20, gap: 10 },
  crownWrap: {
    shadowColor: Colors.warning, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.55, shadowRadius: 18, elevation: 12,
  },
  crownGrad: {
    direction: 'ltr',
    width: 72, height: 72, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
  },
  crownEmoji: { fontSize: 36 },
  heroTitle: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.heading, fontSize: FontSize['3xl'],
    color: Colors.text, textAlign: 'right', writingDirection: 'rtl', letterSpacing: -0.5,
  },
  heroPremiumBadge: {
    backgroundColor: Colors.warning, borderRadius: Radius.full,
    paddingHorizontal: 20, paddingVertical: 6,
  },
  heroPremiumBadgeText: {
    fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#1C1917',
  },
  heroSub: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular, fontSize: FontSize.sm,
    color: Colors.textSecondary, textAlign: 'right', writingDirection: 'rtl',
  },

  guestUpgradeCard: {
    direction: 'ltr',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: Radius['2xl'],
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.30)',
    padding: 20,
    marginBottom: 18,
    alignItems: 'center',
  },
  guestUpgradeIcon: {
    fontSize: 34,
    marginBottom: 8,
  },
  guestUpgradeTitle: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: Colors.text,
    textAlign: 'right', writingDirection: 'rtl',
    marginBottom: 8,
  },
  guestUpgradeText: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'right', writingDirection: 'rtl',
    lineHeight: 21,
    marginBottom: 16,
  },
  guestPrimaryBtn: {
    width: '100%',
    borderRadius: Radius.xl,
    overflow: 'hidden',
    marginBottom: 10,
  },
  guestPrimaryGrad: {
    direction: 'ltr',
    paddingVertical: 15,
    alignItems: 'center',
  },
  guestPrimaryText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: '#fff',
  },
  guestSecondaryBtn: {
    direction: 'ltr',
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  guestSecondaryText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: Colors.primaryLight,
    textDecorationLine: 'underline',
  },

  // Benefits
  benefitsCard: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: Radius['2xl'],
    borderWidth: 1, borderColor: 'rgba(124,111,247,0.20)',
    marginBottom: 22, overflow: 'hidden',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18, shadowRadius: 16, elevation: 6,
  },
  cardGlow: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(124,111,247,0.03)' },
  benefitRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 13, gap: 12,
  },
  benefitBorder: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  benefitIcon: { fontSize: 22, width: 28, textAlign: 'center' },
  benefitInfo: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  benefitTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right', writingDirection: 'rtl' },
  benefitDesc: {
    fontFamily: FontFamily.regular, fontSize: FontSize.xs,
    color: Colors.textSecondary, marginTop: 1, textAlign: 'right', writingDirection: 'rtl',
  },
  benefitCheck: {
    fontFamily: FontFamily.bold, fontSize: FontSize.sm,
    color: Colors.success, width: 20, textAlign: 'center',
  },
  unlocksCard: {
    direction: 'ltr',
    backgroundColor: 'rgba(16,185,129,0.09)',
    borderRadius: Radius['2xl'],
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.26)',
    padding: 16,
    marginBottom: 22,
    alignItems: 'flex-end',
  },
  unlocksTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: Colors.text,
    textAlign: 'right', writingDirection: 'rtl',
    marginBottom: 10,
  },
  unlockRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 5,
  },
  unlockCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.success,
    color: '#fff',
    textAlign: 'center',
    fontFamily: FontFamily.bold,
    lineHeight: 22,
  },
  unlockText: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: Colors.text,
    textAlign: 'right', writingDirection: 'rtl',
  },
  unlockNote: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'right', writingDirection: 'rtl',
    lineHeight: 18,
    marginTop: 10,
  },

  // Plans
  plansTitle: {
    fontFamily: FontFamily.heading, fontSize: FontSize.xl,
    color: Colors.text, textAlign: 'right', writingDirection: 'rtl', marginBottom: 12,
  },
  storeNotice: {
    direction: 'ltr',
    backgroundColor: 'rgba(124,111,247,0.12)', borderRadius: Radius.lg, padding: 14,
    borderWidth: 1, borderColor: 'rgba(124,111,247,0.28)', marginBottom: 12,
    alignItems: 'flex-end', gap: 8,
  },
  storeNoticeText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right', writingDirection: 'rtl' },
  retryBtn: { backgroundColor: 'rgba(124,111,247,0.16)', borderRadius: Radius.lg, paddingHorizontal: 14, paddingVertical: 6 },
  retryBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primaryLight },

  planCard: {
    borderRadius: Radius.xl, borderWidth: 1.5, borderColor: Colors.border,
    backgroundColor: Colors.surface, marginBottom: 10,
    overflow: 'hidden', position: 'relative',
  },
  planCardSelected: {
    borderColor: Colors.primaryLight,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  planBadge: {
    position: 'absolute', top: -1, right: 16, zIndex: 10,
    borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 4,
    borderTopLeftRadius: 0, borderTopRightRadius: 0,
  },
  planBadgeText: { fontFamily: FontFamily.bold, fontSize: 11, color: '#fff' },
  planCardInner: {
    direction: 'ltr',
    flexDirection: 'row-reverse', alignItems: 'center',
    paddingHorizontal: 14, paddingTop: 30, paddingBottom: 16, gap: 10,
  },
  radio: {
    direction: 'ltr',
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: Colors.border,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  radioActive: { borderColor: Colors.primaryLight },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primaryLight },
  planInfo: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  planName: {
    fontFamily: FontFamily.bold, fontSize: FontSize.base,
    color: Colors.textSecondary, textAlign: 'right', writingDirection: 'rtl',
  },
  planPeriod: {
    fontFamily: FontFamily.regular, fontSize: FontSize.xs,
    color: Colors.textTertiary, marginTop: 2, textAlign: 'right', writingDirection: 'rtl',
  },
  planPriceWrap: { direction: 'ltr', alignItems: 'flex-end', flexShrink: 1, maxWidth: 104 },
  planPrice: {
    fontFamily: FontFamily.bold, fontSize: FontSize.lg,
    color: Colors.textSecondary,
  },
  planPricePeriod: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular, fontSize: FontSize.xs,
    color: Colors.textTertiary, textAlign: 'right', writingDirection: 'rtl',
  },

  // CTA
  purchaseBtn: {
    borderRadius: Radius.xl, overflow: 'hidden', marginTop: 10,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.55, shadowRadius: 22, elevation: 14,
  },
  purchaseBtnGrad: {
    direction: 'ltr',
    paddingVertical: 18, alignItems: 'center', overflow: 'hidden',
  },
  purchaseBtnShimmer: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(255,255,255,0.08)' },
  purchaseBtnText: {
    fontFamily: FontFamily.bold, fontSize: FontSize.lg,
    color: '#fff', letterSpacing: 0.2, textAlign: 'right', writingDirection: 'rtl', alignSelf: 'stretch', paddingHorizontal: 16,
  },

  restoreBtn: {
    direction: 'ltr',
    alignItems: 'center', paddingVertical: 16,
    minHeight: 44, justifyContent: 'center',
  },
  restoreBtnText: {
    fontFamily: FontFamily.medium, fontSize: FontSize.sm,
    color: Colors.textTertiary, textDecorationLine: 'underline',
  },
  nativePaywallBtn: {
    direction: 'ltr',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.primaryLight,
    borderRadius: Radius.lg,
    paddingVertical: 12,
    marginBottom: 10,
    backgroundColor: 'rgba(124,111,247,0.12)',
  },
  nativePaywallBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.primaryLight,
  },
  customerCenterBtn: {
    direction: 'ltr',
    alignItems: 'center',
    paddingVertical: 10,
    marginBottom: 12,
  },
  customerCenterBtnText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    textDecorationLine: 'underline',
  },

  legal: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular, fontSize: 11,
    color: Colors.textTertiary, textAlign: 'right', writingDirection: 'rtl',
    lineHeight: 17, paddingHorizontal: 8, marginBottom: 12,
  },
  legalLinks: {
    direction: 'ltr',
    flexDirection: 'row-reverse', justifyContent: 'center',
    alignItems: 'center', marginBottom: 8, gap: 4,
  },
  legalLink: {
    fontFamily: FontFamily.medium, fontSize: 11,
    color: Colors.primaryLight, textDecorationLine: 'underline',
  },
  legalSep: {
    fontFamily: FontFamily.regular, fontSize: 11,
    color: Colors.textTertiary,
  },
});
