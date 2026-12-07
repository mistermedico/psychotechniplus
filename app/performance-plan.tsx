import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from "../components/HebrewText";
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Colors } from '../constants/colors';
import { FontFamily, Radius } from '../constants/theme';
import { useUserStore } from '../store/userStore';
import { useAdminStore } from '../store/adminStore';
import { AdBanner } from '../components/AdBanner';
import { createFunnelJourney, trackPremiumFunnel } from '../lib/premiumFunnel';

const GOALS = [
  { id: 'memory', icon: '🧠', title: 'זיכרון ודיוק', starter: 'זיכרון עבודה → השלמת רצפים', next: 'השלב הבא בפרימיום: זיכרון מרחבי וקשב מפוצל', tip: 'התחילו מסבב אחד בזיכרון עבודה. בחנו את הדיוק בסיום וחזרו על הסבב לפני שעוברים לאתגר הבא.' },
  { id: 'focus', icon: '🎯', title: 'ריכוז ומהירות', starter: 'סריקה חזותית → זריזות תגובה', next: 'השלב הבא בפרימיום: בקרת קשב וקשב מפוצל', tip: 'בסבב הראשון העדיפו דיוק על מהירות. נסו סבב נוסף באותו מכשיר והשוו את התוצאות שלכם.' },
  { id: 'reasoning', icon: '🧩', title: 'חשיבה ופתרון בעיות', starter: 'מבחן חשיבה א׳ → החלפת כללים', next: 'השלב הבא בפרימיום: מבחנים ב׳–ג׳, אתגר מתקדם ובניית תשובות', tip: 'סיימו מבחן התחלה וקראו את ההסברים לשאלות שבהן טעיתם. אפשר לתרגל ללא שעון ואז לנסות שוב עם זמן.' },
] as const;

