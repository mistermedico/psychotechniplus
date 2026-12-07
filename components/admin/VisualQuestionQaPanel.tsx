import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from "../HebrewText";
import type { Question } from '../../data/types';
import { Colors } from '../../constants/colors';
import { FontFamily, Radius } from '../../constants/theme';
import { ensureSpatialVisualAssets } from '../../utils/spatialVisualAssets';
import {
  VISUAL_QA_WIDTHS, VISUAL_QA_CHECKS, auditVisualQuestion, emptyVisualQaChecks,
  isVisualQaCurrent, requiresVisualQa, visualQuestionFingerprint, visualAssetDigestsMatch, visualQaSha256,
  hasLargeTextReviewWidths,
} from '../../utils/visualQuestionQa';
import type { VisualQaAssetDigest, VisualQaRecord } from '../../utils/visualQuestionQa';
import { loadVisualQuestionReview, reopenVisualQuestionReview, saveVisualQuestionReview } from '../../lib/visualQuestionQa';
import { captureVisualQuestionAssets } from '../../lib/visualQuestionAssets';
import { QuestionCard } from '../QuestionCard';
import { QuestionImage } from '../QuestionImage';
import { VISUAL_PREVIEW_TEXT_SCALES, visualPreviewTextStyle } from '../../utils/visualPreview';
import type { VisualPreviewTextScale } from '../../utils/visualPreview';
import { questionTextStyle, formatQuestionText, isolateInlineText } from '../../utils/textDirection';

type LoadStatus = 'loading' | 'loaded' | 'error';

