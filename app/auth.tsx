import React, { useState, useRef, useEffect } from 'react';
import { View, StyleSheet, Pressable, KeyboardAvoidingView, Platform, ActivityIndicator, Alert, ScrollView, Animated, AccessibilityInfo } from 'react-native';
import { Text, TextInput } from "../components/HebrewText";
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from '../utils/haptics';
import { supabase } from '../lib/supabase';
import { useUserStore } from '../store/userStore';
import { useAdminStore } from '../store/adminStore';
import { usePurchaseStore } from '../store/purchaseStore';
import { notifySignup } from '../lib/adminEmail';
import * as Linking from 'expo-linking';
import { Colors } from '../constants/colors';
import { FontFamily, FontSize, Radius } from '../constants/theme';
import { useReducedMotion } from '../hooks/useReducedMotion';

type AuthMode = 'login' | 'register';

// Mirrors getOAuthRedirectUrl (lib/oauth.ts) but targets the recovery screen.
function getPasswordResetRedirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/reset-password`;
  }
  return Linking.createURL('reset-password', { scheme: 'psychotechniplus' });
}

export default function AuthScreen() {
  const reducedMotion = useReducedMotion();
  const params = useLocalSearchParams<{ redirect?: string; mode?: AuthMode; journey?: string; source?: string }>();
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [error, setError] = useState('');
  const [emailPending, setEmailPending] = useState(false);

  const initialize = useUserStore(s => s.initialize);
  const continueAsGuest = useUserStore(s => s.continueAsGuest);
  const initializePurchases = usePurchaseStore(s => s.initialize);
  const setIsAdmin = useAdminStore(s => s.setIsAdmin);
  const registrationOpen = useAdminStore(s => s.appConfig.registrationOpen);
  const announcementEnabled = useAdminStore(s => s.appConfig.announcementEnabled);
  const announcementText = useAdminStore(s => s.appConfig.announcementText);
  const announcementLevel = useAdminStore(s => s.appConfig.announcementLevel);

  const nameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  const fadeIn = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(32)).current;

  useEffect(() => {
    if (reducedMotion) {
      fadeIn.setValue(1);
      slideUp.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.timing(fadeIn, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.spring(slideUp, { toValue: 0, friction: 9, tension: 70, useNativeDriver: true }),
    ]).start();
  }, [reducedMotion]);

  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error);
  }, [error]);

  useEffect(() => {
    if (params.mode === 'login' || params.mode === 'register') {
      switchMode(params.mode);
    }
  }, [params.mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const completeAuthNavigation = async (userId: string, fallback: '/(tabs)' | '/onboarding') => {
    await initializePurchases(userId).catch(() => null);
    if (params.redirect === 'iq') {
      router.replace('/iq');
      return;
    }
    if (params.redirect === 'paywall') {
      // Put the app underneath the modal paywall so closing it doesn't land
      // back on the auth screen (or nowhere).
      router.replace(fallback);
      router.push({ pathname: '/paywall', params: { journey: typeof params.journey === 'string' ? params.journey : '', source: typeof params.source === 'string' ? params.source : 'other' } });
      return;
    }
    router.replace(fallback);
  };

  const switchMode = (m: AuthMode) => {
    setMode(m);
    setError('');
    setEmailPending(false);
    setPassword('');
    setConfirmPassword('');
  };

  const translateError = (msg: string): string => {
    const m = msg.toLowerCase();
    if (m.includes('invalid login credentials') || m.includes('invalid credentials')) return 'מייל או סיסמה שגויים';
    if (m.includes('email not confirmed')) return 'עליך לאשר את כתובת המייל לפני הכניסה. בדוק את תיבת הדואר שלך.';
    if (m.includes('already registered') || m.includes('already been registered') || m.includes('user already registered')) return 'כתובת מייל זו כבר רשומה — עבור להתחברות';
    if (m.includes('password should be at least')) return 'הסיסמה חייבת להכיל לפחות 6 תווים';
    if (m.includes('unable to validate email address')) return 'כתובת מייל לא תקינה';
    if (m.includes('signup disabled')) return 'ההרשמה מושבתת זמנית';
    if (m.includes('email rate limit')) return 'יותר מדי ניסיונות — נסה שוב בעוד מספר דקות';
    return msg;
  };

  const handleSubmit = async () => {
    setError('');
    setEmailPending(false);

    if (!email.trim()) { setError('נא להזין כתובת מייל'); return; }
    if (!password) { setError('נא להזין סיסמה'); return; }

    if (mode === 'register') {
      if (!registrationOpen) {
        setError('ההרשמה דרך האפליקציה סגורה כרגע.');
        return;
      }
      if (password.length < 6) { setError('הסיסמה חייבת להכיל לפחות 6 תווים'); return; }
      if (password !== confirmPassword) { setError('הסיסמאות אינן תואמות'); return; }
    }

    setLoading(true);

    if (mode === 'login') {
      const { data, error: err } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      setLoading(false);

      if (err) {
        setError(translateError(err.message));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }

      if (!data.session || !data.user) {
        setError('שגיאת התחברות — נסה שוב');
        return;
      }

      await initialize(data.user.id);
      let adminAllowed = false;
      try {
        const adminResult = await supabase.rpc('is_app_admin');
        adminAllowed = !adminResult.error && adminResult.data === true;
      } catch {}
      setIsAdmin(adminAllowed);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const { hasCompletedOnboarding } = useUserStore.getState();
      await completeAuthNavigation(data.user.id, hasCompletedOnboarding ? '/(tabs)' : '/onboarding');

    } else {
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: { display_name: displayName.trim() || undefined },
        },
      });
      setLoading(false);

      if (err) {
        setError(translateError(err.message));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }

      if (!data.session) {
        notifySignup(data.user?.id, data.user?.email ?? email.trim().toLowerCase(), displayName.trim() || data.user?.user_metadata?.display_name);
        setEmailPending(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        return;
      }

      if (!data.user) {
        setError('שגיאת הרשמה — נסה שוב');
        return;
      }

      await initialize(data.user.id);
      notifySignup(data.user.id, data.user.email ?? email.trim().toLowerCase(), displayName.trim() || data.user.user_metadata?.display_name);
      let adminAllowed = false;
      try {
        const adminResult = await supabase.rpc('is_app_admin');
        adminAllowed = !adminResult.error && adminResult.data === true;
      } catch {}
      setIsAdmin(adminAllowed);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await completeAuthNavigation(data.user.id, '/onboarding');
    }
  };

  const handleGuestAccess = async () => {
    setError('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await continueAsGuest();
      router.replace('/(tabs)');
    } catch (guestError: any) {
      setError(guestError?.message ?? 'לא ניתן להתחיל מצב אורח כרגע.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleForgotPassword = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError('הזן כתובת מייל ואז לחץ על "שכחתי סיסמה".');
      emailRef.current?.focus();
      return;
    }
    setError('');
    setResettingPassword(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: getPasswordResetRedirectUrl(),
      });
      if (resetError) throw resetError;
      Alert.alert('קישור לאיפוס סיסמה נשלח', 'בדוק את תיבת המייל שלך ופעל לפי הקישור לאיפוס הסיסמה.');
    } catch (resetError: any) {
      setError(translateError(resetError?.message ?? 'לא ניתן לשלוח קישור לאיפוס כרגע.'));
    } finally {
      setResettingPassword(false);
    }
  };

  if (emailPending) {
    return (
      <LinearGradient colors={['#080A12', '#0D1020', '#14102A']} style={{ flex: 1 }}>
        <SafeAreaView style={styles.pendingContainer} edges={['top', 'bottom']}>
          <Animated.View style={[styles.pendingCard, { opacity: fadeIn, transform: [{ translateY: slideUp }] }]}>
            <View style={styles.pendingGlow} />
            <Text style={styles.pendingEmoji}>📧</Text>
            <Text style={styles.pendingTitle}>בדוק את המייל שלך</Text>
            <Text style={styles.pendingBody}>
              שלחנו לך קישור אישור ל-{'\n'}
              <Text style={styles.pendingEmail}>{email}</Text>
              {'\n\n'}לחץ על הקישור ואז חזור לכאן להתחברות.
            </Text>
            <Pressable
              onPress={() => { setEmailPending(false); setMode('login'); }}
              style={styles.pendingBtn}
            >
              <LinearGradient
                colors={[Colors.primary, Colors.primaryDark]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={styles.pendingBtnGrad}
              >
                <Text style={styles.pendingBtnText}>עבור להתחברות ←</Text>
              </LinearGradient>
            </Pressable>
            <Pressable
              onPress={async () => {
                setResending(true);
                try {
                  const { error: resendError } = await supabase.auth.resend({
                    type: 'signup',
                    email: email.trim().toLowerCase(),
                  });
                  if (resendError) throw resendError;
                  Alert.alert('נשלח!', 'בדוק את תיבת הדואר שלך שוב.');
                } catch {
                  // fall back: let user change email
                  setEmailPending(false);
                  setMode('register');
                } finally {
                  setResending(false);
                }
              }}
              disabled={resending}
              accessibilityRole="button"
              accessibilityLabel="שלח שוב או שנה מייל"
              style={styles.pendingBack}
            >
              <Text style={styles.pendingBackText}>{resending ? 'שולח...' : 'שלח שוב / שנה מייל'}</Text>
            </Pressable>
          </Animated.View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#080A12', '#0D1020', '#14102A']}
        style={StyleSheet.absoluteFill}
      />
      {/* Ambient orbs */}
      <View style={[styles.orb, styles.orbTop]} />
      <View style={[styles.orb, styles.orbBottom]} />

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Announcement banner */}
            {announcementEnabled && announcementText ? (
              <View style={{
                backgroundColor: announcementLevel === 'critical' ? 'rgba(239,68,68,0.15)' : announcementLevel === 'warning' ? 'rgba(245,158,11,0.15)' : 'rgba(124,111,247,0.15)',
                borderRadius: 12, padding: 14, marginBottom: 16,
                borderWidth: 1,
                borderColor: announcementLevel === 'critical' ? 'rgba(239,68,68,0.4)' : announcementLevel === 'warning' ? 'rgba(245,158,11,0.4)' : 'rgba(124,111,247,0.4)',
              }}>
                <Text style={{ fontFamily: 'Heebo_500Medium', fontSize: 14, color: announcementLevel === 'critical' ? '#EF4444' : announcementLevel === 'warning' ? '#F59E0B' : '#7C6FF7', textAlign: 'right', lineHeight: 20 }}>
                  {announcementLevel === 'critical' ? '🚨 ' : announcementLevel === 'warning' ? '⚠️ ' : 'ℹ️ '}{announcementText}
                </Text>
              </View>
            ) : null}

            {/* Logo */}
            <Animated.View style={[styles.logoSection, { opacity: fadeIn, transform: [{ translateY: slideUp }] }]}>
              <View style={styles.logoOrb}>
                <LinearGradient
                  colors={[Colors.primary, Colors.accent]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={styles.logoGrad}
                >
                  <Text style={styles.logoEmoji}>🧠</Text>
                </LinearGradient>
              </View>
              <Text style={styles.appName}>פסיכוטכניPlus</Text>
              <Text style={styles.logoSub}>תרגול חכם, מבחנים ומעקב אישי. אפשר להתחיל מיד וליצור חשבון בהמשך.</Text>
            </Animated.View>

            {params.redirect !== 'paywall' && (
              <Pressable onPress={handleGuestAccess} disabled={loading} accessibilityRole="button"
                accessibilityLabel="התחל לתרגל בחינם ללא הרשמה"
                style={({ pressed }) => [styles.guestBtn, { marginBottom: 14, backgroundColor: '#5146A1', borderColor: '#A5A0FF', opacity: loading || pressed ? 0.8 : 1 }]}>
                <Text style={[styles.guestBtnText, { color: '#fff', fontSize: 18 }]}>התחל לתרגל בחינם ←</Text>
                <Text style={[styles.guestBtnSubText, { color: '#E1E0FF', fontSize: 13, lineHeight: 19 }]}>ללא מייל, סיסמה או כרטיס אשראי</Text>
              </Pressable>
            )}
            {/* Form Card */}
            <Animated.View style={[styles.formCard, { opacity: fadeIn, transform: [{ translateY: slideUp }] }]}>
              <View style={styles.cardGlow} />

              {/* Mode tabs */}
              <View style={styles.tabs}>
                {(['login', 'register'] as AuthMode[]).map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => switchMode(m)}
                    style={[styles.tab, mode === m && styles.tabActive]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: mode === m }}
                    accessibilityLabel={m === 'login' ? 'התחברות' : 'הרשמה'}
                  >
                    {mode === m && (
                      <LinearGradient
                        colors={[Colors.primaryLighter, 'rgba(124,111,247,0.08)']}
                        style={StyleSheet.absoluteFill}
                      />
                    )}
                    <Text style={[styles.tabText, mode === m && styles.tabTextActive]}>
                      {m === 'login' ? 'התחברות' : 'הרשמה'}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Inputs */}
              {mode === 'register' && !registrationOpen ? (
                <View style={{ backgroundColor: 'rgba(239,68,68,0.15)', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: 'rgba(239,68,68,0.4)', marginTop: 16 }}>
                  <Text style={{ fontFamily: 'Heebo_700Bold', fontSize: 16, color: '#EF4444', textAlign: 'right', marginBottom: 8 }}>🚫 הרשמות סגורות</Text>
                  <Text style={{ fontFamily: 'Heebo_400Regular', fontSize: 14, color: '#94A3B8', textAlign: 'right', lineHeight: 20 }}>
                    הרשמת משתמשים חדשים אינה זמינה כרגע. פנה למנהל האפליקציה.
                  </Text>
                  <Pressable onPress={() => switchMode('login')} style={{ direction: 'ltr', marginTop: 16, backgroundColor: '#1E293B', borderRadius: 12, padding: 12, alignItems: 'center' }}>
                    <Text style={{ fontFamily: 'Heebo_500Medium', fontSize: 14, color: '#94A3B8' }}>עבור להתחברות</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.form}>
                  {mode === 'login' && (
                    <Pressable
                      onPress={handleForgotPassword}
                      disabled={resettingPassword}
                      accessibilityRole="button"
                      accessibilityLabel="שכחתי סיסמה"
                      style={{ alignSelf: 'flex-end', paddingVertical: 6, marginTop: -4, marginBottom: 6 }}
                    >
                      <Text style={{ fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.primaryLight }}>
                        {resettingPassword ? 'שולח קישור...' : 'שכחתי סיסמה'}
                      </Text>
                    </Pressable>
                  )}

                  {mode === 'register' && (
                    <TextInput
                      ref={nameRef}
                      style={styles.input}
                      value={displayName}
                      onChangeText={setDisplayName}
                      placeholder="שם מלא (אופציונלי)"
                      placeholderTextColor={Colors.textTertiary}
                      textAlign="right"
                      autoCorrect={false}
                      autoCapitalize="words"
                      textContentType="name"
                      autoComplete="name"
                      returnKeyType="next"
                      onSubmitEditing={() => emailRef.current?.focus()}
                      accessibilityLabel="שם מלא"
                    />
                  )}
                  <TextInput
                    ref={emailRef}
                    style={styles.input}
                    value={email}
                    onChangeText={v => { setEmail(v); setError(''); }}
                    placeholder="כתובת מייל"
                    placeholderTextColor={Colors.textTertiary}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    textAlign="right"
                    textContentType="emailAddress"
                    autoComplete="email"
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    accessibilityLabel="כתובת מייל"
                  />
                  <TextInput
                    ref={passwordRef}
                    style={styles.input}
                    value={password}
                    onChangeText={v => { setPassword(v); setError(''); }}
                    placeholder="סיסמה (מינימום 6 תווים)"
                    placeholderTextColor={Colors.textTertiary}
                    secureTextEntry
                    textAlign="right"
                    onSubmitEditing={mode === 'login' ? handleSubmit : () => confirmRef.current?.focus()}
                    textContentType={mode === 'login' ? 'password' : 'newPassword'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    returnKeyType={mode === 'login' ? 'go' : 'next'}
                    accessibilityLabel="סיסמה"
                  />
                  {mode === 'register' && (
                    <TextInput
                      ref={confirmRef}
                      style={styles.input}
                      value={confirmPassword}
                      onChangeText={v => { setConfirmPassword(v); setError(''); }}
                      placeholder="אימות סיסמה"
                      placeholderTextColor={Colors.textTertiary}
                      secureTextEntry
                      textAlign="right"
                      onSubmitEditing={handleSubmit}
                      textContentType="newPassword"
                      autoComplete="new-password"
                      returnKeyType="go"
                      accessibilityLabel="אימות סיסמה"
                    />
                  )}

                  {!!error && (
                    <View style={styles.errorBox}>
                      <Text style={styles.errorText}>⚠️ {error}</Text>
                    </View>
                  )}

                  <Pressable
                    onPress={handleSubmit}
                    disabled={loading}
                    accessibilityRole="button"
                    accessibilityLabel={mode === 'login' ? 'כניסה לחשבון' : 'יצירת חשבון'}
                    accessibilityState={{ disabled: loading }}
                    style={({ pressed }) => [styles.submitBtn, { transform: [{ scale: pressed ? 0.97 : 1 }], opacity: loading ? 0.85 : 1 }]}
                  >
                    <LinearGradient
                      colors={[Colors.primary, Colors.primaryDark]}
                      start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                      style={styles.submitGrad}
                    >
                      <View style={styles.submitShimmer} />
                      {loading
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={styles.submitText}>{mode === 'login' ? 'כניסה ←' : 'יצירת חשבון ←'}</Text>
                      }
                    </LinearGradient>
                  </Pressable>


                  <Text style={styles.hint}>
                    {mode === 'login'
                      ? 'חשבון דרוש רק לסנכרון, שחזור התקדמות ופרימיום'
                      : 'רק מייל וסיסמה. שם מלא נשאר אופציונלי'}
                  </Text>
                </View>
              )}

              {/* Legal */}
              <View style={styles.legalRow}>
                <Text style={styles.legalText}>בהרשמה אתה מסכים ל</Text>
                <Pressable onPress={() => router.push('/terms')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={styles.legalLink}>תנאי שימוש</Text>
                </Pressable>
                <Text style={styles.legalText}> ו</Text>
                <Pressable onPress={() => router.push('/privacy')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={styles.legalLink}>מדיניות פרטיות</Text>
                </Pressable>
              </View>
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 40,
  },

  // Orbs
  orb: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    opacity: 0.10,
    pointerEvents: 'none',
  },
  orbTop: {
    top: -60, right: -50,
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 80,
  },
  orbBottom: {
    bottom: 80, left: -80,
    backgroundColor: Colors.accent,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 80,
  },

  // Logo
  logoSection: { direction: 'ltr', alignItems: 'center', paddingTop: 20, paddingBottom: 32 },
  logoOrb: {
    marginBottom: 18,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 16,
  },
  logoGrad: {
    direction: 'ltr',
    width: 80, height: 80,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoEmoji: { fontSize: 40 },
  appName: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.heading,
    fontSize: FontSize['3xl'],
    color: Colors.text,
    textAlign: 'right',
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  logoSub: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'right',
  },

  // Card
  formCard: {
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(124,111,247,0.22)',
    borderRadius: Radius['3xl'],
    padding: 18,
    overflow: 'hidden',
    shadowColor: '#7C6FF7',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 32,
    elevation: 16,
  },
  cardGlow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(124,111,247,0.03)',
  },

  // Tabs
  tabs: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: Radius.xl,
    padding: 4,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 4,
  },
  tab: {
    direction: 'ltr',
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: Radius.lg,
    minHeight: 44,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabActive: {
    borderColor: 'rgba(124,111,247,0.40)',
  },
  tabText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.base,
    color: Colors.textTertiary,
  },
  tabTextActive: {
    color: Colors.primaryLight,
    fontFamily: FontFamily.semiBold,
  },

  // Form
  form: { gap: 12 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    color: Colors.text,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    borderRadius: Radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    minHeight: 52,
  },

  errorBox: {
    backgroundColor: Colors.dangerLight,
    borderRadius: Radius.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.dangerGlow,
  },
  errorText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: Colors.danger,
    textAlign: 'right',
  },

  submitBtn: {
    borderRadius: Radius.xl,
    overflow: 'hidden',
    marginTop: 6,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.55,
    shadowRadius: 20,
    elevation: 14,
  },
  submitGrad: {
    direction: 'ltr',
    paddingVertical: 17,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  submitShimmer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  submitText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: '#fff',
    letterSpacing: 0.3,
  },

  guestBtn: {
    direction: 'ltr',
    marginTop: 8,
    borderRadius: Radius.xl,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'flex-end',
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  guestBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: Colors.text,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  guestBtnSubText: {
    marginTop: 4,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    textAlign: 'right',
    writingDirection: 'rtl',
  },

  hint: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    textAlign: 'right',
    marginTop: 4,
  },

  // Legal
  legalRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    gap: 2,
  },
  legalText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    textAlign: 'right',
  },
  legalLink: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primaryLight,
    textDecorationLine: 'underline',
    textAlign: 'right',
  },

  // Email pending
  pendingContainer: { direction: 'ltr', flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  pendingCard: {
    direction: 'ltr',
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(124,111,247,0.22)',
    borderRadius: Radius['3xl'],
    padding: 32,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.30,
    shadowRadius: 32,
    elevation: 16,
  },
  pendingGlow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(124,111,247,0.04)',
  },
  pendingEmoji: { fontSize: 68, marginBottom: 18 },
  pendingTitle: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.heading,
    fontSize: FontSize['2xl'],
    color: Colors.text,
    marginBottom: 14,
    textAlign: 'right',
  },
  pendingBody: {
    alignSelf: 'stretch',
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.textSecondary,
    textAlign: 'right',
    lineHeight: 26,
    marginBottom: 28,
  },
  pendingEmail: { fontFamily: FontFamily.bold, color: Colors.primaryLight },
  pendingBtn: {
    width: '100%',
    borderRadius: Radius.xl,
    overflow: 'hidden',
    marginBottom: 14,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.50,
    shadowRadius: 16,
    elevation: 10,
  },
  pendingBtnGrad: { direction: 'ltr', paddingVertical: 17, alignItems: 'center' },
  pendingBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff' },
  pendingBack: { padding: 12 },
  pendingBackText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textTertiary },
});
