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

const BENEFITS = [
  { icon: '🎯', title: 'כל מעבדת הביצועים', desc: 'עשרה אימונים, כל מבחני החשיבה והתרגולים האינטראקטיביים' },
  { icon: '✨', title: 'ללא פרסומות', desc: 'יותר מקום להתמקד בתרגול ובהתקדמות שלכם' },
  { icon: '♾️', title: 'שאלות ללא הגבלה', desc: 'גישה לכל מאגר השאלות הזמין במסגרת הפרימיום' },
  { icon: '🧠', title: 'מעקב רמה חכם', desc: 'ניתוח ביצועים לפי נושאים ורמות קושי לאורך זמן' },
  { icon: '🏆', title: 'כל הסימולציות', desc: 'סימולציות מלאות המדמות תרגול תחת זמן' },
  { icon: '⚡', title: 'אתגרים יומיים', desc: 'בונוס XP ומשימות מיוחדות מדי יום' },
  { icon: '📊', title: 'אנליטיקס מפורט', desc: 'גרפים, חוזקות, חולשות — הכל גלוי' },
  { icon: '💡', title: 'הסברים מלאים', desc: 'פתרון מפורט לכל שאלה' },
];

const PLAN_META: Record<string, { label: string; badge?: string; period: string; badgeColor: string }> = {
  weekly:   { label: 'שבועי',    period: 'לשבוע',    badgeColor: Colors.cyan,    badge: undefined },
  monthly:  { label: 'חודשי',    period: 'לחודש',    badgeColor: Colors.primary, badge: 'מתחדש מדי חודש' },
  lifetime: { label: 'לצמיתות', period: 'חד-פעמי',  badgeColor: Colors.warning, badge: 'ללא מנוי' },
};

const PREMIUM_UNLOCKS = [
  'כל אימוני המעבדה, מבחני החשיבה ובניית התשובות',
  'כל הנושאים וכל מאגר השאלות',
  'סימולציות מלאות עם טיימר וניתוח תוצאות',
  'תרגול אדפטיבי, מצב מהירות ואתגרים מתקדמים',
  'הסברים מלאים וסטטיסטיקות מפורטות',
  'ללא מודעות וללא מגבלת סשנים יומית',
];

