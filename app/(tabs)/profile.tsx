import { createFunnelJourney, trackPremiumFunnel } from '../../lib/premiumFunnel';
import React, { useRef, useState } from 'react';
import { ActionSheetIOS, Alert, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text } from "../../components/HebrewText";
import { LinearGradient } from 'expo-linear-gradient';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from '../../utils/haptics';
import { useUserStore } from '../../store/userStore';
import { useAdminStore } from '../../store/adminStore';
import { DifficultyOption, useSettingsStore } from '../../store/settingsStore';
import { Colors } from '../../constants/colors';
import { FontFamily, FontSize, Radius } from '../../constants/theme';
import { AdBanner } from '../../components/AdBanner';

interface SettingRowProps {
  icon: string;
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  isLast?: boolean;
  toggle?: boolean;
  toggleValue?: boolean;
  onToggle?: (value: boolean) => void;
  disabled?: boolean;
}

function SettingRow({ icon, label, value, onPress, danger, isLast, toggle, toggleValue, onToggle, disabled }: SettingRowProps) {
  return (
    <Pressable
      onPress={toggle || disabled ? undefined : onPress}
      accessibilityRole={toggle ? undefined : onPress && !disabled ? 'button' : undefined}
      accessibilityLabel={`${label}${value ? `, ${value}` : ''}`}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.settingRow,
        isLast && styles.settingRowLast,
        !toggle && !disabled && { opacity: pressed ? 0.72 : 1 },
        disabled && { opacity: 0.45 },
      ]}
    >
      {toggle ? (
        <Switch
          value={toggleValue}
          onValueChange={value => { Haptics.selectionAsync(); onToggle?.(value); }}
          trackColor={{ false: 'rgba(255,255,255,0.15)', true: Colors.primary }}
          thumbColor="#fff"
          ios_backgroundColor="rgba(255,255,255,0.15)"
        />
      ) : disabled ? (
        <Text style={styles.settingDisabledMark}>—</Text>
      ) : (
        <Text style={[styles.settingChevron, danger && { color: Colors.danger }]}>‹</Text>
      )}
      <View style={styles.settingLabelWrap}>
        <Text style={[styles.settingLabel, danger && { color: Colors.danger }]}>{label}</Text>
        {value ? <Text style={styles.settingValue}>{value}</Text> : null}
      </View>
      <View style={[styles.settingIconCircle, danger && styles.settingIconCircleDanger]}>
        <Text style={styles.settingIcon}>{icon}</Text>
      </View>
    </Pressable>
  );
}

const DIFFICULTY_LABELS: Record<string, string> = {
  auto: 'אוטומטי (ELO)',
  easy: 'קל',
  medium: 'בינוני',
  hard: 'קשה',
};

const FONT_SIZE_LABELS: Record<string, string> = {
  small: 'קטן',
  medium: 'בינוני',
  large: 'גדול',
};

function openProfilePremium() {
  const journey = createFunnelJourney();
  trackPremiumFunnel(journey, 'upgrade_click', '/profile');
  router.push({ pathname: '/paywall', params: { source: '/profile', journey } });
}

const ACHIEVEMENT_BADGE_DEFS = [
  { icon: '🌱', label: 'סשן ראשון', type: 'first_session' },
  { icon: '🔥', label: '7 ימים', type: 'streak_7' },
  { icon: '🌟', label: '30 ימים', type: 'streak_30' },
  { icon: '💯', label: 'ניקוד מושלם', type: 'perfect_score' },
  { icon: '⚡', label: 'מהירות', type: 'speed_master' },
  { icon: '🏆', label: 'נושא הושלם', type: 'topic_complete' },
];

