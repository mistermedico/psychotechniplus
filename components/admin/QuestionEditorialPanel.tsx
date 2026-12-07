import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';
import { Text, TextInput } from "../HebrewText";
import type { Question } from '../../data/types';
import { useAdminStore } from '../../store/adminStore';
import { Colors } from '../../constants/colors';
import { FontFamily, Radius } from '../../constants/theme';
import {
  EDITORIAL_PRIORITY_LABELS, EDITORIAL_REASONS, EDITORIAL_WORKFLOW_LABELS,
  editorialReviewSummary, getQuestionAvailability, questionReviewIsCurrent,
} from '../../utils/questionEditorial';
import type { EditorialPriority, EditorialWorkflowState, QuestionContentBinding, QuestionEditorialReviewPatch } from '../../utils/questionEditorial';

function displayDate(value?: string): string {
  if (!value || !Number.isFinite(Date.parse(value))) return 'טרם תועד';
  return new Date(value).toLocaleString('he-IL');
}

export function QuestionEditorialPanel({ question, canSaveReview = true }: {
  question: Question; canSaveReview?: boolean;
}) {
  const { topics, targets, premiumConfig, practiceSettings, editorialReviews, visualQaReviews,
    editorialMetadataError, editorialMetadataLoaded, loadEditorialMetadata, saveEditorialReview } = useAdminStore();
  const review = editorialReviews[question.id];
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [attested, setAttested] = useState(false);
  const [form, setForm] = useState<QuestionEditorialReviewPatch>({
    workflowState: 'needs_work', priority: 'P1', reasonCodes: ['content_review'],
    nextAction: '', note: '', reviewMethod: 'editorial_review',
  });
  const sourceRevision = useRef<number | undefined>(undefined);
  const sourceQuestion = useRef(question.id);
  const contentBinding = useRef<QuestionContentBinding>({ questionId: question.id, contentRevision: question.contentRevision ?? 1 });

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadEditorialMetadata().catch(e => { if (active) setError(e?.message ?? 'נתוני הבקרה לא נטענו.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadEditorialMetadata]);

  useEffect(() => {
    const questionChanged = sourceQuestion.current !== question.id;
    if (!questionChanged && !questionReviewIsCurrent(question, contentBinding.current)) {
      // A prior attestation cannot follow the question into a new content
      // revision, including after saving content in this same editor.
      setAttested(false); setMessage(null);
      return;
    }
    if (questionChanged || !dirty) {
      sourceQuestion.current = question.id;
      contentBinding.current = { questionId: question.id, contentRevision: question.contentRevision ?? 1 };
      sourceRevision.current = review?.revision;
      setForm({
        workflowState: review?.workflowState ?? 'needs_work', priority: review?.priority ?? 'P1',
        reasonCodes: review?.reasonCodes ?? ['content_review'], nextAction: review?.nextAction ?? '',
        note: review?.note ?? '', reviewMethod: 'editorial_review',
      });
      setAttested(false);
      if (questionChanged) setDirty(false);
    }
  }, [question.id, question.contentRevision, review?.revision, dirty]);

  const availability = useMemo(() => getQuestionAvailability(question, { topics, targets, premiumConfig, practiceSettings },
    visualQaReviews[question.id], editorialMetadataLoaded && !editorialMetadataError),
  [question, topics, targets, premiumConfig, practiceSettings, visualQaReviews, editorialMetadataLoaded, editorialMetadataError]);
  const currentReview = questionReviewIsCurrent(question, review);
  const changedElsewhere = dirty && sourceRevision.current !== review?.revision;
  const contentChangedSinceOpened = !questionReviewIsCurrent(question, contentBinding.current);
  const edit = (patch: Partial<QuestionEditorialReviewPatch>) => {
    setForm(previous => ({ ...previous, ...patch })); setDirty(true); setMessage(null); setError(null);
  };
  const toggleReason = (code: string) => edit({ reasonCodes: form.reasonCodes.includes(code)
    ? form.reasonCodes.filter(item => item !== code) : [...form.reasonCodes, code] });

  const save = async () => {
    if (saving || loading || !canSaveReview || editorialMetadataError) return;
    if (contentChangedSinceOpened) { setError('גרסת התוכן השתנתה מאז פתיחת הבדיקה. טען את התיעוד לגרסה הנוכחית ובדוק אותה מחדש.'); return; }
    if (changedElsewhere) { setError('תיעוד הבקרה השתנה בשרת. טען את הגרסה העדכנית לפני שמירה.'); return; }
    if ((form.workflowState === 'needs_work' || form.workflowState === 'on_hold') && (!form.reasonCodes.length || !form.nextAction.trim())) {
      setError('יש לבחור סיבה ולתאר את הפעולה הבאה.'); return;
    }
    if (form.reasonCodes.includes('other') && !form.note.trim()) { setError('יש לפרט את הסיבה הנוספת בהערת הבודק.'); return; }
    if (form.workflowState === 'reviewed' && !attested) { setError('יש לאשר שבוצעה בדיקת תוכן לגרסה הזאת.'); return; }
    setSaving(true); setError(null); setMessage(null);
    try {
      const result = await saveEditorialReview(question.id, {
        ...form, nextAction: form.nextAction.trim(), note: form.note.trim(), reviewMethod: 'editorial_review',
      }, contentBinding.current.contentRevision, sourceRevision.current ?? 0);
      if (!result.ok) { setError(result.error ?? 'תיעוד הבקרה לא נשמר.'); return; }
      setDirty(false); setAttested(false);
      setMessage('תיעוד הבקרה נשמר. סטטוס הפרסום והשיוך לתרגולים נשארו כפי שהיו.');
    } catch (e: any) { setError(e?.message ?? 'תיעוד הבקרה לא נשמר.'); }
    finally { setSaving(false); }
  };

  const reloadCurrentReview = async () => {
    if (saving) return;
    setLoading(true); setError(null); setMessage(null); setAttested(false);
    try {
      await loadEditorialMetadata(true);
      const latestState = useAdminStore.getState();
      if (!latestState.editorialMetadataLoaded || latestState.editorialMetadataError) return;
      const savedQuestion = latestState.questions.find(item => item.id === question.id) ?? question;
      const latestReview = latestState.editorialReviews[question.id];
      contentBinding.current = { questionId: savedQuestion.id, contentRevision: savedQuestion.contentRevision ?? 1 };
      sourceQuestion.current = savedQuestion.id;
      sourceRevision.current = latestReview?.revision;
      setForm({
        workflowState: latestReview?.workflowState ?? 'needs_work', priority: latestReview?.priority ?? 'P1',
        reasonCodes: latestReview?.reasonCodes ?? ['content_review'], nextAction: latestReview?.nextAction ?? '',
        note: latestReview?.note ?? '', reviewMethod: 'editorial_review',
      });
      setDirty(false);
      setMessage('נטען תיעוד לגרסת התוכן הנוכחית. יש לבדוק אותה ולסמן מחדש את אישור הבדיקה לפני תיעוד שהתוכן נבדק.');
    } catch (e: any) { setError(e?.message ?? 'נתוני הבקרה לא נטענו.'); }
    finally { setLoading(false); }
  };

  return <View style={styles.panel} testID="question-editorial-panel">
    <Text accessibilityRole="header" style={styles.title}>זמינות ובקרת תוכן</Text>
    <Text selectable style={styles.note}>גרסת תוכן: {question.contentRevision ?? 1} · מזהה: {question.id}</Text>
    {!canSaveReview && <Text style={styles.warning}>התיעוד להלן מתייחס לגרסה השמורה. יש לשמור את השאלה לפני תיעוד הבקרה.</Text>}

    <View style={styles.box}>
      <Text style={styles.subtitle}>היכן השאלה זמינה</Text>
      <Channel label="תרגול רגיל" free={availability.generalFree} premium={availability.generalPremium} pool={availability.generalPool} />
      <Channel label="תרגול אדפטיבי" free={availability.adaptiveFree} premium={availability.adaptivePremium} pool={availability.adaptivePool} />
      <View style={styles.channel}>
        <Text style={styles.body}>סימולציות</Text>
        <Text style={availability.simulationPremium ? styles.success : styles.warning}>
          {availability.simulationPremium ? 'מועמדת בפרימיום, בהתאם לתבנית' : 'אינה מועמדת במסלול הגלוי'}
        </Text>
      </View>
      <Text style={styles.note}>תרגול רגיל ואדפטיבי משתמשים במאגר הכללי. הזמינות מתייחסת למסלול ולנושא הגלויים למשתמשים ולהרשאות המצב; רמה נבחרת, היסטוריה ומכסת החשבון עשויות לצמצם את הבחירה.</Text>
      <Text style={styles.note}>סימולציות דורשות פרימיום. מועמדות אינה מבטיחה שהשאלה מופיעה במבחן: יש להתאים לתבנית ולהחרגות ולהרכיב מבחן מלא. בחירת הסימולציה אינה משתמשת בסימוני השיוך הכללי והחכם או בהגבלת הגישה לנושא של התרגול הרגיל.</Text>
      <Text style={styles.body}>סימון שיוך חכם: {availability.smartAssigned ? 'מסומן' : 'אינו מסומן'} — שדה ניהולי</Text>
      <Text style={styles.note}>הסימון נשמר בנפרד; כיום הוא אינו מסנן שאלות בתרגול האדפטיבי או בסימולציות.</Text>
      <Text style={styles.body}>מסלולים: {availability.assignedTargets.length
        ? availability.assignedTargets.map(target => `${target.name} (${target.visible ? 'גלוי למשתמשים' : target.active ? 'פעיל בנתונים, אינו גלוי בניווט' : 'לא פעיל'})`).join(' · ') : 'אין שיוך'}</Text>
      {availability.reasons.map(reason => <View key={reason.code} style={styles.reason}>
        <Text style={styles.warning}>{reason.label}</Text><Text style={styles.note}>{reason.nextAction}</Text>
      </View>)}
      {availability.freeReasons.length > 0 && <Text style={styles.note}>הגבלות בחשבון חינמי: {availability.freeReasons.join(' · ')}</Text>}
      {availability.premiumReasons.map(reason => <Text key={reason} style={styles.warning}>{reason}</Text>)}
    </View>

    {availability.visualReadiness !== 'not_required' && <View style={styles.box}>
      <Text style={styles.subtitle}>תיעוד בקרת איורים</Text>
      <Text style={availability.visualReadiness === 'current' ? styles.success : styles.warning}>
        {availability.visualReadiness === 'not_loaded' ? 'נתוני הבקרה טרם נטענו.'
          : availability.visualReadiness === 'current' ? 'קיים תיעוד בקרת איורים לגרסת התוכן הזאת.'
            : 'חסר תיעוד בקרת איורים תקף לגרסה הזאת.'}
      </Text>
      <Text style={styles.note}>בקרת האיורים היא שלב באישור לפרסום. תיעוד חסר אינו משנה כאן את סטטוס השאלה או את שיוכה למאגרים. את טעינת הקבצים והבדיקה המלאה משלימים בחלונית בקרת האיורים.</Text>
    </View>}

    <View style={styles.box}>
      <Text style={styles.subtitle}>תיעוד הבדיקה</Text>
      <Text style={review && !currentReview ? styles.warning : styles.body}>{editorialReviewSummary(question, review)}</Text>
      <Text selectable style={styles.note}>בודק: {review?.reviewerLabel || review?.reviewedBy || 'טרם תועד'}</Text>
      <Text style={styles.note}>מועד בדיקה: {displayDate(review?.reviewedAt)}</Text>
      <Text style={styles.note}>גרסה שנבדקה: {review?.contentRevision ?? 'טרם תועדה'} · עדכון התיעוד: {displayDate(review?.updatedAt)}</Text>
      {review?.reviewMethod === 'automated_triage' && <Text style={styles.note}>התיעוד הקיים הוא מיון ראשוני אוטומטי. הוא אינו אישור תוכן.</Text>}
      {contentChangedSinceOpened && <Text accessibilityLiveRegion="polite" style={styles.warning}>גרסת התוכן השתנתה מאז פתיחת הבדיקה. האישור הקודם בוטל; טען את התיעוד לגרסה הנוכחית ובדוק אותה מחדש.</Text>}
      {loading && <ActivityIndicator accessibilityLabel="טוען תיעוד בקרת תוכן" color={Colors.primary} />}
      {(editorialMetadataError || error) && <Text accessibilityLiveRegion="polite" style={styles.warning}>{editorialMetadataError || error}</Text>}
      {(editorialMetadataError || changedElsewhere || contentChangedSinceOpened) && <Pressable accessibilityRole="button" style={styles.secondaryButton}
        onPress={reloadCurrentReview} disabled={saving || loading}>
        <Text style={styles.buttonText}>טען תיעוד לגרסת התוכן הנוכחית</Text>
      </Pressable>}
    </View>

    <Text style={styles.subtitle}>שלב העבודה</Text>
    <View style={styles.wrap}>
      {(Object.entries(EDITORIAL_WORKFLOW_LABELS) as Array<[EditorialWorkflowState, string]>).map(([value, label]) =>
        <Choice key={value} label={label} selected={form.workflowState === value} onPress={() => { edit({ workflowState: value }); setAttested(false); }} />)}
    </View>
    <Text style={styles.subtitle}>עדיפות טיפול</Text>
    <View style={styles.wrap}>
      {(Object.entries(EDITORIAL_PRIORITY_LABELS) as Array<[EditorialPriority, string]>).map(([value, label]) =>
        <Choice key={value} label={label} selected={form.priority === value} onPress={() => edit({ priority: value })} />)}
    </View>
    <Text style={styles.subtitle}>סיבות לבדיקה או להמתנה</Text>
    <View style={styles.wrap}>
      {EDITORIAL_REASONS.map(reason => <Choice key={reason.id} label={reason.label}
        selected={form.reasonCodes.includes(reason.id)} onPress={() => toggleReason(reason.id)} />)}
    </View>
    <Text style={styles.fieldLabel}>מה נדרש כדי להתקדם?</Text>
    <TextInput accessibilityLabel="הפעולה הבאה לבדיקת השאלה" value={form.nextAction} onChangeText={value => edit({ nextAction: value })}
      multiline maxLength={2000} style={styles.input} placeholder="פעולה קונקרטית לבדיקה או לתיקון" placeholderTextColor={Colors.textTertiary} textAlign="right" />
    {!form.nextAction.trim() && form.reasonCodes.length > 0 && <Pressable accessibilityRole="button" style={styles.secondaryButton}
      onPress={() => edit({ nextAction: form.reasonCodes.map(code => EDITORIAL_REASONS.find(reason => reason.id === code)?.nextAction).filter(Boolean).join('\n') })}>
      <Text style={styles.buttonText}>הוסף פעולות לפי הסיבות שנבחרו</Text>
    </Pressable>}
    <Text style={styles.fieldLabel}>הערת הבודק</Text>
    <TextInput accessibilityLabel="הערת בודק השאלה" value={form.note} onChangeText={value => edit({ note: value })}
      multiline maxLength={5000} style={styles.input} placeholder="נימוק, ממצא או החלטה עריכתית" placeholderTextColor={Colors.textTertiary} textAlign="right" />
    {form.workflowState === 'reviewed' && <View style={styles.attestation}>
      <Switch accessibilityLabel="אישור שבוצעה בדיקת תוכן לגרסה הנוכחית" value={attested} onValueChange={setAttested}
        disabled={contentChangedSinceOpened || !canSaveReview || loading || saving} />
      <Text style={[styles.body, { flex: 1 }]}>בדקתי את הניסוח, הפתרון, המסיחים, ההסבר ורמת הקושי של גרסת התוכן הנוכחית.</Text>
    </View>}
    <Text style={styles.note}>שמירת תיעוד או השלמת תיקון אינן מאשרות את השאלה לפרסום. אפשר להשאיר שאלה מתוקנת במצב ממתין.</Text>
    {message && <Text accessibilityLiveRegion="polite" style={styles.success}>{message}</Text>}
    <Pressable accessibilityRole="button" disabled={!canSaveReview || saving || loading || !!editorialMetadataError || changedElsewhere || contentChangedSinceOpened}
      onPress={save} style={[styles.saveButton, (!canSaveReview || saving || loading || !!editorialMetadataError || changedElsewhere || contentChangedSinceOpened) && styles.disabled]}>
      <Text style={styles.buttonText}>{saving ? 'שומר תיעוד…' : 'שמור תיעוד בלי לשנות סטטוס פרסום'}</Text>
    </Pressable>
  </View>;
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}>
    <Text style={[styles.choiceText, selected && { color: Colors.text }]}>{selected ? '✓ ' : ''}{label}</Text>
  </Pressable>;
}

function Channel({ label, pool, free, premium }: { label: string; pool: boolean; free: boolean; premium: boolean }) {
  return <View style={styles.channel}>
    <Text style={styles.body}>{label}</Text>
    <Text style={free || premium ? styles.success : styles.warning}>{free ? 'זמינה בחינם ובפרימיום' : premium ? 'זמינה בפרימיום' : pool ? 'משויכת למאגר; הגישה מוגבלת' : 'אינה זמינה'}</Text>
  </View>;
}

const styles = StyleSheet.create({
  panel: { minWidth: 0, maxWidth: '100%', gap: 12, marginVertical: 12 },
  title: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 20, textAlign: 'right', writingDirection: 'rtl' },
  subtitle: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 16, textAlign: 'right', writingDirection: 'rtl' },
  body: { color: Colors.text, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 24, textAlign: 'right', writingDirection: 'rtl' },
  note: { color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: 13, lineHeight: 21, textAlign: 'right', writingDirection: 'rtl' },
  warning: { color: Colors.warning, fontFamily: FontFamily.medium, fontSize: 14, lineHeight: 23, textAlign: 'right', writingDirection: 'rtl' },
  success: { color: Colors.success, fontFamily: FontFamily.medium, fontSize: 14, lineHeight: 23, textAlign: 'right', writingDirection: 'rtl' },
  box: { gap: 9, padding: 14, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, backgroundColor: Colors.surfaceSecondary },
  channel: { gap: 3, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  reason: { gap: 3, paddingVertical: 5 },
  wrap: { direction: 'ltr',  flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, maxWidth: '100%', justifyContent: 'center', borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 9 },
  choiceSelected: { backgroundColor: Colors.primaryLighter, borderColor: Colors.primary },
  choiceText: { color: Colors.textSecondary, fontSize: 13, lineHeight: 20, fontFamily: FontFamily.medium, textAlign: 'right', writingDirection: 'rtl' },
  fieldLabel: { color: Colors.text, fontFamily: FontFamily.medium, fontSize: 15, textAlign: 'right', writingDirection: 'rtl' },
  input: { minHeight: 88, padding: 12, backgroundColor: Colors.surfaceSecondary, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md, color: Colors.text, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 23, textAlignVertical: 'top', writingDirection: 'rtl' },
  attestation: { direction: 'ltr',  flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  secondaryButton: { direction: 'ltr',  minHeight: 44, padding: 12, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  saveButton: { direction: 'ltr',  minHeight: 48, padding: 12, backgroundColor: Colors.primaryDark, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 15, lineHeight: 23, textAlign: 'center', writingDirection: 'rtl' },
  disabled: { opacity: 0.5 },
});