export default function PaywallScreen() {
  const reducedMotion = useReducedMotion();
  const {
    packages, isPurchasing, isRestoring, loadError,
    fetchOfferings, purchase, restore,
  } = usePurchaseStore();
  const { isPremium, isGuest, userId } = useUserStore();
  const params = useLocalSearchParams<{ source?: string; journey?: string }>();
  const journey = useRef(typeof params.journey === 'string' && /^purchase_[a-z0-9_]{6,90}$/.test(params.journey) ? params.journey : createFunnelJourney()).current;
  const source = typeof params.source === 'string' ? params.source : undefined;
  const viewedFor = useRef('');
  const track = (stage: Parameters<typeof trackPremiumFunnel>[1], plan?: string) => trackPremiumFunnel(journey, stage, source, plan);
  useEffect(() => {
    if (!userId || isPremium || viewedFor.current === userId) return;
    viewedFor.current = userId;
    trackPremiumFunnel(journey, 'paywall_view', source);
  }, [userId, isPremium, journey, source]);
  const isNativeStore = Platform.OS === 'ios' || Platform.OS === 'android';
  const storeName = Platform.OS === 'android' ? 'Google Play' : 'App Store';
  const [selected, setSelected] = useState<string>('monthly');
  const selectedPkg: PurchasePackage | undefined = packages.find(p => p.identifier === selected) ?? packages.find(p => p.identifier === 'monthly') ?? packages[0];
  const requestAuth = (mode: 'register' | 'login') => {
    track('auth_required');
    router.push({ pathname: '/auth', params: { redirect: 'paywall', mode, journey, source: source ?? 'other' } });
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
    if (isPurchasing || purchaseStartedRef.current || !isNativeStore) return;
    if (isGuest) {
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
    if (isRestoring) return;
    track('restore_start');
    const result = await restore().catch(() => ({ isPremium: false, error: 'לא ניתן לשחזר כרגע' }));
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
            <Text style={styles.heroTitle}>פסיכוטכניPlus</Text>
            <View style={styles.heroPremiumBadge}>
              <Text style={styles.heroPremiumBadgeText}>פרימיום</Text>
            </View>
            <Text style={styles.heroSub}>כל השאלות, הסימולציות, מעבדות החשיבה והניתוחים המתקדמים — במקום אחד</Text>
          </Animated.View>

          {isGuest && (
            <Animated.View style={[styles.guestUpgradeCard, { opacity: fadeIn, transform: [{ translateY: slideUp }] }]}>
              <Text style={styles.guestUpgradeIcon}>💎</Text>
              <Text style={styles.guestUpgradeTitle}>{isNativeStore ? 'כדי לרכוש פרימיום צריך חשבון' : 'סנכרון פרימיום עם החשבון שלך'}</Text>
              <Text style={styles.guestUpgradeText}>
                {isNativeStore ? 'צור חשבון או התחבר, ואז תוכל לבחור תוכנית ולרכוש דרך החנות.' : 'ניתן ליצור חשבון חינם. רכישה חדשה מתבצעת באפליקציה, והזכאות מסתנכרנת לחשבון.'}
              </Text>

              {isNativeStore && packages.length > 0 && (
                <View style={{ width: '100%', gap: 6, marginVertical: 10 }}>
                  <Text style={[styles.unlockNote, { textAlign: 'right' }]}>מחירים מאומתים בחנות · כל התוכניות מקנות גישה לפרימיום</Text>
                  {packages.map(pkg => <Text key={pkg.identifier} style={[styles.storeNoticeText, { textAlign: 'right' }]}>{PLAN_META[pkg.identifier]?.label} · {pkg.priceString} {PLAN_META[pkg.identifier]?.period}</Text>)}
                </View>
              )}
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  requestAuth('register');
                }}
                accessibilityRole="button"
                accessibilityLabel="יצירת חשבון ורכישת פרימיום"
                style={({ pressed }) => [styles.guestPrimaryBtn, { opacity: pressed ? 0.85 : 1 }]}
              >
                <LinearGradient
                  colors={[Colors.primary, Colors.primaryDark]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.guestPrimaryGrad}
                >
                  <Text style={styles.guestPrimaryText}>{isNativeStore ? 'צור חשבון והמשך לבחירת תוכנית' : 'צור חשבון בחינם'}</Text>
                </LinearGradient>
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  requestAuth('login');
                }}
                accessibilityRole="button"
                accessibilityLabel="כבר יש לי חשבון"
                style={({ pressed }) => [styles.guestSecondaryBtn, { opacity: pressed ? 0.75 : 1 }]}
              >
                <Text style={styles.guestSecondaryText}>כבר יש לי חשבון</Text>
              </Pressable>
            </Animated.View>
          )}

          {!isGuest && (
            <>
          {/* Plans */}
          <Animated.View style={{ opacity: fadeIn, transform: [{ translateY: slideUp }] }}>
            <Text style={styles.plansTitle}>{isNativeStore ? 'בחר תוכנית' : 'איך מצטרפים לפרימיום?'}</Text>
            {isNativeStore && <Text style={[styles.unlockNote, { alignSelf: 'stretch',  textAlign: 'right', marginBottom: 12 }]}>אותה גישה מלאה · בחר את תקופת החיוב המתאימה לך. המחירים מעודכנים מהחנות.</Text>}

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

            {isNativeStore && packages.length === 0 && !loadError && (
              <ActivityIndicator color={Colors.primaryLight} style={{ marginVertical: 24 }} />
            )}

            {isNativeStore && packages.map(pkg => {
              const isSelected = pkg.identifier === selectedPkg?.identifier;
              const meta = PLAN_META[pkg.identifier] ?? PLAN_META.monthly;
              return (
                <Pressable
                  key={pkg.identifier}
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
                </Pressable>
              );
            })}
          </Animated.View>

          {isNativeStore && (
            <>
                        {/* CTA */}
                        <Pressable
                          onPress={handlePurchase}
                          disabled={isPurchasing || !selectedPkg}
                          accessibilityRole="button"
                          accessibilityLabel={selectedPkg ? `שדרג עכשיו · ${selectedPkg.priceString}` : 'שדרג עכשיו'}
                          accessibilityState={{ disabled: isPurchasing || !selectedPkg }}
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
                                  {selectedPkg
                                    ? `שדרג עכשיו · ${selectedPkg.priceString} ${PLAN_META[selectedPkg.identifier]?.period ?? ''}`
                                    : 'טוען...'}
                                </Text>
                            }
                          </LinearGradient>
                        </Pressable>

                        {/* Restore */}
                        <Pressable
                          onPress={handleRestore}
                          disabled={isRestoring}
                          accessibilityRole="button"
                          accessibilityLabel="שחזר רכישה קודמת"
                          accessibilityState={{ disabled: isRestoring }}
                          style={[styles.restoreBtn, { opacity: isRestoring ? 0.6 : 1 }]}
                        >
                          <Text style={styles.restoreBtnText}>
                            {isRestoring ? 'משחזר רכישות...' : 'שחזר רכישה קודמת'}
                          </Text>
                        </Pressable>

                        {/* Legal text */}
                        {selectedPkg?.isSubscription && (
                          <Text style={styles.legal}>
                            המנוי יחויב דרך חשבון {Platform.OS === 'android' ? 'Google Play' : 'Apple ID'} שלך.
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

          <Animated.View style={[styles.unlocksCard, { opacity: fadeIn }]}>
            <Text style={styles.unlocksTitle}>מה נפתח בפרימיום?</Text>
            {PREMIUM_UNLOCKS.map(item => (
              <View key={item} style={styles.unlockRow}>
                <Text style={styles.unlockCheck}>✓</Text>
                <Text style={styles.unlockText}>{item}</Text>
              </View>
            ))}
            <Text style={styles.unlockNote}>
              משתמש חינמי ממשיך לקבל תרגול בסיסי. פרימיום מקבל גישה מלאה ונקי ממודעות בכל מסכי האפליקציה.
            </Text>
          </Animated.View>

          {!isNativeStore && (
            <Pressable accessibilityRole="link" accessibilityLabel="פתיחת פסיכוטכני פלוס ב-App Store" style={styles.purchaseBtn}
              onPress={() => Linking.openURL('https://apps.apple.com/app/id6776568241').catch(() => Alert.alert('לא ניתן לפתוח את החנות כרגע'))}>
              <LinearGradient colors={Colors.gradients.primary} style={styles.purchaseBtnGrad}>
                <Text style={styles.purchaseBtnText}>פתיחת האפליקציה ב-App Store ←</Text>
              </LinearGradient>
            </Pressable>
          )}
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
  root: { flex: 1 },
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
    color: Colors.text, textAlign: 'right', letterSpacing: -0.5,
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
    color: Colors.textSecondary, textAlign: 'right',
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
    textAlign: 'right',
    marginBottom: 8,
  },
  guestUpgradeText: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'right',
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
  benefitTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right' },
  benefitDesc: {
    fontFamily: FontFamily.regular, fontSize: FontSize.xs,
    color: Colors.textSecondary, marginTop: 1, textAlign: 'right',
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
    textAlign: 'right',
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
    textAlign: 'right',
  },
  unlockNote: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'right',
    lineHeight: 18,
    marginTop: 10,
  },

  // Plans
  plansTitle: {
    fontFamily: FontFamily.heading, fontSize: FontSize.xl,
    color: Colors.text, textAlign: 'right', marginBottom: 12,
  },
  storeNotice: {
    direction: 'ltr',
    backgroundColor: 'rgba(124,111,247,0.12)', borderRadius: Radius.lg, padding: 14,
    borderWidth: 1, borderColor: 'rgba(124,111,247,0.28)', marginBottom: 12,
    alignItems: 'flex-end', gap: 8,
  },
  storeNoticeText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right' },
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
    paddingHorizontal: 14, paddingVertical: 16, gap: 10,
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
    color: Colors.textSecondary, textAlign: 'right',
  },
  planPeriod: {
    fontFamily: FontFamily.regular, fontSize: FontSize.xs,
    color: Colors.textTertiary, marginTop: 2, textAlign: 'right',
  },
  planPriceWrap: { direction: 'ltr', alignItems: 'flex-end', flexShrink: 1, maxWidth: 104 },
  planPrice: {
    fontFamily: FontFamily.bold, fontSize: FontSize.lg,
    color: Colors.textSecondary,
  },
  planPricePeriod: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular, fontSize: FontSize.xs,
    color: Colors.textTertiary, textAlign: 'right',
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
    color: '#fff', letterSpacing: 0.2,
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
    color: Colors.textTertiary, textAlign: 'right',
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
