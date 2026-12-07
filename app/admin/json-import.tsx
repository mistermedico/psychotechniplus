import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, ActivityIndicator, Alert } from 'react-native';
import { Text, TextInput } from "../../components/HebrewText";
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '../../utils/haptics';
import { useAdminStore } from '../../store/adminStore';
import { Colors } from '../../constants/colors';
import { questionTextStyle, formatQuestionText } from '../../utils/textDirection';
import { FontFamily, FontSize, Radius, Shadow } from '../../constants/theme';
import { VisualImage } from '../../components/VisualImage';
import AdminErrorToast, { AdminToastError, showAdminErrorToast } from '../../components/AdminErrorToast';

const EXAMPLE_JSON = `[
  {
    "questionText": "כמה הם 15% מ-200?",
    "topicId": "topic_quantitative",
    "targetIds": ["target_psychometric"],
    "options": [
      { "id": "a", "text": "25", "isCorrect": false, "imageUrl": "" },
      { "id": "b", "text": "30", "isCorrect": true, "imageUrl": "" },
      { "id": "c", "text": "35", "isCorrect": false, "imageUrl": "" },
      { "id": "d", "text": "20", "isCorrect": false, "imageUrl": "" }
    ],
    "correctAnswer": "b",
    "explanation": "15% × 200 = 0.15 × 200 = 30",
    "mediaUrl": "",
    "mediaType": "image",
    "explanationImageUrl": "",
    "difficulty": 2,
    "accessLevel": "free"
  }
]`;

interface ImportedQuestion {
  questionText: string;
  topicId: string;
  targetIds?: string[];
  options: Array<{ id: string; text: string; isCorrect: boolean; analysisTag?: string; imageUrl?: string }>;
  correctAnswer: string;
  explanation?: string;
  explanationImageUrl?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
  difficulty?: number;
  accessLevel?: 'free' | 'premium';
  questionType?: string;
  readingPassage?: string;
}

