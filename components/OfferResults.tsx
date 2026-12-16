import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './HebrewText';
import { supabase } from '../lib/supabase';
import { FontFamily } from '../constants/theme';

type Results = {
  variant: 'control' | 'monthly_first'; exposed: number; priced: number; selected: number;
  checkouts: number; premium: number; iq: number; restored: number; unresolved: number;
  pending: number; errors: number;
};

export function OfferResults() {
  const [rows, setRows] = useState<Results[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let current = true;
    setState('loading');
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('offer_results');
        if (error || !Array.isArray(data)) throw new Error();
        if (current) { setRows(data as Results[]); setState('ready'); }
      } catch { if (current) setState('error'); }
    })();
    return () => { current = false; };
  }, [refresh]);
  return <View style={styles.panel}>
    <Text style={styles.title}>השוואת הצעות באייפון · 30 ימים</Text>
    <Text style={styles.body}>מגרסה 1.3 סדר המסלולים משתנה בין שתי קבוצות. המחירים מגיעים מהחנות. הצפיות והבחירות נספרות לפי מסע, ורכישות מוצלחות לפי מזהה עסקה ייחודי. שחזורים נספרים בנפרד.</Text>
    {state === 'ready' && rows.map(row => <View key={row.variant} style={styles.group}>
      <Text style={styles.title}>{row.variant === 'monthly_first' ? 'הצעה חודשית ראשונה' : 'הצעה שבועית ראשונה'}</Text>
      <Text style={styles.body}>צפיות {row.exposed} · טעינת מחירים {row.priced} · בחירות {row.selected} · התחלות תשלום {row.checkouts}</Text>
      <Text style={styles.result}>פרימיום {row.premium} · מבחני חשיבה {row.iq} · שחזורים {row.restored}</Text>
      <Text style={styles.body}>ללא מזהה עסקה {row.unresolved} · דיווחי המתנה {row.pending} · שגיאות {row.errors}</Text>
    </View>)}
    {state !== 'ready' || !rows.length ? <Text style={styles.body}>{state === 'error' ? 'טעינת הדיווחים נכשלה' : state === 'loading' ? 'טוען נתונים…' : 'טרם התקבלו דיווחים לגרסה זו'}</Text> : null}
    <Text style={styles.body}>הסיכום מבוסס על דיווחי האפליקציה. עסקאות בדיקה מזוהות מוחרגות. לבדיקת הכנסות, חידושים והחזרים יש לעיין בדוחות החנות.</Text>
    <Pressable accessibilityRole="button" disabled={state === 'loading'} onPress={() => setRefresh(n => n + 1)} style={{ paddingVertical: 10 }}><Text style={styles.result}>רענון נתוני ההצעות</Text></Pressable>
  </View>;
}

const rtl = { textAlign: 'right', writingDirection: 'rtl' } as const;
const styles = StyleSheet.create({
  panel: { backgroundColor: '#152034', padding: 16, borderRadius: 18, marginTop: 14, gap: 10 },
  group: { backgroundColor: '#1E3149', borderRadius: 10, padding: 12, gap: 6 },
  title: { ...rtl, fontFamily: FontFamily.bold, color: '#FFFFFF', fontSize: 17 },
  body: { ...rtl, fontFamily: FontFamily.regular, color: '#D3DEEB', fontSize: 14, lineHeight: 22 },
  result: { ...rtl, fontFamily: FontFamily.bold, color: '#77E9CA', fontSize: 15, lineHeight: 23 },
});