export default function PerformancePlanScreen() {
  const params = useLocalSearchParams<{ area?: string; journey?: string }>();
  const journey = useRef(typeof params.journey === 'string' && /^purchase_[a-z0-9_]{6,90}$/.test(params.journey) ? params.journey : createFunnelJourney()).current;
  const area = params.area === 'reasoning' ? 'reasoning' : 'lab';
  const source = area === 'lab' ? '/cognitive-lab' : '/reasoning-tests';
  const { isPremium } = useUserStore();
  const { isAdmin } = useAdminStore();
  const [goalId, setGoalId] = useState<string>(area === 'reasoning' ? 'reasoning' : 'memory');
  const goal = GOALS.find(item => item.id === goalId) ?? GOALS[0];
  const unlocked = isPremium || isAdmin;
  const close = () => { if (router.canGoBack()) router.back(); else router.replace(source); };
  const upgrade = () => {
    trackPremiumFunnel(journey, 'upgrade_click', source);
    router.push({ pathname: '/paywall', params: { source, journey } });
  };
  return <SafeAreaView style={styles.screen}>
    <View style={styles.header}>
      <Text style={styles.headerTitle}>המסלול הבא שלכם</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="חזרה לאימונים" onPress={close} style={styles.close}><Text style={styles.closeText}>סגירה ×</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>מטרה אחת · צעד ברור קדימה</Text>
      <Text accessibilityRole="header" style={styles.title}>מה תרצו לחזק באימון הבא?</Text>
      <Text style={styles.body}>בחרו מיקוד וקבלו הצעה לתרגול. אפשר להתחיל בחינם ולחזור על אימוני ההתחלה כמה שרוצים.</Text>
      <View style={styles.goals}>
        {GOALS.map(item => <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: item.id === goalId }}
          onPress={() => setGoalId(item.id)} style={[styles.goal, item.id === goalId && styles.selected]}>
          <Text style={styles.goalText}>{item.icon} {item.title}</Text>
          <Text style={styles.choice}>{item.id === goalId ? 'נבחר' : 'בחירה'}</Text>
        </Pressable>)}
      </View>
      <View style={styles.routine}>
        <Text style={styles.eyebrow}>התחלה פתוחה לכולם</Text>
        <Text style={styles.sectionTitle}>{goal.starter}</Text>
        <Text style={styles.body}>{goal.tip}</Text>
        <Text style={styles.next}>{goal.next}</Text>
      </View>
      <Text accessibilityRole="header" style={styles.sectionTitle}>מה פתוח בכל מסלול?</Text>
      <View style={styles.comparison}>
        <View style={styles.tier}>
          <Text style={styles.sectionTitle}>חינם, עם פרסומות</Text>
          <Text style={styles.body}>• שבעה אימוני מעבדה: זיכרון עבודה, זריזות תגובה, דיוק תחת לחץ, גמישות מחשבתית, קידוד סמלים, סריקה חזותית והשלמת רצפים</Text>
          <Text style={styles.body}>• מבחן חשיבה א׳ ומבחן החלפת כללים</Text>
          <Text style={styles.body}>• שישה לוחות חיפוש חזותי במסלול ההתחלה</Text>
          <Text style={styles.body}>• תוצאות, הסברים והיסטוריית אימונים</Text>
        </View>
        <LinearGradient colors={['#242C53', '#343066']} style={styles.tier}>
          <Text style={styles.premiumLabel}>{unlocked ? 'הגישה המלאה שלכם פעילה' : 'פרימיום · כל הדרך פתוחה'}</Text>
          <Text style={styles.sectionTitle}>יותר דרכים לתרגל. בלי פרסומות.</Text>
          <Text style={styles.body}>• כל עשרת אימוני מעבדת הביצועים</Text>
          <Text style={styles.body}>• כל מבחני החשיבה והאתגרים המתקדמים</Text>
          <Text style={styles.body}>• כל סוגי החיפוש החזותי ומעבדת בניית התשובות</Text>
          <Text style={styles.body}>• תרגול ללא פרסומות בכל האפליקציה</Text>
        </LinearGradient>
      </View>
      {!unlocked && <>
        <Pressable accessibilityRole="button" onPress={upgrade} style={styles.primary}><Text style={styles.primaryText}>לפתיחת כל האימונים ללא פרסומות ←</Text></Pressable>
        <Text style={styles.note}>בחירת מסלול, מחיר ותנאי החיוב מוצגים במסך הבא. אין חיוב בלחיצה כאן.</Text>
      </>}
      <Pressable accessibilityRole="button" onPress={close} style={styles.secondary}><Text style={styles.secondaryText}>{unlocked ? 'חזרה לאימונים' : 'להמשיך באימונים החינמיים'}</Text></Pressable>
      <Text style={styles.note}>אלו כלי תרגול אישיים. הציונים אינם אבחון קשב או ציון IQ מתוקנן.</Text>
      <AdBanner isPremium={isPremium} isAdmin={isAdmin} placement="performance-plan" />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { direction: 'ltr',  flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 8 },
  headerTitle: { color: Colors.textSecondary, fontFamily: FontFamily.medium, fontSize: 15, textAlign: 'right', writingDirection: 'rtl' },
  close: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  closeText: { color: Colors.text, fontFamily: FontFamily.medium, writingDirection: 'rtl' },
  content: { padding: 22, paddingBottom: 40, gap: 18, maxWidth: 760, width: '100%', alignSelf: 'center' },
  eyebrow: { color: Colors.cyan, fontFamily: FontFamily.bold, fontSize: 13, textAlign: 'right', writingDirection: 'rtl' },
  title: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 30, lineHeight: 43, textAlign: 'right', writingDirection: 'rtl' },
  sectionTitle: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 20, lineHeight: 30, textAlign: 'right', writingDirection: 'rtl' },
  body: { color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 25, textAlign: 'right', writingDirection: 'rtl' },
  goals: { gap: 9 },
  goal: { direction: 'ltr',  minHeight: 60, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, borderRadius: Radius.md, padding: 15, flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  selected: { borderColor: Colors.cyan, backgroundColor: '#122F42' },
  goalText: { flex: 1, color: Colors.text, fontFamily: FontFamily.bold, fontSize: 16, textAlign: 'right', writingDirection: 'rtl' },
  choice: { color: Colors.cyan, fontFamily: FontFamily.medium, fontSize: 12, writingDirection: 'rtl' },
  routine: { padding: 20, borderRadius: Radius.lg, backgroundColor: '#15243C', gap: 10 },
  next: { color: '#C9C4FF', fontFamily: FontFamily.medium, fontSize: 14, lineHeight: 24, textAlign: 'right', writingDirection: 'rtl' },
  comparison: { gap: 14 },
  tier: { padding: 20, borderRadius: Radius.lg, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, gap: 12 },
  premiumLabel: { color: '#D6CFFF', fontFamily: FontFamily.bold, fontSize: 14, textAlign: 'right', writingDirection: 'rtl' },
  primary: { minHeight: 56, padding: 16, borderRadius: Radius.md, backgroundColor: Colors.primary, justifyContent: 'center' },
  primaryText: { color: '#FFF', fontFamily: FontFamily.bold, fontSize: 17, lineHeight: 27, textAlign: 'center', writingDirection: 'rtl' },
  secondary: { minHeight: 52, padding: 14, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md, justifyContent: 'center' },
  secondaryText: { color: Colors.text, fontFamily: FontFamily.medium, fontSize: 16, textAlign: 'center', writingDirection: 'rtl' },
  note: { color: Colors.textTertiary, fontFamily: FontFamily.regular, fontSize: 12, lineHeight: 21, textAlign: 'right', writingDirection: 'rtl' },
});
