import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from "./HebrewText";
import { router } from 'expo-router';
import { Colors } from '../constants/colors';
import { FontFamily, Radius } from '../constants/theme';
import type { PerformanceArea } from '../lib/performanceAccess';
import { createFunnelJourney, trackPremiumFunnel } from '../lib/premiumFunnel';

export function PerformanceAccessCard({ area, compact = false }: { area: PerformanceArea; compact?: boolean }) {
  const openPlan = () => {
    const journey = createFunnelJourney();
    const source = area === 'lab' ? '/cognitive-lab' : '/reasoning-tests';
    trackPremiumFunnel(journey, 'upgrade_click', source);
    router.push({ pathname: '/performance-plan', params: { area, journey } });
  };
  return <View style={[styles.card, compact && styles.compact]}>
    <Text style={styles.eyebrow}>מתחילים בחינם · מתקדמים בקצב שלכם</Text>
    <Text style={styles.title}>{area === 'lab' ? 'שבעה אימונים פתוחים, עוד שלוש יכולות בפרימיום' : 'מבחן חשיבה, החלפת כללים וחיפוש חזותי — בחינם'}</Text>
    {!compact && <Text style={styles.body}>אפשר לחזור על אימוני ההתחלה ללא הגבלה. בפרימיום פותחים את כל האתגרים ומתאמנים ללא פרסומות.</Text>}
    <Pressable accessibilityRole="button" onPress={openPlan} style={styles.action}>
      <Text style={styles.actionText}>בניית מסלול והשוואת האפשרויות ←</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  card: { padding: 20, borderRadius: Radius.lg, backgroundColor: '#15243C', borderWidth: 1, borderColor: '#36557B', gap: 10, width: '100%' },
  compact: { padding: 16 },
  eyebrow: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.cyan, textAlign: 'right', writingDirection: 'rtl' },
  title: { fontFamily: FontFamily.bold, fontSize: 19, color: Colors.text, lineHeight: 29, textAlign: 'right', writingDirection: 'rtl' },
  body: { fontFamily: FontFamily.regular, fontSize: 14, color: Colors.textSecondary, lineHeight: 23, textAlign: 'right', writingDirection: 'rtl' },
  action: { minHeight: 48, justifyContent: 'center', padding: 12, borderRadius: Radius.md, backgroundColor: '#293A68' },
  actionText: { fontFamily: FontFamily.bold, fontSize: 14, color: '#FFFFFF', textAlign: 'right', writingDirection: 'rtl' },
});