function normalizeQuestionText(text: unknown): string {
  return String(text ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function validateQuestion(q: unknown, index: number, topicIds: Set<string>): string | null {
  if (typeof q !== 'object' || q === null) return `שאלה ${index + 1}: לא אובייקט תקין`;
  const item = q as Record<string, unknown>;
  if (!String(item.questionText ?? '').trim()) return `שאלה ${index + 1}: חסר questionText`;
  if (!item.topicId) return `שאלה ${index + 1}: חסר topicId`;
  if (topicIds.size > 0 && !topicIds.has(String(item.topicId))) return `שאלה ${index + 1}: topicId ("${item.topicId}") לא קיים במערכת`;
  if (!Array.isArray(item.options) || item.options.length < 2) return `שאלה ${index + 1}: options חייב להכיל לפחות 2 אפשרויות`;
  const options = item.options as any[];
  if (options.some(o => typeof o !== 'object' || o === null || !String(o.id ?? '').trim())) return `שאלה ${index + 1}: לכל אפשרות חייב להיות id`;
  const optionIds = options.map(o => String(o.id));
  if (new Set(optionIds).size !== optionIds.length) return `שאלה ${index + 1}: מזהי אפשרויות כפולים (${optionIds.join(', ')})`;
  if (!item.correctAnswer) return `שאלה ${index + 1}: חסר correctAnswer`;
  const hasCorrectOption = options.some(o => String(o.id) === String(item.correctAnswer));
  if (!hasCorrectOption) return `שאלה ${index + 1}: correctAnswer ("${item.correctAnswer}") לא קיים ב-options`;
  return null;
}

// correctAnswer is the source of truth: isCorrect is derived from it so a
// missing or conflicting isCorrect flag never produces 0 or 2 correct options.
function normalizeImportedQuestion(raw: any): ImportedQuestion {
  const correctAnswer = String(raw.correctAnswer);
  return {
    ...raw,
    questionText: String(raw.questionText ?? '').trim(),
    topicId: String(raw.topicId),
    correctAnswer,
    options: (raw.options as any[]).map(o => ({
      id: String(o.id),
      text: String(o.text ?? ''),
      isCorrect: String(o.id) === correctAnswer,
      analysisTag: o.analysisTag,
      imageUrl: o.imageUrl || undefined,
    })),
  };
}

export default function JsonImportScreen() {
  const { addQuestion, questions: existingQuestions, topics, targets } = useAdminStore();
  const [jsonText, setJsonText] = useState('');
  const [preview, setPreview] = useState<ImportedQuestion[]>([]);
  const [duplicates, setDuplicates] = useState<number[]>([]);
  const [parseError, setParseError] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ success: number; failed: number; skipped: number } | null>(null);
  const [toastError, setToastError] = useState<AdminToastError | null>(null);

  const handleParse = () => {
    setParseError('');
    setPreview([]);
    setDuplicates([]);
    setImportResult(null);

    if (!jsonText.trim()) {
      const message = 'הדבק JSON לפני הניתוח';
      setParseError(message);
      showAdminErrorToast(setToastError, 'ייבוא JSON נחסם', message, { length: jsonText.length }, 'admin:json-import');
      return;
    }

    if (jsonText.length > 500000) {
      const message = 'הקובץ גדול מדי — מקסימום 500,000 תווים (~1,000 שאלות)';
      setParseError(message);
      showAdminErrorToast(setToastError, 'ייבוא JSON נחסם', message, { length: jsonText.length }, 'admin:json-import');
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e: any) {
      const message = `שגיאת JSON: ${e.message}`;
      setParseError(message);
      showAdminErrorToast(setToastError, 'JSON לא תקין', message, { rawStart: jsonText.slice(0, 500) }, 'admin:json-import');
      return;
    }

    const arr = Array.isArray(parsed) ? parsed : [parsed];

    const topicIds = new Set(topics.map(t => t.id));
    const errors: string[] = [];
    arr.forEach((q, i) => {
      const err = validateQuestion(q, i, topicIds);
      if (err) errors.push(err);
    });

    if (errors.length > 0) {
      const message = errors.join('\n');
      setParseError(message);
      showAdminErrorToast(setToastError, 'שאלות לא תקינות', message, { errors }, 'admin:json-import');
      return;
    }

    const importedArr = arr.map(normalizeImportedQuestion);

    // Detect duplicates against the bank and within the batch (normalized text).
    const seenTexts = new Set(existingQuestions.map(q => normalizeQuestionText(q.questionText)));
    const dupIndexes: number[] = [];
    importedArr.forEach((q, i) => {
      const key = normalizeQuestionText(q.questionText);
      if (seenTexts.has(key)) dupIndexes.push(i);
      else seenTexts.add(key);
    });
    setDuplicates(dupIndexes);

    setPreview(importedArr);
    Haptics.notificationAsync(dupIndexes.length > 0 ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success);
  };

  const doImport = async (skipDups: boolean) => {
    if (preview.length === 0) return;
    setImporting(true);
    setImportResult(null);

    let success = 0;
    let failed = 0;
    let skipped = 0;

    for (let i = 0; i < preview.length; i++) {
      const item = preview[i];
      if (skipDups && duplicates.includes(i)) { skipped++; continue; }
      try {
        const result = await addQuestion({
          targetIds: item.targetIds ?? (targets[0]?.id ? [targets[0].id] : []),
          topicId: item.topicId,
          questionType: (item.questionType as any) ?? 'multiple_choice',
          questionText: item.questionText,
          readingPassage: item.readingPassage,
          mediaUrl: item.mediaUrl || undefined,
          mediaType: item.mediaUrl ? (item.mediaType ?? 'image') : undefined,
          options: item.options.map(o => ({
            id: o.id, text: String(o.text ?? ''), isCorrect: o.id === item.correctAnswer, analysisTag: o.analysisTag, imageUrl: o.imageUrl || undefined,
          })),
          correctAnswer: item.correctAnswer,
          explanation: item.explanation ?? '',
          explanationImageUrl: item.explanationImageUrl || undefined,
          difficulty: Math.max(1, Math.min(10, item.difficulty ?? 3)),
          psychometricStats: { elo: 1200, discrimination: 0.7, guessProbability: 0.25 },
          accessLevel: item.accessLevel ?? 'free',
          validationStatus: 'pending',
          smartPracticeEligible: false,
          generalPracticeEligible: false,
        });
        if (!result.ok) throw new Error(result.error ?? 'Supabase דחה את השמירה');
        success++;
      } catch (error: any) {
        showAdminErrorToast(setToastError, 'שמירת שאלה נכשלה', error?.message ?? 'שגיאה לא ידועה בזמן ייבוא.', { index: i, item }, 'admin:json-import');
        failed++;
      }
    }

    setImporting(false);
    setImportResult({ success, failed, skipped });
    if (success > 0) {
      useAdminStore.getState().logActivity(`יובאו ${success} שאלות מ-JSON`, 'import');
      setPreview([]);
      setDuplicates([]);
      setJsonText('');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const handleImport = async () => {
    if (duplicates.length > 0) {
      Alert.alert(
        `${duplicates.length} שאלות כפולות`,
        'נמצאו שאלות שכבר קיימות במאגר. מה לעשות?',
        [
          { text: 'ביטול', style: 'cancel' },
          { text: 'דלג על כפולות', onPress: () => doImport(true) },
          { text: 'ייבא הכל בכל זאת', style: 'destructive', onPress: () => doImport(false) },
        ],
      );
    } else {
      doImport(false);
    }
  };

  const loadExample = () => {
    setJsonText(EXAMPLE_JSON);
    setParseError('');
    setPreview([]);
    setImportResult(null);
  };

  return (
    <>
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* Info card */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>📥 פורמט JSON לייבוא</Text>
          <Text style={styles.infoText}>
            הדבק מערך JSON של שאלות. כל שאלה חייבת לכלול:{'\n'}
            • <Text style={styles.bold}>questionText</Text> — טקסט השאלה{'\n'}
            • <Text style={styles.bold}>topicId</Text> — {topics.map(t => t.id).join(' / ')}{'\n'}
            • <Text style={styles.bold}>options</Text> — מערך עם id, text, isCorrect{'\n'}
            • <Text style={styles.bold}>correctAnswer</Text> — ה-id של התשובה הנכונה{'\n'}
            • <Text style={styles.bold}>explanation</Text> — הסבר (אופציונלי){'\n'}
            • <Text style={styles.bold}>difficulty</Text> — 1–10 (ברירת מחדל: 3)
          </Text>
          <Pressable onPress={loadExample} style={({ pressed }) => [styles.exampleBtn, pressed && { opacity: 0.8 }]}>
            <Text style={styles.exampleBtnText}>טען דוגמה</Text>
          </Pressable>
        </View>

        {/* JSON input */}
        <Text style={styles.label}>JSON</Text>
        <TextInput
          style={[styles.jsonInput, parseError ? { borderColor: Colors.danger } : null]}
          value={jsonText}
          onChangeText={t => { setJsonText(t); setParseError(''); setPreview([]); }}
          placeholder={`[{ "questionText": "...", ... }]`}
          placeholderTextColor={Colors.textTertiary}
          multiline
          textAlign="left"
          textAlignVertical="top"
          autoCorrect={false}
          autoCapitalize="none"
        />

        {parseError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{parseError}</Text>
          </View>
        ) : null}

        {/* Parse button */}
        <Pressable onPress={handleParse} style={({ pressed }) => [styles.parseBtn, pressed && { opacity: 0.85 }]}>
          <Text style={styles.parseBtnText}>🔍 נתח JSON</Text>
        </Pressable>

        {/* Preview */}
        {preview.length > 0 && (
          <View style={styles.previewSection}>
            <Text style={styles.previewTitle}>תצוגה מקדימה — {preview.length} שאלות</Text>
            {duplicates.length > 0 && (
              <View style={styles.dupWarning}>
                <Text style={styles.dupWarningText}>⚠️ {duplicates.length} שאלות כפולות (כבר קיימות במאגר)</Text>
              </View>
            )}
            {preview.slice(0, 5).map((q, i) => {
              const isDup = duplicates.includes(i);
              return (
                <View key={i} style={[styles.previewCard, isDup && { borderColor: Colors.warning, backgroundColor: Colors.warningLight + '30' }]}>
                  <View style={{ direction: 'ltr', flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <Text style={styles.previewNum}>שאלה {i + 1}</Text>
                    {isDup && <Text style={{ fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.warning }}>⚠️ כפולה</Text>}
                  </View>
                  <Text style={[styles.previewText, questionTextStyle(q.questionText)]} numberOfLines={3}>{formatQuestionText(q.questionText)}</Text>
                  <View style={styles.previewImageGrid}>
                    <VisualImage uri={q.mediaUrl} style={styles.previewImage} fallbackLabel="אין תמונת שאלה" />
                    <VisualImage uri={q.explanationImageUrl} style={styles.previewImage} fallbackLabel="אין תמונת הסבר" />
                  </View>
                  <View style={styles.previewOptionsGrid}>
                    {q.options.map(option => (
                      <View key={option.id} style={[styles.previewOption, option.isCorrect && styles.previewOptionCorrect]}>
                        <Text style={styles.previewOptionLabel}>{option.id.toUpperCase()}</Text>
                        <VisualImage uri={option.imageUrl} style={styles.previewOptionImage} fallbackLabel="אין תמונה" />
                        <Text style={[styles.previewOptionText, questionTextStyle(option.text || 'תמונה בלבד')]} numberOfLines={1}>{formatQuestionText(option.text || 'תמונה בלבד')}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={styles.previewMeta}>
                    <Text style={styles.previewMetaText}>נושא: {q.topicId}</Text>
                    <Text style={styles.previewMetaText}>קושי: {q.difficulty ?? 3}</Text>
                    <Text style={styles.previewMetaText}>תשובות: {q.options.length}</Text>
                    <Text style={styles.previewMetaText}>{q.accessLevel ?? 'free'}</Text>
                  </View>
                  {!topics.find(t => t.id === q.topicId) && (
                    <Text style={{ color: Colors.warning, fontSize: 10, fontFamily: FontFamily.regular, textAlign: 'right' }}>
                      ⚠️ נושא לא מוכר: {q.topicId}
                    </Text>
                  )}
                </View>
              );
            })}
            {preview.length > 5 && (
              <Text style={styles.moreText}>+ עוד {preview.length - 5} שאלות...</Text>
            )}

            {/* Import button */}
            <Pressable onPress={handleImport} disabled={importing} style={({ pressed }) => [styles.importBtnWrap, pressed && { opacity: 0.9 }]}>
              <LinearGradient colors={Colors.gradients.success} style={styles.importBtn}>
                {importing
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.importBtnText}>✅ ייבא {preview.length} שאלות ל-Supabase</Text>
                }
              </LinearGradient>
            </Pressable>
          </View>
        )}

        {/* Result */}
        {importResult && (
          <View style={[styles.resultBox, { borderColor: importResult.failed === 0 ? Colors.success : Colors.warning }]}>
            <Text style={styles.resultTitle}>
              {importResult.failed === 0 ? '✅ ייבוא הצליח!' : '⚠️ ייבוא חלקי'}
            </Text>
            <Text style={styles.resultText}>
              עברו בהצלחה: {importResult.success}{'\n'}
              {importResult.skipped > 0 ? `דולגו כפולות: ${importResult.skipped}\n` : ''}
              {importResult.failed > 0 ? `נכשלו: ${importResult.failed}\n` : ''}
              {'\n'}נשמרו ל-Supabase ויופיעו בתור ולידציה.
            </Text>
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
    <AdminErrorToast error={toastError} onDismiss={() => setToastError(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 48 },

  infoCard: {
    backgroundColor: Colors.primaryLighter,
    borderRadius: Radius.xl,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.primary + '30',
  },
  infoTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.primary, textAlign: 'right', marginBottom: 10 },
  infoText: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right', lineHeight: 22 },
  bold: { fontFamily: FontFamily.bold },
  exampleBtn: {
    marginTop: 12, alignSelf: 'flex-end',
    backgroundColor: Colors.primary, borderRadius: Radius.lg,
    paddingHorizontal: 16, paddingVertical: 8,
  },
  exampleBtnText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: '#fff' },

  label: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.text, textAlign: 'right', marginBottom: 8 },
  jsonInput: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    padding: 14,
    minHeight: 200,
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: Colors.text,
    borderWidth: 1.5,
    borderColor: Colors.border,
    textAlign: 'right',
    writingDirection: 'rtl',
    marginBottom: 8,
    ...Shadow.sm,
  },

  errorBox: {
    backgroundColor: Colors.danger + '15',
    borderRadius: Radius.lg,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.danger + '40',
  },
  errorText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.danger, textAlign: 'right', lineHeight: 20 },

  parseBtn: {
    direction: 'ltr',
    backgroundColor: Colors.primary,
    borderRadius: Radius.xl,
    padding: 16,
    alignItems: 'center',
    marginBottom: 20,
    ...Shadow.primary,
  },
  parseBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },

  previewSection: { marginBottom: 20 },
  previewTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.text, textAlign: 'right', marginBottom: 12 },
  previewCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadow.sm,
  },
  previewNum: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primary, textAlign: 'right', marginBottom: 4 },
  previewText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right', lineHeight: 20, marginBottom: 8 },
  previewMeta: { direction: 'ltr', flexDirection: 'row-reverse', gap: 12 },
  previewMetaText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary },
  previewImageGrid: { direction: 'ltr', flexDirection: 'row-reverse', gap: 8, marginBottom: 8 },
  previewImage: { flex: 1, minHeight: 86, borderRadius: Radius.lg, backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border },
  previewOptionsGrid: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  previewOption: { direction: 'ltr', width: '48%', minWidth: 128, borderRadius: Radius.lg, backgroundColor: Colors.surfaceSecondary, borderWidth: 1, borderColor: Colors.border, padding: 8, alignItems: 'center' },
  previewOptionCorrect: { borderColor: Colors.success, backgroundColor: Colors.successLight },
  previewOptionLabel: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primary, marginBottom: 4 },
  previewOptionImage: { width: '100%', height: 64, borderRadius: Radius.md, backgroundColor: Colors.background },
  previewOptionText: { alignSelf: 'stretch', fontFamily: FontFamily.regular, fontSize: 10, color: Colors.textSecondary, marginTop: 4 },
  dupWarning: {
    backgroundColor: Colors.warning + '20', borderRadius: Radius.lg, padding: 10,
    borderWidth: 1, borderColor: Colors.warning + '60', marginBottom: 10,
  },
  dupWarningText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.warning, textAlign: 'right' },
  moreText: { alignSelf: 'stretch',  fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right', marginBottom: 12 },

  importBtnWrap: { borderRadius: Radius.xl, overflow: 'hidden', ...Shadow.primary, marginTop: 8 },
  importBtn: { direction: 'ltr', padding: 18, alignItems: 'center' },
  importBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },

  resultBox: {
    borderRadius: Radius.xl,
    padding: 16,
    borderWidth: 2,
    backgroundColor: Colors.surface,
    ...Shadow.sm,
  },
  resultTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.text, textAlign: 'right', marginBottom: 8 },
  resultText: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'right', lineHeight: 22 },
});
