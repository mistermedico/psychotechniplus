import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Question } from '../../data/types';
import { Colors } from '../../constants/colors';
import { FontFamily, Radius } from '../../constants/theme';
import { ensureSpatialVisualAssets } from '../../utils/spatialVisualAssets';
import {
  VISUAL_QA_WIDTHS, VISUAL_QA_CHECKS, auditVisualQuestion, emptyVisualQaChecks,
  isVisualQaCurrent, requiresVisualQa, visualQuestionFingerprint, visualAssetDigestsMatch, visualQaSha256,
} from '../../utils/visualQuestionQa';
import type { VisualQaAssetDigest, VisualQaRecord } from '../../utils/visualQuestionQa';
import { loadVisualQuestionReview, reopenVisualQuestionReview, saveVisualQuestionReview } from '../../lib/visualQuestionQa';
import { captureVisualQuestionAssets } from '../../lib/visualQuestionAssets';
import { QuestionCard } from '../QuestionCard';
import { QuestionImage } from '../QuestionImage';

type LoadStatus = 'loading' | 'loaded' | 'error';

export function VisualQuestionQaPanel({ question, canSaveReview = true, onReviewChange }: {
  question: Question; canSaveReview?: boolean; onReviewChange?: () => void | Promise<void>;
}) {
  const prepared = useMemo(() => ensureSpatialVisualAssets(question), [question]);
  const fingerprint = useMemo(() => visualQuestionFingerprint(prepared), [prepared]);
  const [width, setWidth] = useState<number>(320);
  const [widths, setWidths] = useState<number[]>([]);
  const [checks, setChecks] = useState(emptyVisualQaChecks);
  const [record, setRecord] = useState<VisualQaRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [snapshot, setSnapshot] = useState<{ sourceFingerprint: string; question: Question; digests: VisualQaAssetDigest[] } | null>(null);
  const currentSnapshot = snapshot?.sourceFingerprint === fingerprint ? snapshot : null;
  const issues = useMemo(() => [...new Set([
    ...auditVisualQuestion(prepared),
    ...(currentSnapshot ? auditVisualQuestion(currentSnapshot.question) : []),
  ])], [prepared, currentSnapshot]);
  const snapshotHash = currentSnapshot ? visualQaSha256(JSON.stringify(currentSnapshot.digests)) : 'loading';
  const frameKey = `${fingerprint}:${width}:${snapshotHash}`;
  const activeFrame = useRef(frameKey);
  activeFrame.current = frameKey;
  const [renderedFrame, setRenderedFrame] = useState('');
  const [assetState, setAssetState] = useState<{ frame: string; statuses: Record<string, LoadStatus> }>({ frame: '', statuses: {} });
  const statuses = assetState.frame === frameKey ? assetState.statuses : {};
  const frameRendered = renderedFrame === frameKey;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const current = isVisualQaCurrent(prepared, record) && !!currentSnapshot && visualAssetDigestsMatch(record!.assetDigests, currentSnapshot.digests);
  const hasVisual = requiresVisualQa(prepared);

  useEffect(() => {
    let active = true;
    setWidths([]); setChecks(emptyVisualQaChecks()); setRecord(null); setError(null); setSnapshot(null);
    if (!hasVisual) { setLoading(false); return; }
    setLoading(true);
    Promise.all([
      canSaveReview ? loadVisualQuestionReview(prepared.id) : Promise.resolve(null),
      captureVisualQuestionAssets(prepared),
    ]).then(([saved, captured]) => {
      if (!active) return;
      setRecord(saved);
      setSnapshot({ sourceFingerprint: fingerprint, ...captured });
      if (isVisualQaCurrent(prepared, saved) && visualAssetDigestsMatch(saved!.assetDigests, captured.digests)) {
        setWidths(saved!.widths); setChecks(saved!.checks);
      }
    }).catch(e => { if (active) setError(e?.message ?? 'לא ניתן לטעון את הבדיקה.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [prepared.id, fingerprint, canSaveReview, hasVisual, reload]);

  useEffect(() => {
    setSelectedId(null); setShowExplanation(false);
  }, [fingerprint, width]);

  const onImageStatusChange = useCallback((key: string, status: LoadStatus) => {
    if (activeFrame.current !== frameKey) return;
    setAssetState(previous => {
      const last = previous.frame === frameKey ? previous.statuses : {};
      return last[key] === status ? previous : { frame: frameKey, statuses: { ...last, [key]: status } };
    });
  }, [frameKey]);
  const onExplanationStatus = useCallback((status: LoadStatus) => onImageStatusChange('explanation', status), [onImageStatusChange]);
  const expectedAssets = useMemo(() => [
    ...(prepared.mediaUrl && prepared.mediaType === 'image' ? ['question'] : []),
    ...prepared.options.filter(o => o.imageUrl).map(o => `option:${o.id}`),
    ...(prepared.explanationImageUrl ? ['explanation'] : []),
  ], [prepared]);
  const assetsLoaded = expectedAssets.every(key => statuses[key] === 'loaded');
  const loadedAssetsCount = expectedAssets.filter(key => statuses[key] === 'loaded').length;
  const assetError = expectedAssets.some(key => statuses[key] === 'error');
  const complete = VISUAL_QA_WIDTHS.every(w => widths.includes(w)) && VISUAL_QA_CHECKS.every(c => checks[c.id]);
  // Unsaved drafts can be inspected and checked locally. Only persistence needs
  // a saved question ID; preview-only mode must not disable the width checklist.
  const canAttest = !!currentSnapshot && !loading && !saving && !error && !current && frameRendered && assetsLoaded && issues.length === 0;
  const canPersist = canSaveReview && canAttest && complete;

  const save = async () => {
    if (!canPersist) return;
    setSaving(true); setError(null);
    try {
      const saved = await saveVisualQuestionReview(prepared, { widths, checks, platform: Platform.OS, assetDigests: currentSnapshot!.digests });
      setRecord(saved);
      await onReviewChange?.();
    } catch (e: any) {
      setError(e?.message ?? 'הבדיקה לא נשמרה.');
    } finally { setSaving(false); }
  };

  const reopen = async () => {
    if (!record || saving) return;
    setSaving(true); setError(null);
    try {
      await reopenVisualQuestionReview(prepared.id, record);
      setRecord(null); setWidths([]); setChecks(emptyVisualQaChecks());
      await onReviewChange?.();
    } catch (e: any) { setError(e?.message ?? 'לא ניתן לפתוח את הבדיקה מחדש.'); }
    finally { setSaving(false); }
  };

  if (!hasVisual) return null;
  return (
    <View style={styles.panel} testID="visual-question-qa">
      <Text accessibilityRole="header" style={styles.title}>בקרת איורים במובייל</Text>
      <Text style={styles.body}>
        בדוק את אותה תצוגת שאלה שמופיעה בתרגול. עבור על כל רוחב, פתח את האיורים להגדלה ובדוק ידנית את הסעיפים. שינוי בשאלה או באיורים מחייב בדיקה מחדש.
      </Text>
      <Text style={styles.note}>הדמיית הרוחב אינה בדיקת מכשיר אמיתי. בדיקת קורא מסך, גודל טקסט ומגע נעשית גם במכשיר שבו התרגול פועל.</Text>
      <Text style={styles.note}>יש להעלות כל גרסת איור לכתובת חדשה. הבקרה משווה את תוכן הקבצים בפתיחה, בשמירה ובאישור; שינוי בקובץ חיצוני לאחר פרסום מחייב עדכון ובדיקה מחדש.</Text>
      {!canSaveReview && <Text style={styles.warning}>שמור תחילה את השאלה כממתינה. לאחר השמירה אפשר לתעד את הבדיקה לגרסה שנשמרה.</Text>}
      {loading && <ActivityIndicator accessibilityLabel="טוען בקרת איורים" color={Colors.primary} />}
      {current && (
        <View style={styles.successBox}>
          <Text style={styles.success}>הבדיקה נשמרה לגרסה הזאת בתאריך {new Date(record!.reviewedAt).toLocaleString('he-IL')}.</Text>
          <Text style={styles.body}>בקרת האיורים הושלמה. סטטוס הפרסום של השאלה נשאר כפי שהיה.</Text>
          <Pressable accessibilityRole="button" onPress={reopen} disabled={saving} style={styles.secondaryButton}>
            <Text style={styles.buttonText}>פתיחת הבדיקה מחדש</Text>
          </Pressable>
        </View>
      )}
      {record && !current && <Text style={styles.warning}>הבדיקה הקודמת אינה תקפה לגרסה הנוכחית.</Text>}
      {issues.map(issue => <Text key={issue} style={styles.warning}>• {issue}</Text>)}
      <View style={styles.widths} accessibilityRole="tablist" accessibilityLabel="רוחבי תצוגה לבקרה">
        {VISUAL_QA_WIDTHS.map(w => (
          <Pressable key={w} accessibilityRole="tab" accessibilityLabel={`תצוגה ברוחב ${w}${widths.includes(w) ? ', נבדקה' : ''}`}
            accessibilityState={{ selected: width === w }} aria-selected={width === w} onPress={() => setWidth(w)}
            style={[styles.widthButton, width === w && styles.widthActive]}>
            <Text style={styles.widthText}>{w}{widths.includes(w) ? ' ✓' : ''}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.note}>רוחב נבחר: {width}. אם המסגרת רחבה מהמסך, אפשר לגלול אותה לרוחב.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator nestedScrollEnabled style={styles.previewScroll}>
        <View key={frameKey} style={[styles.preview, { width }]} onLayout={() => setRenderedFrame(frameKey)} testID={`visual-qa-width-${width}`}>
          {currentSnapshot && <QuestionCard question={currentSnapshot.question} selectedId={selectedId} onSelect={setSelectedId} revealed={false}
            stableOptions viewportWidth={width} onImageStatusChange={onImageStatusChange} />}
          <Text style={styles.selection} accessibilityLiveRegion="polite">
            {selectedId ? `בחירה לבדיקה: ${prepared.options.find(o => o.id === selectedId)?.text || selectedId}` : 'טרם נבחרה תשובה. הגדלת איור אינה אמורה לשנות מצב זה.'}
          </Text>
          {selectedId && <Pressable accessibilityRole="button" onPress={() => setSelectedId(null)} style={styles.secondaryButton}><Text style={styles.buttonText}>נקה בחירה</Text></Pressable>}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showExplanation }} aria-expanded={showExplanation} onPress={() => setShowExplanation(v => !v)} style={styles.secondaryButton}>
            <Text style={styles.buttonText}>{showExplanation ? 'הסתר פתרון' : 'בדוק גם את הפתרון'}</Text>
          </Pressable>
          {showExplanation && <View style={styles.explanation}>
            <Text style={styles.body}>תשובה נכונה: {prepared.options.find(o => o.id === prepared.correctAnswer)?.text || prepared.correctAnswer}</Text>
            <Text style={styles.body}>{prepared.explanation}</Text>
            {currentSnapshot?.question.explanationImageUrl && <QuestionImage uri={currentSnapshot.question.explanationImageUrl} label="איור בהסבר הפתרון" variant="explanation" onStatusChange={onExplanationStatus} />}
          </View>}
        </View>
      </ScrollView>
      {assetError && <Text style={styles.warning} accessibilityLiveRegion="polite">אחד האיורים לא נטען. יש לתקן את הקובץ או את הקישור ולבדוק שוב.</Text>}
      {!assetsLoaded && !assetError && <Text style={styles.note} accessibilityLiveRegion="polite">נטענו {loadedAssetsCount} מתוך {expectedAssets.length} איורים. השלמת הבדיקה דורשת טעינה של כל האיורים. אם יש איור בפתרון, פתח גם אותו.</Text>}
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: widths.includes(width), disabled: !canAttest }}
        aria-checked={widths.includes(width)}
        disabled={!canAttest} onPress={() => setWidths(previous => previous.includes(width) ? previous.filter(w => w !== width) : [...previous, width])}
        style={[styles.checkRow, !canAttest && styles.disabled]}>
        <Text style={styles.checkIcon}>{widths.includes(width) ? '✓' : '□'}</Text>
        <Text style={styles.checkLabel}>בדקתי ידנית את התצוגה ברוחב {width}</Text>
      </Pressable>
      <Text style={styles.subtitle}>אישור הבודק</Text>
      {VISUAL_QA_CHECKS.map(check => (
        <Pressable key={check.id} accessibilityRole="checkbox" accessibilityState={{ checked: checks[check.id], disabled: current || saving || loading }}
          aria-checked={checks[check.id]}
          disabled={current || saving || loading} onPress={() => setChecks(previous => ({ ...previous, [check.id]: !previous[check.id] }))} style={styles.checkRow}>
          <Text style={styles.checkIcon}>{checks[check.id] ? '✓' : '□'}</Text>
          <Text style={styles.checkLabel}>{check.label}</Text>
        </Pressable>
      ))}
      <Text style={styles.note}>בדיקת הקבצים האוטומטית מזהה חסרים וקבצים זהים. קריאות, נגישות והבחנה בין החלופות דורשות בדיקה אנושית; אין כאן אישור אוטומטי לעמידה בתקן.</Text>
      {error && <View>
        <Text style={styles.warning} accessibilityLiveRegion="polite">{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => setReload(v => v + 1)} style={styles.secondaryButton}><Text style={styles.buttonText}>טען את הבדיקה מחדש</Text></Pressable>
      </View>}
      {!current && <Pressable accessibilityRole="button" disabled={!canPersist} onPress={save}
        style={[styles.saveButton, !canPersist && styles.disabled]}>
        <Text style={styles.buttonText}>{saving ? 'שומר בדיקה…' : 'שמור בקרת איורים'}</Text>
      </Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { minWidth: 0, maxWidth: '100%', gap: 12, paddingVertical: 16 },
  title: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 20, textAlign: 'right', writingDirection: 'rtl' },
  subtitle: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 17, textAlign: 'right', writingDirection: 'rtl' },
  body: { color: Colors.text, fontFamily: FontFamily.regular, fontSize: 16, lineHeight: 25, textAlign: 'right', writingDirection: 'rtl' },
  note: { color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 22, textAlign: 'right', writingDirection: 'rtl' },
  warning: { color: Colors.warning, fontFamily: FontFamily.medium, fontSize: 15, lineHeight: 24, textAlign: 'right', writingDirection: 'rtl' },
  success: { color: Colors.success, fontFamily: FontFamily.medium, fontSize: 15, lineHeight: 24, textAlign: 'right', writingDirection: 'rtl' },
  successBox: { gap: 10, padding: 12, borderRadius: Radius.md, backgroundColor: Colors.successLight },
  widths: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  widthButton: { minWidth: 64, minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center', borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.borderStrong },
  widthActive: { backgroundColor: Colors.primaryLighter, borderColor: Colors.primary },
  widthText: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 16 },
  previewScroll: { maxWidth: '100%', borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md },
  preview: { flexShrink: 0, padding: 16, backgroundColor: Colors.background, gap: 12 },
  selection: { color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 22, textAlign: 'right', writingDirection: 'rtl' },
  explanation: { gap: 12, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 12 },
  secondaryButton: { minHeight: 44, padding: 10, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md },
  buttonText: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 16, textAlign: 'center', writingDirection: 'rtl' },
  checkRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 12, minHeight: 44, paddingVertical: 10 },
  checkIcon: { color: Colors.primaryLight, fontFamily: FontFamily.bold, fontSize: 22, width: 26, textAlign: 'center' },
  checkLabel: { flex: 1, color: Colors.text, fontFamily: FontFamily.regular, fontSize: 16, lineHeight: 25, textAlign: 'right', writingDirection: 'rtl' },
  saveButton: { minHeight: 48, padding: 12, borderRadius: Radius.md, backgroundColor: Colors.primaryDark, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
});