export function VisualQuestionQaPanel({ question, canSaveReview = true, onReviewChange }: {
  question: Question; canSaveReview?: boolean; onReviewChange?: () => void | Promise<void>;
}) {
  const prepared = useMemo(() => ensureSpatialVisualAssets(question), [question]);
  const fingerprint = useMemo(() => visualQuestionFingerprint(prepared), [prepared]);
  const [width, setWidth] = useState<number>(320);
  const [widths, setWidths] = useState<number[]>([]);
  const [previewTextScale, setPreviewTextScale] = useState<VisualPreviewTextScale>(1);
  const [largeTextWidths, setLargeTextWidths] = useState<number[]>([]);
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
  const frameKey = `${fingerprint}:${width}:text-${previewTextScale}:${snapshotHash}`;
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
    setWidths([]); setLargeTextWidths([]); setChecks(emptyVisualQaChecks()); setRecord(null); setError(null); setSnapshot(null);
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
        setLargeTextWidths(saved!.largeTextWidths ?? []);
      }
    }).catch(e => { if (active) setError(e?.message ?? 'לא ניתן לטעון את הבדיקה.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [prepared.id, fingerprint, canSaveReview, hasVisual, reload]);

  useEffect(() => {
    setSelectedId(null); setShowExplanation(false);
  }, [fingerprint, width, previewTextScale]);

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
  const largeTextComplete = hasLargeTextReviewWidths(largeTextWidths);
  const complete = VISUAL_QA_WIDTHS.every(w => widths.includes(w)) && largeTextComplete && VISUAL_QA_CHECKS.every(c => checks[c.id]);
  // Unsaved drafts can be inspected and checked locally. Only persistence needs
  // a saved question ID; preview-only mode must not disable the width checklist.
  const canAttest = !!currentSnapshot && !loading && !saving && !error && !current && frameRendered && assetsLoaded && issues.length === 0;
  const canPersist = canSaveReview && canAttest && complete;
  const scaledText = (fontSize: number, lineHeight: number) => visualPreviewTextStyle(fontSize, lineHeight, previewTextScale);

  useEffect(() => {
    if (previewTextScale !== 2 || !currentSnapshot || loading || saving || error || !frameRendered || !assetsLoaded || issues.length) return;
    // This records a rendered frame only. The reviewer still has to inspect it
    // and manually attest to legibility; no checklist box is set by this effect.
    setLargeTextWidths(previous => previous.includes(width) ? previous : [...previous, width]);
  }, [previewTextScale, width, frameKey, currentSnapshot, loading, saving, error, frameRendered, assetsLoaded, issues.length]);

  const save = async () => {
    if (!canPersist) return;
    setSaving(true); setError(null);
    try {
      const saved = await saveVisualQuestionReview(prepared, { widths, largeTextWidths, checks, platform: Platform.OS, assetDigests: currentSnapshot!.digests });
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
      setRecord(null); setWidths([]); setLargeTextWidths([]); setChecks(emptyVisualQaChecks());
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
      <Text style={styles.note}>הדמיית הרוחב והטקסט אינה בדיקת מכשיר אמיתי. בדיקת קורא מסך, גודל טקסט ומגע נעשית גם במכשיר שבו התרגול פועל. הגודל כאן אינו משנה את העדפות המשתמש.</Text>
      <Text style={styles.note}>יש להעלות כל גרסת איור לכתובת חדשה. הבקרה משווה את תוכן הקבצים בפתיחה, בשמירה ובאישור; שינוי בקובץ חיצוני לאחר פרסום מחייב עדכון ובדיקה מחדש.</Text>
      {!canSaveReview && <Text style={styles.warning}>שמור תחילה את השאלה כממתינה. לאחר השמירה אפשר לתעד את הבדיקה לגרסה שנשמרה.</Text>}
      {loading && <ActivityIndicator accessibilityLabel="טוען בקרת איורים" color={Colors.primary} />}
      {current && (
        <View style={styles.successBox}>
          <Text style={styles.success}>הבדיקה נשמרה לגרסה הזאת בתאריך {new Date(record!.reviewedAt).toLocaleString('he-IL')}.</Text>
          <Text style={styles.body}>בקרת האיורים הושלמה. סטטוס הפרסום של השאלה נשאר כפי שהיה.</Text>
          {!hasLargeTextReviewWidths(record!.largeTextWidths) && <Text style={styles.note}>לבדיקה הקיימת אין תיעוד מובנה של תצוגת 200% בכל ארבעת הרוחבים. אפשר לפתוח אותה מחדש כדי לתעד זאת.</Text>}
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
      <Text style={styles.subtitle}>גודל טקסט בתצוגה המקדימה</Text>
      <View style={styles.widths} accessibilityRole="tablist" accessibilityLabel="גודל טקסט לבקרת תצוגה">
        {VISUAL_PREVIEW_TEXT_SCALES.map(scale => (
          <Pressable key={scale} accessibilityRole="tab" accessibilityLabel={`טקסט בגודל ${scale * 100} אחוזים`}
            accessibilityState={{ selected: previewTextScale === scale }} aria-selected={previewTextScale === scale}
            onPress={() => setPreviewTextScale(scale)} style={[styles.widthButton, previewTextScale === scale && styles.widthActive]}>
            <Text style={styles.widthText}>{scale * 100}%</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.note} accessibilityLiveRegion="polite">
        תצוגת 200% נטענה ב־{VISUAL_QA_WIDTHS.filter(w => largeTextWidths.includes(w)).length} מתוך {VISUAL_QA_WIDTHS.length} רוחבים.
        {' '}לפני אישור הקריאות יש לפתוח 200% בכל רוחב ולבדוק את הטקסט והחלופות. טעינת התצוגה אינה אישור בדיקה.
      </Text>
      <Text style={styles.note}>רוחב נבחר: {width}. אם המסגרת רחבה מהמסך, אפשר לגלול אותה לרוחב.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator nestedScrollEnabled style={styles.previewScroll}>
        <View key={frameKey} style={[styles.preview, { width }]} onLayout={() => setRenderedFrame(frameKey)} testID={`visual-qa-width-${width}`}>
          {currentSnapshot && <QuestionCard question={currentSnapshot.question} selectedId={selectedId} onSelect={setSelectedId} revealed={false}
            stableOptions viewportWidth={width} previewTextScale={previewTextScale} onImageStatusChange={onImageStatusChange} />}
          <Text style={[styles.selection, scaledText(14, 22)]} accessibilityLiveRegion="polite">
            {selectedId ? `בחירה לבדיקה: ${isolateInlineText(prepared.options.find(o => o.id === selectedId)?.text || selectedId)}` : 'טרם נבחרה תשובה. הגדלת איור אינה אמורה לשנות מצב זה.'}
          </Text>
          {selectedId && <Pressable accessibilityRole="button" onPress={() => setSelectedId(null)} style={styles.secondaryButton}><Text style={[styles.buttonText, scaledText(16, 24)]}>נקה בחירה</Text></Pressable>}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showExplanation }} aria-expanded={showExplanation} onPress={() => setShowExplanation(v => !v)} style={styles.secondaryButton}>
            <Text style={[styles.buttonText, scaledText(16, 24)]}>{showExplanation ? 'הסתר פתרון' : 'בדוק גם את הפתרון'}</Text>
          </Pressable>
          {showExplanation && <View style={styles.explanation}>
            <Text style={[styles.body, scaledText(16, 25), questionTextStyle('תשובה נכונה')]}>תשובה נכונה: {isolateInlineText(prepared.options.find(o => o.id === prepared.correctAnswer)?.text || prepared.correctAnswer)}</Text>
            <Text style={[styles.body, scaledText(16, 25), questionTextStyle(prepared.explanation)]}>{formatQuestionText(prepared.explanation)}</Text>
            {currentSnapshot?.question.explanationImageUrl && <QuestionImage uri={currentSnapshot.question.explanationImageUrl} label="איור בהסבר הפתרון" variant="explanation" previewTextScale={previewTextScale} onStatusChange={onExplanationStatus} />}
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
      {VISUAL_QA_CHECKS.map(check => {
        const disabled = current || saving || loading || (check.id === 'legibility' && !largeTextComplete);
        return <Pressable key={check.id} accessibilityRole="checkbox" accessibilityState={{ checked: checks[check.id], disabled }}
          aria-checked={checks[check.id]}
          disabled={disabled} onPress={() => setChecks(previous => ({ ...previous, [check.id]: !previous[check.id] }))} style={[styles.checkRow, disabled && styles.disabled]}>
          <Text style={styles.checkIcon}>{checks[check.id] ? '✓' : '□'}</Text>
          <Text style={styles.checkLabel}>{check.label}</Text>
        </Pressable>;
      })}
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
  widths: { direction: 'ltr',  flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  widthButton: { direction: 'ltr',  minWidth: 64, minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center', borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.borderStrong },
  widthActive: { backgroundColor: Colors.primaryLighter, borderColor: Colors.primary },
  widthText: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 16 },
  previewScroll: { maxWidth: '100%', borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md },
  preview: { flexShrink: 0, padding: 16, backgroundColor: Colors.background, gap: 12 },
  selection: { color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 22, textAlign: 'right', writingDirection: 'rtl' },
  explanation: { gap: 12, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 12 },
  secondaryButton: { direction: 'ltr',  minHeight: 44, padding: 10, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md },
  buttonText: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 16, textAlign: 'center', writingDirection: 'rtl' },
  checkRow: { direction: 'ltr',  flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 12, minHeight: 44, paddingVertical: 10 },
  checkIcon: { color: Colors.primaryLight, fontFamily: FontFamily.bold, fontSize: 22, width: 26, textAlign: 'center' },
  checkLabel: { flex: 1, color: Colors.text, fontFamily: FontFamily.regular, fontSize: 16, lineHeight: 25, textAlign: 'right', writingDirection: 'rtl' },
  saveButton: { direction: 'ltr',  minHeight: 48, padding: 12, borderRadius: Radius.md, backgroundColor: Colors.primaryDark, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
});