export default function ProfileTab() {
  const insets = useSafeAreaInsets();
  const {
    name, level, streak,
    totalSessions, totalCorrect, totalAnswered, badges,
    getTopicLevelLabel, reset, signOut, deleteAccount, isPremium, isGuest,
  } = useUserStore();
  const email = useUserStore(state => state.email);
  const { hapticsEnabled, defaultDifficulty, questionFontSize, updateSetting } = useSettingsStore();
  const appVersion = Constants.expoConfig?.version ?? '1.0.12';
  const { isAdmin, targets } = useAdminStore();
  const [signingOut, setSigningOut] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [picker, setPicker] = useState<null | {
    title: string;
    options: Array<{ label: string; onPress: () => void }>;
  }>(null);
  const tapCount = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showAdmin = isAdmin;
  const target =
    targets.find(item => item.id === 'target_psychometric' && item.isActive !== false && !item.comingSoon) ??
    null;
  const accuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  const mainLevelLabel = getTopicLevelLabel('topic_quantitative');
  const earnedBadgeTypes = new Set(badges.map(badge => badge.badgeType));
  const achievementBadges = ACHIEVEMENT_BADGE_DEFS.map(badge => ({ ...badge, earned: earnedBadgeTypes.has(badge.type as any) }));
  const avatarEmoji = ['🧠', '🎯', '🚀', '💎', '🌟'][Math.min(Math.max(level - 1, 0), 4)];

  const webConfirm = (message: string) => Platform.OS === 'web' && typeof window !== 'undefined' && window.confirm(message);
  const webAlert = (message: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.alert(message);
      return true;
    }
    return false;
  };

  const handleVersionTap = () => {
    tapCount.current += 1;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    if (tapCount.current >= 5) {
      tapCount.current = 0;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.push('/admin');
    } else {
      tapTimer.current = setTimeout(() => { tapCount.current = 0; }, 2000);
    }
  };

  const handleSignOut = () => {
    if (signingOut) return;
    const performSignOut = async () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setSigningOut(true);
      await signOut().catch(() => null);
      router.replace('/landing');
      setSigningOut(false);
    };
    if (Platform.OS === 'web') {
      if (webConfirm('האם אתה בטוח שברצונך לצאת מהחשבון?')) performSignOut();
      return;
    }
    Alert.alert('יציאה מהחשבון', 'האם אתה בטוח שברצונך לצאת?', [
      { text: 'ביטול', style: 'cancel' },
      { text: 'יציאה', style: 'destructive', onPress: performSignOut },
    ]);
  };

  const handleDeleteAccount = () => {
    if (deletingAccount) return;
    const performDelete = async () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setDeletingAccount(true);
      const result = await deleteAccount().catch(() => ({ success: false, error: 'אירעה שגיאה. נסה שנית.' }));
      if (result.success) {
        router.replace('/landing');
        return;
      }
      setDeletingAccount(false);
      const message = result.error ?? 'לא ניתן היה למחוק את החשבון. נסה שנית או פנה לתמיכה.';
      if (!webAlert(message)) Alert.alert('שגיאה', message);
    };
    const message = 'פעולה זו תמחק את כל הנתונים שלך לצמיתות ולא ניתן לבטלה. האם אתה בטוח?';
    if (Platform.OS === 'web') {
      if (webConfirm(message)) performDelete();
      return;
    }
    Alert.alert('מחיקת חשבון לצמיתות', message, [
      { text: 'ביטול', style: 'cancel' },
      { text: 'מחק חשבון', style: 'destructive', onPress: performDelete },
    ]);
  };

  const handleReset = () => {
    const performReset = async () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      try {
        await reset();
        const successMessage = 'ההתקדמות אופסה בהצלחה. החשבון, המנוי ומגבלות השימוש נשמרו.';
        if (!webAlert(successMessage)) Alert.alert('התקדמות אופסה', successMessage);
      } catch (error: any) {
        const message = error?.message ?? 'לא ניתן היה לאפס את ההתקדמות. נסה שנית.';
        if (!webAlert(message)) Alert.alert('שגיאה', message);
      }
    };
    const message = 'האם לאפס את ההתקדמות? סשנים, XP, רמות, רצפים והישגים יימחקו. החשבון, המנוי ומגבלות השימוש יישמרו.';
    if (Platform.OS === 'web') {
      if (webConfirm(message)) performReset();
      return;
    }
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: 'איפוס התקדמות', message, options: ['ביטול', 'איפוס'], destructiveButtonIndex: 1, cancelButtonIndex: 0 },
        index => { if (index === 1) performReset(); }
      );
      return;
    }
    Alert.alert('איפוס התקדמות', message, [
      { text: 'ביטול', style: 'cancel' },
      { text: 'איפוס', style: 'destructive', onPress: performReset },
    ]);
  };

  const handleContact = () => {
    Haptics.selectionAsync();
    router.push('/support' as any);
  };

  const handleNotifications = () => {
    Haptics.selectionAsync();
    if (Platform.OS !== 'web') {
      Linking.openSettings().catch(() => null);
      return;
    }
    Alert.alert('התראות', 'לניהול התראות פתח את הגדרות הדפדפן שלך.');
  };

  const handleDifficulty = () => {
    Haptics.selectionAsync();
    const options = ['ביטול', 'אוטומטי (ELO)', 'קל', 'בינוני', 'קשה'];
    const values: DifficultyOption[] = ['auto', 'auto', 'easy', 'medium', 'hard'];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: 'רמת קושי ברירת מחדל', options, cancelButtonIndex: 0 },
        index => {
          if (index === 0) return;
          updateSetting('defaultDifficulty', values[index]);
        }
      );
      return;
    }
    setPicker({
      title: 'רמת קושי ברירת מחדל',
      options: [
        { label: 'אוטומטי (ELO)', onPress: () => updateSetting('defaultDifficulty', 'auto') },
        { label: 'קל', onPress: () => updateSetting('defaultDifficulty', 'easy') },
        { label: 'בינוני', onPress: () => updateSetting('defaultDifficulty', 'medium') },
        { label: 'קשה', onPress: () => updateSetting('defaultDifficulty', 'hard') },
      ],
    });
  };

  const handleFontSize = () => {
    Haptics.selectionAsync();
    const options = ['ביטול', 'קטן', 'בינוני', 'גדול'];
    const values = ['small', 'medium', 'large'] as const;
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: 'גודל טקסט שאלות', options, cancelButtonIndex: 0 },
        index => {
          if (index === 0) return;
          updateSetting('questionFontSize', values[index - 1]);
        }
      );
      return;
    }
    setPicker({
      title: 'גודל טקסט שאלות',
      options: [
        { label: 'קטן', onPress: () => updateSetting('questionFontSize', 'small') },
        { label: 'בינוני', onPress: () => updateSetting('questionFontSize', 'medium') },
        { label: 'גדול', onPress: () => updateSetting('questionFontSize', 'large') },
      ],
    });
  };

  return (
    <View style={styles.root}>
      <LinearGradient colors={['#080A12', '#0D1020', '#14102A']} style={StyleSheet.absoluteFill} />
      <View style={styles.orbTop} />

      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 170 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.profileHero}>
            <View style={styles.avatarWrap}>
              <LinearGradient colors={[Colors.primary, Colors.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatarGradient}>
                <Text style={styles.avatarEmoji}>{avatarEmoji}</Text>
              </LinearGradient>
              <View style={styles.levelBadge}>
                <Text style={styles.levelBadgeText}>{level}</Text>
              </View>
            </View>

            <Text style={styles.profileName}>{name || 'מתאמן'}</Text>
            <Text style={styles.profileEloTitle}>{mainLevelLabel}</Text>
            {!isGuest && email ? <Text style={styles.profileEmail}>{email}</Text> : <Text style={styles.profileEmail}>מצב אורח</Text>}

            {isPremium ? (
              <LinearGradient colors={['#D97706', '#FBBF24', '#FDE68A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.premiumPill}>
                <Text style={styles.premiumPillText}>💎 פרימיום</Text>
              </LinearGradient>
            ) : (
              <View style={styles.freePill}>
                <Text style={styles.freePillText}>⭐ חינמי</Text>
              </View>
            )}

            {isGuest ? (
              <Pressable onPress={() => router.push('/auth')} style={styles.heroSignOutBtn}>
                <Text style={styles.heroSignOutText}>התחברות / הרשמה</Text>
              </Pressable>
            ) : (
            <Pressable
              onPress={handleSignOut}
              disabled={signingOut}
              accessibilityRole="button"
              accessibilityLabel="יציאה מהחשבון"
              accessibilityState={{ disabled: signingOut, busy: signingOut }}
              style={({ pressed }) => [styles.heroSignOutBtn, pressed && !signingOut && { opacity: 0.78 }, signingOut && { opacity: 0.5 }]}
            >
              <Text style={styles.heroSignOutText}>{signingOut ? 'יוצא...' : 'יציאה מהחשבון'}</Text>
            </Pressable>
            )}

            <View style={styles.heroStats}>
              {[
                { val: String(totalAnswered), lbl: 'שאלות' },
                { val: `${accuracy}%`, lbl: 'דיוק' },
                { val: `${streak}🔥`, lbl: 'רצף' },
                { val: String(totalSessions), lbl: 'סשנים' },
              ].map((stat, index, arr) => (
                <React.Fragment key={stat.lbl}>
                  <View style={styles.heroStat}>
                    <Text style={styles.heroStatVal}>{stat.val}</Text>
                    <Text style={styles.heroStatLbl}>{stat.lbl}</Text>
                  </View>
                  {index < arr.length - 1 && <View style={styles.heroStatDivider} />}
                </React.Fragment>
              ))}
            </View>
          </View>

          {showAdmin && (
            <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); router.push('/admin'); }} style={({ pressed }) => [styles.adminCard, { opacity: pressed ? 0.82 : 1 }]}>
              <LinearGradient colors={[Colors.primaryLighter, 'rgba(124,111,247,0.08)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.adminCardGrad}>
                <Text style={styles.adminChevron}>‹</Text>
                <View style={styles.adminCardText}>
                  <Text style={styles.adminCardTitle}>פאנל ניהול</Text>
                  <Text style={styles.adminCardSub}>גישה מלאה לניהול המערכת</Text>
                </View>
                <View style={styles.adminBadgeWrap}>
                  <Text style={styles.adminBadge}>מנהל</Text>
                </View>
              </LinearGradient>
            </Pressable>
          )}

          <SectionTitle tag="ACHIEVEMENTS" title="הישגים" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgesScroll} directionalLockEnabled style={styles.badgesScrollOuter}>
            {achievementBadges.map((badge, index) => (
              <View key={`${badge.type}-${index}`} style={styles.achievementBadge}>
                <View style={[styles.achievementIconWrap, badge.earned ? styles.achievementIconEarned : styles.achievementIconLocked]}>
                  <Text style={[styles.achievementIcon, !badge.earned && { opacity: 0.4 }]}>{badge.icon}</Text>
                </View>
                <Text style={[styles.achievementLabel, !badge.earned && { color: Colors.textTertiary }]}>{badge.label}</Text>
                {!badge.earned && <Text style={styles.achievementLock}>🔒</Text>}
              </View>
            ))}
          </ScrollView>

          <SectionTitle tag="TRACK" title="המסלול שלי" />
          <View style={styles.targetRow} accessibilityRole="summary">
            <View style={styles.targetInfo}>
              <Text style={styles.targetName}>{target?.name ?? 'פסיכוטכני כללי'}</Text>
              <Text style={styles.targetDesc} numberOfLines={2}>
                {target?.description ?? 'כל התרגול, הסימולציות וההתקדמות מרוכזים במסלול פסיכוטכני כללי.'}
              </Text>
            </View>
            <View style={styles.targetIconCircle}>
              <Text style={styles.targetIcon}>{target?.icon ?? '🎯'}</Text>
            </View>
          </View>

          <SectionTitle tag="SETTINGS" title="הגדרות" />
          <View style={styles.settingsCard}>
            <SettingRow icon="🔔" label="התראות" value="הגדרות מכשיר" onPress={handleNotifications} />
            <SettingRow icon="🌙" label="מצב תצוגה" value="כהה" disabled />
            <SettingRow icon="📊" label="קושי ברירת מחדל" value={DIFFICULTY_LABELS[defaultDifficulty]} onPress={handleDifficulty} />
            <SettingRow icon="🔡" label="גודל טקסט שאלות" value={FONT_SIZE_LABELS[questionFontSize]} onPress={handleFontSize} />
            <SettingRow icon="🔊" label="רטט והפטיקה" toggle toggleValue={hapticsEnabled} onToggle={value => updateSetting('hapticsEnabled', value)} isLast={!showAdmin} />
            {showAdmin && (
              <SettingRow icon="🖥️" label="הגדרות תצוגה מתקדמות" onPress={() => { Haptics.selectionAsync(); router.push('/admin/display-settings'); }} isLast />
            )}
          </View>

          <SectionTitle tag="ACCOUNT" title="חשבון" />
          <View style={styles.settingsCard}>
            <SettingRow icon="📈" label="ההתקדמות וההיסטוריה שלי" onPress={() => { Haptics.selectionAsync(); router.push('/(tabs)/progress'); }} />
            <SettingRow icon="💬" label="צור קשר ותמיכה" onPress={handleContact} />
            <SettingRow icon="🔒" label="מדיניות פרטיות" onPress={() => { Haptics.selectionAsync(); router.push('/privacy'); }} />
            <SettingRow icon="📄" label="תנאי שימוש" onPress={() => { Haptics.selectionAsync(); router.push('/terms'); }} isLast />
          </View>

          <SectionTitle tag="DANGER ZONE" title="פעולות חשבון" danger />
          <View style={styles.settingsCard}>
            {!isGuest && <SettingRow icon="🚪" label={signingOut ? 'יוצא...' : 'יציאה מהחשבון'} onPress={handleSignOut} danger disabled={signingOut} />}
            <SettingRow icon="🧹" label="איפוס התקדמות" onPress={handleReset} danger isLast={isGuest} />
            {!isGuest && <SettingRow icon="⛔" label={deletingAccount ? 'מוחק חשבון...' : 'מחיקת חשבון לצמיתות'} onPress={handleDeleteAccount} danger disabled={deletingAccount} isLast />}
          </View>

          {!isPremium && (
            <Pressable style={({ pressed }) => [styles.premiumBanner, { opacity: pressed ? 0.82 : 1 }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); openProfilePremium(); }}>
              <LinearGradient colors={['#92400E', '#D97706', '#FBBF24']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.premiumBannerGrad}>
                <Text style={styles.premiumBannerChevron}>‹</Text>
                <View style={styles.premiumBannerText}>
                  <Text style={styles.premiumBannerTitle}>שדרג לפרימיום 💎</Text>
                  <Text style={styles.premiumBannerSub}>כל הנושאים, סימולציות, תרגול מתקדם ודוחות ביצועים</Text>
                </View>
                <Text style={styles.premiumBannerEmoji}>👑</Text>
              </LinearGradient>
            </Pressable>
          )}

          <AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="profile" />

          <Pressable onPress={handleVersionTap} style={styles.versionWrap}>
            <Text style={styles.version}>PsychoTechniPlus v{appVersion}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
      <Modal visible={!!picker} transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <Pressable style={styles.pickerBackdrop} onPress={() => setPicker(null)}>
          <Pressable style={styles.pickerCard} onPress={() => {}}>
            <Text style={styles.pickerTitle}>{picker?.title}</Text>
            {picker?.options.map(option => (
              <Pressable
                key={option.label}
                onPress={() => {
                  option.onPress();
                  setPicker(null);
                }}
                style={({ pressed }) => [styles.pickerOption, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.pickerOptionText}>{option.label}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setPicker(null)} style={styles.pickerCancel}>
              <Text style={styles.pickerCancelText}>ביטול</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function SectionTitle({ tag, title, danger }: { tag: string; title: string; danger?: boolean }) {
  return (
    <View style={styles.sectionHeaderRow}>
      <Text style={styles.sectionTag}>{tag}</Text>
      <Text style={[styles.sectionTitle, danger && { color: Colors.danger }]}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pickerBackdrop: { direction: 'ltr', flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  pickerCard: { width: '100%', maxWidth: 420, backgroundColor: '#111827', borderRadius: 20, borderWidth: 1, borderColor: Colors.border, padding: 16 },
  pickerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.text, textAlign: 'right', marginBottom: 10 },
  pickerOption: { paddingVertical: 13, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: Colors.border },
  pickerOptionText: { fontFamily: FontFamily.medium, fontSize: FontSize.base, color: Colors.text, textAlign: 'right' },
  pickerCancel: { direction: 'ltr', marginTop: 10, paddingVertical: 12, alignItems: 'center' },
  pickerCancelText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.textSecondary },
  safe: { flex: 1 },
  scroll: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
  },
  orbTop: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: Colors.primary,
    opacity: 0.08,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 80,
    pointerEvents: 'none',
  },
  profileHero: {
    direction: 'ltr',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 24,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    marginBottom: 4,
  },
  avatarWrap: { position: 'relative', marginBottom: 14 },
  avatarGradient: {
    direction: 'ltr',
    width: 90,
    height: 90,
    borderRadius: 45,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(124,111,247,0.40)',
  },
  avatarEmoji: { fontSize: 40 },
  levelBadge: {
    direction: 'ltr',
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    minWidth: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.background,
  },
  levelBadgeText: { fontFamily: FontFamily.bold, color: '#fff', fontSize: FontSize.xs },
  profileName: { alignSelf: 'stretch',  fontFamily: FontFamily.heading, fontSize: FontSize['2xl'], color: Colors.text, textAlign: 'right' },
  profileEloTitle: { alignSelf: 'stretch',  fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.primary, textAlign: 'right', marginTop: 4 },
  profileEmail: { alignSelf: 'stretch', fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary, textAlign: 'right', marginTop: 3 },
  premiumPill: { borderRadius: Radius.full, paddingHorizontal: 14, paddingVertical: 7, marginTop: 12 },
  premiumPillText: { fontFamily: FontFamily.bold, color: '#111827', fontSize: FontSize.sm },
  freePill: {
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginTop: 12,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  freePillText: { fontFamily: FontFamily.bold, color: Colors.textSecondary, fontSize: FontSize.sm },
  heroSignOutBtn: {
    direction: 'ltr',
    marginTop: 12,
    paddingHorizontal: 18,
    minHeight: 44,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSignOutText: { fontFamily: FontFamily.medium, color: Colors.textSecondary, fontSize: FontSize.sm },
  heroStats: {
    direction: 'ltr',
    marginTop: 18,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 12,
    paddingHorizontal: 10,
    width: '100%',
  },
  heroStat: { direction: 'ltr', flex: 1, alignItems: 'center' },
  heroStatVal: { fontFamily: FontFamily.heading, fontSize: FontSize.lg, color: Colors.text },
  heroStatLbl: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary, marginTop: 2 },
  heroStatDivider: { width: 1, height: 34, backgroundColor: Colors.border },
  adminCard: { marginHorizontal: 16, marginTop: 14, borderRadius: Radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: Colors.primary + '40' },
  adminCardGrad: { direction: 'ltr', minHeight: 70, padding: 14, flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  adminChevron: { fontSize: 28, color: Colors.primary },
  adminCardText: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  adminCardTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.text, textAlign: 'right' },
  adminCardSub: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right', marginTop: 3 },
  adminBadgeWrap: { backgroundColor: Colors.primary, borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 6 },
  adminBadge: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: '#fff' },
  sectionHeaderRow: { direction: 'ltr', flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: 20, marginTop: 22, marginBottom: 10 },
  sectionTag: { fontFamily: FontFamily.bold, fontSize: 10, color: Colors.textTertiary, letterSpacing: 0 },
  sectionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.text, textAlign: 'right' },
  badgesScrollOuter: { flexGrow: 0 },
  badgesScroll: { direction: 'ltr', flexDirection: 'row-reverse', gap: 12, paddingHorizontal: 16 },
  achievementBadge: {
    direction: 'ltr',
    width: 94,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    minHeight: 118,
  },
  achievementIconWrap: { direction: 'ltr', width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  achievementIconEarned: { backgroundColor: Colors.primaryLighter },
  achievementIconLocked: { backgroundColor: Colors.surfaceSecondary },
  achievementIcon: { fontSize: 24 },
  achievementLabel: { alignSelf: 'stretch',  fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.text, textAlign: 'right' },
  achievementLock: { fontSize: 13, marginTop: 4, opacity: 0.6 },
  targetRow: {
    direction: 'ltr',
    marginHorizontal: 16,
    minHeight: 78,
    borderRadius: Radius.xl,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 12,
  },
  targetInfo: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  targetName: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.text, textAlign: 'right' },
  targetDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right', marginTop: 3 },
  targetIconCircle: { direction: 'ltr', width: 46, height: 46, borderRadius: 23, backgroundColor: Colors.primaryLighter, alignItems: 'center', justifyContent: 'center' },
  targetIcon: { fontSize: 24 },
  settingsCard: {
    marginHorizontal: 16,
    borderRadius: Radius.xl,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  settingRow: {
    direction: 'ltr',
    minHeight: 62,
    paddingHorizontal: 14,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  settingRowLast: { borderBottomWidth: 0 },
  settingDisabledMark: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.base,
    color: Colors.textTertiary,
    minWidth: 20,
    textAlign: 'center',
  },
  settingChevron: { fontSize: 25, color: Colors.textTertiary },
  settingLabelWrap: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  settingLabel: { fontFamily: FontFamily.medium, fontSize: FontSize.base, color: Colors.text, textAlign: 'right' },
  settingValue: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary, textAlign: 'right', marginTop: 2 },
  settingIconCircle: { direction: 'ltr', width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceSecondary },
  settingIconCircleDanger: { backgroundColor: Colors.danger + '18' },
  settingIcon: { fontSize: 19 },
  premiumBanner: { marginHorizontal: 16, marginTop: 22, borderRadius: Radius.xl, overflow: 'hidden' },
  premiumBannerGrad: { direction: 'ltr', minHeight: 82, padding: 15, flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  premiumBannerChevron: { fontSize: 28, color: '#fff' },
  premiumBannerText: { direction: 'ltr', flex: 1, alignItems: 'flex-end' },
  premiumBannerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff', textAlign: 'right' },
  premiumBannerSub: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.84)', textAlign: 'right', marginTop: 3 },
  premiumBannerEmoji: { fontSize: 30 },
  versionWrap: { direction: 'ltr', alignItems: 'center', justifyContent: 'center', minHeight: 48, paddingVertical: 12 },
  version: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary },
});
