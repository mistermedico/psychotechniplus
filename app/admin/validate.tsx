import React, { useMemo, useState } from 'react';
import { View, StyleSheet, Pressable, Animated, Alert, ScrollView, KeyboardAvoidingView, Platform, Switch } from 'react-native';
import { Text, TextInput } from "../../components/HebrewText";
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from '../../utils/haptics';
import { useAdminStore } from '../../store/adminStore';
import { Question, QuestionOption, QuestionType, AccessLevel, ValidationStatus } from '../../data/types';
import { Colors } from '../../constants/colors';
import { FontFamily, FontSize, Radius, Shadow } from '../../constants/theme';
import { detectDir, textAlign as ta, questionTextStyle, formatQuestionText } from '../../utils/textDirection';
import { startBulkGeneration, stopBulkGeneration } from '../../utils/backgroundGenerator';
import { auditPsychotechnicQuestion } from '../../utils/questionQuality';
import { VisualImage } from '../../components/VisualImage';
import AdminErrorToast, { AdminToastError, showAdminErrorToast } from '../../components/AdminErrorToast';
import { VisualQuestionQaPanel } from '../../components/admin/VisualQuestionQaPanel';
import { requiresVisualQa } from '../../utils/visualQuestionQa';

// ── Question type options ──────────────────────────────────────────────────

const QUESTION_TYPES: { type: QuestionType; label: string }[] = [
  { type: 'multiple_choice', label: 'בחירה מרובה' },
  { type: 'verbal', label: 'מילולי' },
  { type: 'logic', label: 'היגיון' },
  { type: 'quantitative', label: 'כמותי' },
  { type: 'shapes', label: 'צורות' },
  { type: 'reading_comprehension', label: 'הבנת הנקרא' },
  { type: 'true_false', label: 'נכון/לא נכון' },
  { type: 'fill_in_the_blank', label: 'השלמת משפט' },
];

// ── Edit draft type ────────────────────────────────────────────────────────

interface EditDraft {
  targetIds: string[];
  questionText: string;
  readingPassage?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
  options: QuestionOption[];
  correctAnswer: string;
  explanation: string;
  explanationImageUrl?: string;
  difficulty: number;
  topicId: string;
  subtopicId?: string;
  questionType: QuestionType;
  accessLevel: AccessLevel;
  validationStatus: ValidationStatus;
  psychometricStats: Question['psychometricStats'];
  smartPracticeEligible: boolean;
  generalPracticeEligible: boolean;
}

function questionToDraft(q: Question): EditDraft {
  return {
    targetIds: [...q.targetIds],
    questionText: q.questionText,
    readingPassage: q.readingPassage,
    mediaUrl: q.mediaUrl,
    mediaType: q.mediaType,
    options: q.options.map(o => ({ ...o })),
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    explanationImageUrl: q.explanationImageUrl,
    difficulty: q.difficulty,
    topicId: q.topicId,
    subtopicId: q.subtopicId,
    questionType: q.questionType,
    accessLevel: q.accessLevel,
    validationStatus: q.validationStatus,
    psychometricStats: { ...q.psychometricStats },
    smartPracticeEligible: q.smartPracticeEligible,
    generalPracticeEligible: q.generalPracticeEligible,
  };
}

function confirmDeleteQuestion(message: string): Promise<boolean> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
    return Promise.resolve(window.confirm(message));
  }
  return new Promise(resolve => {
    Alert.alert('מחיקת שאלה', message, [
      { text: 'ביטול', style: 'cancel', onPress: () => resolve(false) },
      { text: 'מחק', style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

// ── Main component ─────────────────────────────────────────────────────────

export default function ValidateQueue() {
  const {
    questions, validateQuestion, bulkValidate,
    addQuestion, updateQuestion, deleteQuestion,
    bgGenRunning, bgGenProgress, setBgGenRunning, setBgGenProgress,
  } = useAdminStore();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [filter, setFilter] = useState<'pending' | 'rejected'>('pending');
  const [editMode, setEditMode] = useState(false);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  // The question being edited is tracked by id: the queue re-orders while saving.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showGenLog, setShowGenLog] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [hiddenDeletedIds, setHiddenDeletedIds] = useState<string[]>([]);
  const [toastError, setToastError] = useState<AdminToastError | null>(null);

  const hiddenDeletedSet = useMemo(() => new Set(hiddenDeletedIds), [hiddenDeletedIds]);
  const pending = useMemo(
    () => questions.filter(q => q.validationStatus === 'pending' && !hiddenDeletedSet.has(q.id)),
    [questions, hiddenDeletedSet]
  );
  const rejected = useMemo(
    () => questions.filter(q => q.validationStatus === 'rejected' && !hiddenDeletedSet.has(q.id)),
    [questions, hiddenDeletedSet]
  );
  const validatedCount = useMemo(
    () => questions.filter(q => q.validationStatus === 'validated' && !hiddenDeletedSet.has(q.id)).length,
    [questions, hiddenDeletedSet]
  );

  const queue = filter === 'pending' ? pending : rejected;
  const safeIdx = Math.min(currentIdx, Math.max(0, queue.length - 1));
  const current = queue[safeIdx];
  const editingQuestion = editingId ? questions.find(q => q.id === editingId) : undefined;

  const slideAnim = useState(new Animated.Value(0))[0];
  const [isAnimating, setIsAnimating] = useState(false);

  const animateOut = (direction: 'approve' | 'reject', cb: () => void) => {
    if (isAnimating) return;
    setIsAnimating(true);
    Animated.timing(slideAnim, {
      toValue: direction === 'approve' ? -400 : 400,
      duration: 220,
      useNativeDriver: true,
    }).start(() => {
      slideAnim.setValue(0);
      setIsAnimating(false);
      cb();
    });
  };

  const handleApprove = (q: Question) => {
    const issues = auditPsychotechnicQuestion(q);
    if (issues.length > 0) {
      Alert.alert('השאלה לא מוכנה לאימות', `תקן לפני אישור:\n${issues.map(issue => `• ${issue}`).join('\n')}`);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    animateOut('approve', async () => {
      reportValidateFailure(await validateQuestion(q.id, 'validated'));
      setCurrentIdx(i => Math.max(0, i >= pending.length - 1 ? 0 : i));
    });
  };

  const reportValidateFailure = (result: { ok: boolean; error?: string; blocked: Array<{ id: string; issues: string[] }> }) => {
    if (result.error) {
      Alert.alert('שגיאת שמירה', `השמירה ב-Supabase נכשלה: ${result.error}`);
    } else if (result.blocked.length > 0) {
      Alert.alert('השאלה לא מוכנה לאימות', result.blocked.map(row => row.issues.map(issue => `• ${issue}`).join('\n')).join('\n'));
    }
  };

  const handleReject = (q: Question) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    animateOut('reject', async () => {
      reportValidateFailure(await validateQuestion(q.id, 'rejected'));
      setCurrentIdx(i => Math.max(0, i >= pending.length - 1 ? 0 : i));
    });
  };

  const handleReApprove = (q: Question) => {
    const issues = auditPsychotechnicQuestion(q);
    if (issues.length > 0) {
      Alert.alert('השאלה לא מוכנה לאימות', `תקן לפני אישור מחדש:\n${issues.map(issue => `• ${issue}`).join('\n')}`);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    animateOut('approve', async () => {
      reportValidateFailure(await validateQuestion(q.id, 'validated'));
      setCurrentIdx(i => Math.max(0, i >= rejected.length - 1 ? 0 : i));
    });
  };

  const handleSkip = () => {
    Haptics.selectionAsync();
    setCurrentIdx(i => (i + 1) % Math.max(1, queue.length));
  };

  const handleOpenEdit = (q: Question) => {
    setEditingId(q.id);
    setEditDraft(questionToDraft(q));
    setEditMode(true);
  };

  const handleSaveEdit = async (markValidated = false) => {
    const current = editingQuestion;
    if (!current || !editDraft) {
      if (editMode) Alert.alert('שגיאה', 'השאלה שנערכה לא נמצאה עוד בניהול. רענן ונסה שוב.');
      return;
    }
    if (!editDraft.questionText.trim()) {
      showAdminErrorToast(setToastError, 'חסר טקסט שאלה', 'אי אפשר לשמור שאלה בלי נוסח.', { questionId: current.id }, 'admin:validate');
      return;
    }
    if (!editDraft.explanation.trim()) {
      showAdminErrorToast(setToastError, 'חסר הסבר לשאלה', 'אי אפשר לשמור שאלה בלי הסבר למשתמש.', { questionId: current.id }, 'admin:validate');
      return;
    }
    if (editDraft.targetIds.length === 0) {
      showAdminErrorToast(setToastError, 'חסר שיוך למסלול', 'יש לבחור לפחות מסלול/קורס אחד לפני שמירה.', { questionId: current.id }, 'admin:validate');
      return;
    }
    const hasEmptyOptions = editDraft.options.some(o => !String(o.text ?? '').trim() && !o.imageUrl);
    if (editDraft.options.length < 2 || hasEmptyOptions) {
      showAdminErrorToast(setToastError, 'אפשרויות לא תקינות', 'יש למלא לפחות שתי אפשרויות תקינות, עם טקסט או תמונה.', { questionId: current.id, options: editDraft.options }, 'admin:validate');
      return;
    }
    // Fix correctAnswer to match the option marked isCorrect
    const correctOpt = editDraft.options.find(o => o.isCorrect);
    const validationStatus = markValidated ? 'validated' : editDraft.validationStatus;
    const finalDraft = {
      ...editDraft,
      correctAnswer: correctOpt?.id ?? editDraft.correctAnswer,
      validationStatus,
      smartPracticeEligible: validationStatus === 'validated' ? editDraft.smartPracticeEligible : false,
      generalPracticeEligible: validationStatus === 'validated' ? editDraft.generalPracticeEligible : false,
    };
    const issues = auditPsychotechnicQuestion(finalDraft);
    if (validationStatus === 'validated' && issues.length > 0) {
      Alert.alert('השאלה לא מוכנה לאימות', `תקן לפני שמירה כמאומתת:\n${issues.map(issue => `• ${issue}`).join('\n')}`);
      return;
    }
    const result = await updateQuestion(current.id, finalDraft);
    if (!result.ok) {
      showAdminErrorToast(setToastError, 'השמירה נכשלה', result.error ?? 'Supabase דחה את השמירה.', { questionId: current.id }, 'admin:validate');
      Alert.alert('שגיאת שמירה', result.error ?? 'Supabase דחה את השמירה. השינויים לא נשמרו.');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setEditMode(false);
    setEditDraft(null);
    setEditingId(null);
  };

  const handleDeleteCurrent = async (q: Question) => {
    if (deletingId) return;
    const okToDelete = await confirmDeleteQuestion('למחוק את השאלה מהמערכת ומהמאגר? פעולה זו תמחק גם מ-Supabase.');
    if (!okToDelete) return;

    setHiddenDeletedIds(ids => ids.includes(q.id) ? ids : [...ids, q.id]);
    setCurrentIdx(i => Math.max(0, Math.min(i, queue.length - 2)));
    setDeletingId(q.id);
    const result = await deleteQuestion(q.id);
    setDeletingId(null);
    if (!result.ok) {
      setHiddenDeletedIds(ids => ids.filter(id => id !== q.id));
      showAdminErrorToast(setToastError, 'מחיקה נכשלה', result.error ?? 'לא ניתן למחוק את השאלה כרגע.', { questionId: q.id }, 'admin:validate');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setEditMode(false);
    setEditDraft(null);
    setEditingId(null);
    Alert.alert('נמחק', 'השאלה נמחקה מתור האימות ומהמאגר המסונכרן.');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  };

  const handleBulkApprove = async (items: Question[]) => {
    // bulkValidate runs the quality audit and only approves questions that pass.
    const result = await bulkValidate(items.map(q => q.id), 'validated');
    setCurrentIdx(0);
    if (result.error) {
      Alert.alert('שגיאת שמירה', `השמירה ב-Supabase נכשלה: ${result.error}`);
      return;
    }
    if (result.updatedIds.length > 0) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (result.blocked.length > 0) {
      Alert.alert(
        'נדרש תיקון לפני אישור',
        `${result.updatedIds.length} שאלות אושרו.\n${result.blocked.length} שאלות נשארו בתור. יש להשלים את תיקוני המבנה ואת בקרת האיורים לגרסה הנוכחית דרך התצוגה המקדימה.\n\n${result.blocked.slice(0, 3).map(row => row.issues.join('\n')).join('\n\n')}`
      );
      return;
    }
    Alert.alert('אושר', `${result.updatedIds.length} שאלות אושרו ונכנסו למאגר.`);
  };

  const handleCancelEdit = () => {
    setEditMode(false);
    setEditDraft(null);
    setEditingId(null);
  };

  // The background generator expects a synchronous addQuestion; save errors
  // surface through the store's syncError.
  const addGeneratedQuestion = (q: Omit<Question, 'id'>): Question => {
    addQuestion(q).catch(() => null);
    return { ...q, id: '' };
  };

  // ── Background generator ───────────────────────────────────────────────

  const handleStartGenerator = () => {
    Alert.alert(
      '🤖 יצירת שאלות אוטומטית',
      `הסוכן ייצור ~120 שאלות בקטגוריות שונות.\nכל השאלות יחכו לאימות שלך.\n\nהיצירה עשויה לארוך כמה דקות.`,
      [
        { text: 'ביטול', style: 'cancel' },
        {
          text: 'התחל', onPress: () => {
            setBgGenRunning(true);
            setBgGenProgress({ done: 0, total: 40, currentTopic: '...', currentType: '...', log: [] });
            startBulkGeneration(
              addGeneratedQuestion,
              (p) => setBgGenProgress(p),
              (totalDone) => {
                setBgGenRunning(false);
                Alert.alert('✅ הושלם!', `נוצרו שאלות מ-${totalDone} קבוצות.\nבדוק את תור האימות.`);
              },
            ).catch(() => {
              setBgGenRunning(false);
            });
          },
        },
      ]
    );
  };

  const handleStopGenerator = () => {
    stopBulkGeneration();
    setBgGenRunning(false);
  };

  return (
    <>
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {/* Header stats */}
      <View style={styles.statsRow}>
        <Pressable onPress={() => { setFilter('pending'); setCurrentIdx(0); setEditMode(false); }}>
          <StatPill label="ממתינות" value={pending.length} color={Colors.warning} active={filter === 'pending'} />
        </Pressable>
        <Pressable onPress={() => { setFilter('rejected'); setCurrentIdx(0); setEditMode(false); }}>
          <StatPill label="נדחו" value={rejected.length} color={Colors.danger} active={filter === 'rejected'} />
        </Pressable>
        <StatPill label="אושרו" value={validatedCount} color={Colors.success} active={false} />

        {/* Generator button */}
        {!bgGenRunning ? (
          <Pressable onPress={handleStartGenerator} style={styles.genBtn}>
            <Text style={styles.genBtnText}>🤖</Text>
          </Pressable>
        ) : (
          <Pressable onPress={handleStopGenerator} style={[styles.genBtn, { backgroundColor: Colors.dangerLight, borderColor: Colors.danger }]}>
            <Text style={styles.genBtnText}>⏹️</Text>
          </Pressable>
        )}
      </View>

      {/* Generator progress banner */}
      {bgGenRunning && bgGenProgress && (
        <Pressable onPress={() => setShowGenLog(v => !v)} style={styles.genBanner}>
          <View style={styles.genBannerInner}>
            <View style={styles.genProgressTrack}>
              <View style={[styles.genProgressFill, { width: `${(bgGenProgress.done / bgGenProgress.total) * 100}%` as any }]} />
            </View>
            <Text style={styles.genBannerText}>
              ⚙️ יוצר שאלות... {bgGenProgress.done}/{bgGenProgress.total} — {bgGenProgress.currentTopic}
            </Text>
          </View>
          {showGenLog && bgGenProgress.log.length > 0 && (
            <ScrollView style={styles.genLogScroll} nestedScrollEnabled>
              {bgGenProgress.log.slice(0, 10).map((msg, i) => (
                <Text key={i} style={styles.genLogText}>{msg}</Text>
              ))}
            </ScrollView>
          )}
        </Pressable>
      )}

      {queue.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>{filter === 'pending' ? '🎉' : '✨'}</Text>
          <Text style={styles.emptyTitle}>{filter === 'pending' ? 'אין שאלות ממתינות!' : 'אין שאלות נדחות'}</Text>
          <Text style={styles.emptyDesc}>{filter === 'pending' ? 'כל השאלות עברו ולידציה.' : 'לא נדחתה אף שאלה.'}</Text>
          {filter === 'pending' && !bgGenRunning && (
            <Pressable onPress={handleStartGenerator} style={styles.emptyBtn}>
              <Text style={styles.emptyBtnText}>🤖 יצור שאלות אוטומטית</Text>
            </Pressable>
          )}
          {filter === 'pending' && (
            <Pressable onPress={() => router.push('/admin/ai-generator')} style={[styles.emptyBtn, { backgroundColor: Colors.primaryLighter, marginTop: 10 }]}>
              <Text style={[styles.emptyBtnText, { color: Colors.primary }]}>✏️ יצור שאלות ידנית</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <>
          {/* Progress */}
          {!editMode && (
            <View style={styles.progressRow}>
              <Text style={styles.progressText}>{safeIdx + 1} / {queue.length}</Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, {
                  width: `${((safeIdx + 1) / queue.length) * 100}%`,
                  backgroundColor: filter === 'pending' ? Colors.warning : Colors.danger,
                }]} />
              </View>
            </View>
          )}

          {/* Card or Edit Form */}
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {editMode && editDraft && editingQuestion ? (
              <QuestionEditForm
                questionId={editingQuestion.id}
                draft={editDraft}
                onChange={setEditDraft}
              />
            ) : (
              <Animated.View style={[styles.cardWrap, { transform: [{ translateX: slideAnim }] }]}>
                {current && <QuestionPreviewCard question={current} />}
              </Animated.View>
            )}

            {/* Action buttons */}
            <View style={styles.actions}>
              {editMode ? (
                <>
                  <Pressable
                    onPress={handleCancelEdit}
                    style={({ pressed }) => [styles.skipBtn, { flex: 1 }, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={styles.skipText}>ביטול</Text>
                  </Pressable>
                  <Pressable
                    disabled={!!deletingId}
                    onPress={() => editingQuestion && handleDeleteCurrent(editingQuestion)}
                    style={({ pressed }) => [styles.deleteBtn, (pressed || !!deletingId) && { opacity: 0.75 }]}
                  >
                    <Text style={styles.deleteText}>{deletingId === editingQuestion?.id ? 'מוחק...' : 'מחק'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleSaveEdit(false)}
                    style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.85 }]}
                  >
                    <LinearGradient colors={Colors.gradients.primary} style={styles.saveBtnGrad}>
                      <Text style={styles.saveBtnText}>💾 שמור שינויים</Text>
                    </LinearGradient>
                  </Pressable>
                  <Pressable
                    onPress={() => handleSaveEdit(true)}
                    style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.85 }]}
                  >
                    <LinearGradient colors={Colors.gradients.success} style={styles.saveBtnGrad}>
                      <Text style={styles.saveBtnText}>שמור ואמת</Text>
                    </LinearGradient>
                  </Pressable>
                </>
              ) : filter === 'pending' ? (
                <>
                  <Pressable
                    onPress={() => !isAnimating && current && handleReject(current)}
                    style={({ pressed }) => [styles.rejectBtn, (pressed || isAnimating) && { transform: [{ scale: 0.95 }] }]}
                  >
                    <Text style={styles.rejectIcon}>❌</Text>
                    <Text style={styles.rejectText}>דחה</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleSkip}
                    style={({ pressed }) => [styles.skipBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={styles.skipText}>דלג</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => current && handleOpenEdit(current)}
                    style={({ pressed }) => [styles.editBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={styles.editText}>✏️ ערוך</Text>
                  </Pressable>
                  <Pressable
                    disabled={!!deletingId}
                    onPress={() => current && handleDeleteCurrent(current)}
                    style={({ pressed }) => [styles.deleteBtn, (pressed || !!deletingId) && { opacity: 0.7 }]}
                  >
                    <Text style={styles.deleteText}>{deletingId === current?.id ? 'מוחק...' : 'מחק'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => !isAnimating && current && handleApprove(current)}
                    style={({ pressed }) => [styles.approveBtn, (pressed || isAnimating) && { transform: [{ scale: 0.95 }] }]}
                  >
                    <Text style={styles.approveIcon}>✅</Text>
                    <Text style={styles.approveText}>אשר</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Pressable
                    onPress={handleSkip}
                    style={({ pressed }) => [styles.skipBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={styles.skipText}>דלג</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => current && handleOpenEdit(current)}
                    style={({ pressed }) => [styles.editBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={styles.editText}>✏️ ערוך</Text>
                  </Pressable>
                  <Pressable
                    disabled={!!deletingId}
                    onPress={() => current && handleDeleteCurrent(current)}
                    style={({ pressed }) => [styles.deleteBtn, (pressed || !!deletingId) && { opacity: 0.7 }]}
                  >
                    <Text style={styles.deleteText}>{deletingId === current?.id ? 'מוחק...' : 'מחק'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => !isAnimating && current && handleReApprove(current)}
                    style={({ pressed }) => [styles.approveBtn, (pressed || isAnimating) && { transform: [{ scale: 0.95 }] }]}
                  >
                    <Text style={styles.approveIcon}>↩️</Text>
                    <Text style={styles.approveText}>אשר מחדש</Text>
                  </Pressable>
                </>
              )}
            </View>
          </KeyboardAvoidingView>

          {/* Bulk actions — only when not in edit mode */}
          {!editMode && (
            <View style={styles.bulkRow}>
              {filter === 'pending' && (
                <Pressable
                  onPress={() => Alert.alert('אישור קבוצתי', `לאשר את כל ${pending.length} השאלות הממתינות?`, [
                    { text: 'ביטול', style: 'cancel' },
                    { text: 'אשר הכל', onPress: () => handleBulkApprove(pending) },
                  ])}
                  style={[styles.bulkApproveBtn, { flex: 1 }]}
                >
                  <Text style={styles.bulkApproveText}>✅ אשר את כל {pending.length} הממתינות</Text>
                </Pressable>
              )}
              {filter === 'rejected' && (
                <Pressable
                  onPress={() => Alert.alert('אישור מחדש', `לאשר את כל ${rejected.length} השאלות הנדחות?`, [
                    { text: 'ביטול', style: 'cancel' },
                    { text: 'אשר הכל', onPress: () => handleBulkApprove(rejected) },
                  ])}
                  style={[styles.bulkApproveBtn, { flex: 1, backgroundColor: Colors.successLight, borderColor: Colors.success }]}
                >
                  <Text style={[styles.bulkApproveText, { color: Colors.success }]}>↩️ אשר מחדש את כל {rejected.length} הנדחות</Text>
                </Pressable>
              )}
            </View>
          )}
        </>
      )}
    </SafeAreaView>
    <AdminErrorToast error={toastError} onDismiss={() => setToastError(null)} />
    </>
  );
}

// ── Question Edit Form ─────────────────────────────────────────────────────

function QuestionEditForm({
  questionId, draft, onChange,
}: {
  questionId: string;
  draft: EditDraft;
  onChange: (d: EditDraft) => void;
}) {
  const { topics, targets } = useAdminStore();

  const setCorrectAnswer = (optId: string) => {
    onChange({
      ...draft,
      correctAnswer: optId,
      options: draft.options.map(o => ({ ...o, isCorrect: o.id === optId })),
    });
  };

  const updateOptionText = (optId: string, text: string) => {
    onChange({
      ...draft,
      options: draft.options.map(o => o.id === optId ? { ...o, text } : o),
    });
  };

  const updateOptionField = (optId: string, updates: Partial<QuestionOption>) => {
    onChange({
      ...draft,
      options: draft.options.map(o => o.id === optId ? { ...o, ...updates } : o),
    });
  };

  const addOption = () => {
    if (draft.options.length >= 6) return;
    const nextId = 'abcdef'.split('').find(letter => !draft.options.some(o => o.id === letter));
    if (!nextId) return;
    onChange({
      ...draft,
      options: [...draft.options, { id: nextId, text: '', isCorrect: false }],
    });
  };

  const removeOption = (optId: string) => {
    if (draft.options.length <= 2) return;
    const nextOptions = draft.options.filter(o => o.id !== optId);
    const nextCorrect = nextOptions.some(o => o.id === draft.correctAnswer) ? draft.correctAnswer : nextOptions[0]?.id ?? '';
    onChange({
      ...draft,
      correctAnswer: nextCorrect,
      options: nextOptions.map(o => ({ ...o, isCorrect: o.id === nextCorrect })),
    });
  };

  const toggleTarget = (targetId: string) => {
    const targetIds = draft.targetIds.includes(targetId)
      ? draft.targetIds.filter(id => id !== targetId)
      : [...draft.targetIds, targetId];
    onChange({ ...draft, targetIds });
  };

  return (
    <ScrollView
      style={editStyles.scroll}
      contentContainerStyle={editStyles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={editStyles.sectionLabel}>טקסט השאלה</Text>
      <TextInput
        style={[editStyles.textInput, editStyles.multiline, questionTextStyle(draft.questionText)]}
        value={draft.questionText}
        onChangeText={v => onChange({ ...draft, questionText: v })}
        multiline
        numberOfLines={4}
        textAlign={ta(draft.questionText)}
        textAlignVertical="top"
        placeholder="הכנס טקסט שאלה..."
        placeholderTextColor="rgba(255,255,255,0.25)"
      />

      <Text style={editStyles.sectionLabel}>קטע קריאה / נתון מקדים</Text>
      <TextInput
        style={[editStyles.textInput, editStyles.multiline, questionTextStyle(draft.readingPassage ?? '')]}
        value={draft.readingPassage ?? ''}
        onChangeText={v => onChange({ ...draft, readingPassage: v || undefined })}
        multiline
        numberOfLines={3}
        textAlign={ta(draft.readingPassage ?? '')}
        textAlignVertical="top"
        placeholder="אופציונלי: קטע קריאה, טבלה מילולית או נתון מקדים..."
        placeholderTextColor="rgba(255,255,255,0.25)"
      />

      <Text style={editStyles.sectionLabel}>מדיה לשאלה</Text>
      <TextInput
        style={editStyles.textInput}
        value={draft.mediaUrl ?? ''}
        onChangeText={v => onChange({ ...draft, mediaUrl: v || undefined, mediaType: v ? (draft.mediaType ?? 'image') : undefined })}
        textAlign="right"
        placeholder="כתובת תמונה / וידאו / אודיו"
        placeholderTextColor="rgba(255,255,255,0.25)"
      />
      <VisualImage uri={draft.mediaUrl} style={editStyles.mediaPreview} fallbackLabel="אין תמונת שאלה" />
      <View style={editStyles.chipsRow}>
        {(['image', 'video', 'audio'] as const).map(type => (
          <Pressable
            key={type}
            onPress={() => onChange({ ...draft, mediaType: type })}
            style={[editStyles.chip, draft.mediaType === type && { backgroundColor: Colors.primaryLighter, borderColor: Colors.primary }]}
          >
            <Text style={editStyles.chipText}>{type}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={editStyles.sectionLabel}>תשובות</Text>
      {draft.options.map(opt => (
        <View key={opt.id} style={[editStyles.optionCard, opt.isCorrect && editStyles.optionRowCorrect]}>
          <View style={editStyles.optionRow}>
            <Pressable
              onPress={() => setCorrectAnswer(opt.id)}
              style={[editStyles.radioBtn, opt.isCorrect && editStyles.radioBtnActive]}
            >
              {opt.isCorrect && <View style={editStyles.radioDot} />}
            </Pressable>
            <Text style={editStyles.optionLetter}>{opt.id.toUpperCase()}</Text>
            <TextInput
              style={[editStyles.optionInput, questionTextStyle(opt.text)]}
              value={opt.text}
              onChangeText={v => updateOptionText(opt.id, v)}
              textAlign={ta(opt.text)}
              placeholder={`אפשרות ${opt.id.toUpperCase()}`}
              placeholderTextColor="rgba(255,255,255,0.2)"
            />
            <Pressable onPress={() => removeOption(opt.id)} style={editStyles.removeOptionBtn}>
              <Text style={editStyles.removeOptionText}>מחק</Text>
            </Pressable>
          </View>
          <TextInput
            style={[editStyles.textInput, editStyles.compactInput]}
            value={opt.imageUrl ?? ''}
            onChangeText={v => updateOptionField(opt.id, { imageUrl: v || undefined })}
            textAlign="right"
            placeholder="תמונת תשובה אופציונלית"
            placeholderTextColor="rgba(255,255,255,0.2)"
          />
          <VisualImage uri={opt.imageUrl} style={editStyles.optionImagePreview} fallbackLabel="אין תמונת תשובה" />
          <TextInput
            style={[editStyles.textInput, editStyles.compactInput]}
            value={opt.analysisTag ?? ''}
            onChangeText={v => updateOptionField(opt.id, { analysisTag: v || undefined })}
            textAlign="right"
            placeholder="תג ניתוח אופציונלי"
            placeholderTextColor="rgba(255,255,255,0.2)"
          />
        </View>
      ))}
      <Pressable onPress={addOption} style={editStyles.addOptionBtn}>
        <Text style={editStyles.addOptionText}>+ הוסף אפשרות</Text>
      </Pressable>

      <Text style={editStyles.sectionLabel}>הסבר</Text>
      <TextInput
        style={[editStyles.textInput, editStyles.multiline, questionTextStyle(draft.explanation)]}
        value={draft.explanation}
        onChangeText={v => onChange({ ...draft, explanation: v })}
        multiline
        numberOfLines={3}
        textAlign={ta(draft.explanation)}
        textAlignVertical="top"
        placeholder="הסבר מפורט..."
        placeholderTextColor="rgba(255,255,255,0.25)"
      />
      <Text style={editStyles.sectionLabel}>תמונת הסבר</Text>
      <TextInput
        style={[editStyles.textInput, editStyles.compactInput]}
        value={draft.explanationImageUrl ?? ''}
        onChangeText={v => onChange({ ...draft, explanationImageUrl: v || undefined })}
        textAlign="right"
        placeholder="כתובת תמונה להסבר"
        placeholderTextColor="rgba(255,255,255,0.25)"
      />
      <VisualImage uri={draft.explanationImageUrl} style={editStyles.mediaPreview} fallbackLabel="אין תמונת הסבר" />

      <Text style={editStyles.sectionLabel}>רמת קושי: {draft.difficulty}</Text>
      <View style={editStyles.diffRow}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(d => (
          <Pressable
            key={d}
            onPress={() => onChange({ ...draft, difficulty: d })}
            style={[
              editStyles.diffChip,
              draft.difficulty === d && {
                backgroundColor: d <= 3 ? Colors.success : d <= 6 ? Colors.warning : Colors.danger,
                borderColor: 'transparent',
              },
            ]}
          >
            <Text style={[editStyles.diffChipText, draft.difficulty === d && { color: '#fff' }]}>{d}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={editStyles.sectionLabel}>נושא</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={editStyles.chipsScroll}>
        <View style={editStyles.chipsRow}>
          {topics.map(t => (
            <Pressable
              key={t.id}
              onPress={() => onChange({
                ...draft,
                topicId: t.id,
                targetIds: t.targetId && !draft.targetIds.includes(t.targetId) ? [...draft.targetIds, t.targetId] : draft.targetIds,
              })}
              style={[editStyles.chip, draft.topicId === t.id && { backgroundColor: Colors.primaryLighter, borderColor: Colors.primary }]}
            >
              <Text style={editStyles.chipText}>{t.icon} {t.name}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <Text style={editStyles.sectionLabel}>סוג שאלה</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={editStyles.chipsScroll}>
        <View style={editStyles.chipsRow}>
          {QUESTION_TYPES.map(qt => (
            <Pressable
              key={qt.type}
              onPress={() => onChange({ ...draft, questionType: qt.type })}
              style={[editStyles.chip, draft.questionType === qt.type && { backgroundColor: Colors.primaryLighter, borderColor: Colors.primary }]}
            >
              <Text style={editStyles.chipText}>{qt.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <Text style={editStyles.sectionLabel}>מסלולים</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={editStyles.chipsScroll}>
        <View style={editStyles.chipsRow}>
          {targets.map(t => (
            <Pressable
              key={t.id}
              onPress={() => toggleTarget(t.id)}
              style={[editStyles.chip, draft.targetIds.includes(t.id) && { backgroundColor: t.color + '22', borderColor: t.color }]}
            >
              <Text style={editStyles.chipText}>{t.icon} {t.name}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <Text style={editStyles.sectionLabel}>רמת גישה</Text>
      <View style={editStyles.chipsRow}>
        {(['free', 'premium'] as AccessLevel[]).map(level => (
          <Pressable
            key={level}
            onPress={() => onChange({ ...draft, accessLevel: level })}
            style={[
              editStyles.chip,
              draft.accessLevel === level && {
                backgroundColor: level === 'free' ? Colors.successLight : Colors.warningLight,
                borderColor: level === 'free' ? Colors.success : Colors.warning,
              },
            ]}
          >
            <Text style={editStyles.chipText}>{level === 'free' ? '🆓 חינמי' : '💎 פרמיום'}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={editStyles.sectionLabel}>סטטוס אימות</Text>
      <View style={editStyles.chipsRow}>
        {([
          ['draft', 'טיוטה'],
          ['pending', 'ממתינה'],
          ['validated', 'מאומתת'],
          ['rejected', 'נדחתה'],
        ] as Array<[ValidationStatus, string]>).map(([status, label]) => (
          <Pressable
            key={status}
            onPress={() => onChange({
              ...draft,
              validationStatus: status,
              smartPracticeEligible: status === 'validated' ? draft.smartPracticeEligible : false,
              generalPracticeEligible: status === 'validated' ? draft.generalPracticeEligible : false,
            })}
            style={[editStyles.chip, draft.validationStatus === status && { backgroundColor: Colors.primaryLighter, borderColor: Colors.primary }]}
          >
            <Text style={editStyles.chipText}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={editStyles.switchRow}>
        <Text style={editStyles.switchLabel}>זמינה לתרגול אדפטיבי</Text>
        <Switch
          value={draft.smartPracticeEligible}
          onValueChange={v => onChange({ ...draft, smartPracticeEligible: v })}
          trackColor={{ true: Colors.primary, false: Colors.border }}
        />
      </View>
      <View style={editStyles.switchRow}>
        <Text style={editStyles.switchLabel}>זמינה לתרגול כללי</Text>
        <Switch
          value={draft.generalPracticeEligible}
          onValueChange={v => onChange({ ...draft, generalPracticeEligible: v })}
          trackColor={{ true: Colors.success, false: Colors.border }}
        />
      </View>

      <Text style={editStyles.sectionLabel}>נתונים פסיכומטריים</Text>
      <View style={editStyles.metricGrid}>
        <TextInput
          style={[editStyles.textInput, editStyles.metricInput]}
          value={String(draft.psychometricStats.elo)}
          onChangeText={v => onChange({ ...draft, psychometricStats: { ...draft.psychometricStats, elo: parseInt(v) || 0 } })}
          keyboardType="number-pad"
          textAlign="center"
          placeholder="ELO"
          placeholderTextColor="rgba(255,255,255,0.25)"
        />
        <TextInput
          style={[editStyles.textInput, editStyles.metricInput]}
          value={String(draft.psychometricStats.discrimination)}
          onChangeText={v => onChange({ ...draft, psychometricStats: { ...draft.psychometricStats, discrimination: Number(v) || 0 } })}
          keyboardType="decimal-pad"
          textAlign="center"
          placeholder="הבחנה"
          placeholderTextColor="rgba(255,255,255,0.25)"
        />
        <TextInput
          style={[editStyles.textInput, editStyles.metricInput]}
          value={String(draft.psychometricStats.guessProbability)}
          onChangeText={v => onChange({ ...draft, psychometricStats: { ...draft.psychometricStats, guessProbability: Number(v) || 0 } })}
          keyboardType="decimal-pad"
          textAlign="center"
          placeholder="ניחוש"
          placeholderTextColor="rgba(255,255,255,0.25)"
        />
      </View>

      <View style={{ height: 32 }} />
      <VisualQuestionQaPanel question={{ ...draft, id: questionId }} />
    </ScrollView>
  );
}

// ── Question Preview Card ──────────────────────────────────────────────────

function QuestionPreviewCard({ question }: { question: Question }) {
  const { topics } = useAdminStore();
  const topic = topics.find(t => t.id === question.topicId);

  if (requiresVisualQa(question)) {
    return (
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <View style={cardStyles.card}>
          <Text style={cardStyles.topicBadge}>{topic?.icon} {topic?.name} · רמה {question.difficulty}</Text>
          <VisualQuestionQaPanel question={question} />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
      <View style={cardStyles.card}>
        <View style={cardStyles.meta}>
          <View style={[cardStyles.diffBadge, {
            backgroundColor: question.difficulty <= 3 ? Colors.successLight
              : question.difficulty <= 6 ? Colors.warningLight : Colors.dangerLight,
          }]}>
            <Text style={[cardStyles.diffText, {
              color: question.difficulty <= 3 ? Colors.success
                : question.difficulty <= 6 ? Colors.warning : Colors.danger,
            }]}>
              רמה {question.difficulty}
            </Text>
          </View>
          <Text style={cardStyles.typeBadge}>{question.questionType}</Text>
          <Text style={cardStyles.topicBadge}>{topic?.icon} {topic?.name}</Text>
        </View>

        <Text style={[cardStyles.questionText, { textAlign: ta(question.questionText), writingDirection: detectDir(question.questionText) }]}>
          {formatQuestionText(question.questionText)}
        </Text>

        {question.mediaUrl && question.mediaType === 'image' && (
          <VisualImage uri={question.mediaUrl} style={{ width: '100%', height: 160, borderRadius: 8, marginBottom: 8 }} resizeMode="contain" />
        )}

        <View style={cardStyles.options}>
          {question.options.map(opt => {
            const optDir = detectDir(opt.text);
            return (
              <View
                key={opt.id}
                style={[
                  cardStyles.optionRow,
                  { direction: 'ltr', flexDirection: optDir === 'rtl' ? 'row-reverse' : 'row' },
                  opt.isCorrect && { backgroundColor: Colors.successLight, borderColor: Colors.success },
                ]}
              >
                <Text style={[cardStyles.optionId, opt.isCorrect && { color: Colors.success }]}>{opt.id.toUpperCase()}</Text>
                <Text style={[cardStyles.optionText, { textAlign: ta(opt.text), writingDirection: optDir }]}>{formatQuestionText(opt.text)}</Text>
                {opt.imageUrl ? (
                  <VisualImage uri={opt.imageUrl} style={cardStyles.optionImage} resizeMode="contain" />
                ) : null}
                {opt.isCorrect && <Text style={cardStyles.correctMark}>✓</Text>}
              </View>
            );
          })}
        </View>

        {question.explanation ? (
          <View style={cardStyles.explanation}>
            <Text style={cardStyles.explanationLabel}>💡 הסבר:</Text>
            {question.questionType === 'shapes' && question.mediaUrl ? (
              <VisualImage uri={question.mediaUrl} style={cardStyles.explanationImage} resizeMode="contain" />
            ) : null}
            <Text style={[cardStyles.explanationText, { textAlign: ta(question.explanation), writingDirection: detectDir(question.explanation) }]}>
              {formatQuestionText(question.explanation)}
            </Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

// ── StatPill ───────────────────────────────────────────────────────────────

function StatPill({ label, value, color, active }: { label: string; value: number; color: string; active: boolean }) {
  return (
    <View style={[pillStyles.pill, { borderColor: active ? color : color + '40', borderWidth: active ? 2 : 1.5, backgroundColor: active ? color + '15' : Colors.surface }]}>
      <Text style={[pillStyles.value, { color }]}>{value}</Text>
      <Text style={pillStyles.label}>{label}</Text>
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────

const pillStyles = StyleSheet.create({
  pill: {
    direction: 'ltr',
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1.5,
    ...Shadow.sm,
  },
  value: { fontFamily: FontFamily.bold, fontSize: FontSize.xl },
  label: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary, marginTop: 2 },
});

const cardStyles = StyleSheet.create({
  card: { backgroundColor: Colors.surface, borderRadius: Radius.xl, padding: 16, ...Shadow.md, borderWidth: 1, borderColor: Colors.border, margin: 4 },
  meta: { direction: 'ltr', flexDirection: 'row-reverse', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  diffBadge: { borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 4 },
  diffText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs },
  typeBadge: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, backgroundColor: Colors.surfaceSecondary, paddingHorizontal: 8, paddingVertical: 4, borderRadius: Radius.full },
  topicBadge: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, backgroundColor: Colors.primaryLighter, paddingHorizontal: 8, paddingVertical: 4, borderRadius: Radius.full },
  questionText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, color: Colors.text, lineHeight: 24, marginBottom: 12 },
  options: { gap: 6, marginBottom: 12 },
  optionRow: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: 10, gap: 8, backgroundColor: Colors.surfaceSecondary },
  optionId: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.textSecondary, width: 20, textAlign: 'center' },
  optionText: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.text },
  optionImage: { width: 78, height: 58, borderRadius: Radius.md, backgroundColor: Colors.surface },
  correctMark: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.success },
  explanation: { backgroundColor: Colors.primaryLighter, borderRadius: Radius.lg, padding: 10 },
  explanationLabel: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primary, textAlign: 'right', marginBottom: 4 },
  explanationImage: { width: '100%', height: 150, borderRadius: Radius.md, marginBottom: 8, backgroundColor: Colors.surface },
  explanationText: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.text, lineHeight: 20 },
});

const editStyles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },

  sectionLabel: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primary, textAlign: 'right', marginBottom: 6, marginTop: 14, textTransform: 'uppercase', letterSpacing: 0.5 },

  textInput: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: Radius.lg,
    padding: 12,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.text,
    textAlign: 'right',
  },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  compactInput: { minHeight: 38, paddingVertical: 8, fontSize: FontSize.xs, marginTop: 6 },
  mediaPreview: { width: '100%', height: 118, borderRadius: Radius.lg, backgroundColor: Colors.background, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', marginTop: 8 },
  optionImagePreview: { width: '100%', height: 72, borderRadius: Radius.md, backgroundColor: Colors.background, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginTop: 6 },

  optionCard: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 8,
    marginBottom: 8,
  },
  optionRow: {
    direction: 'ltr',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderRadius: Radius.lg,
    padding: 4,
    gap: 10,
  },
  optionRowCorrect: {
    backgroundColor: Colors.successLight,
    borderColor: Colors.success,
  },
  radioBtn: {
    direction: 'ltr',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  radioBtnActive: { borderColor: Colors.success },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.success },
  optionLetter: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.textSecondary, width: 18, textAlign: 'center' },
  optionInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.text,
    textAlign: 'right',
    padding: 4,
  },
  removeOptionBtn: { borderRadius: Radius.full, backgroundColor: Colors.dangerLight, paddingHorizontal: 8, paddingVertical: 5 },
  removeOptionText: { fontFamily: FontFamily.bold, fontSize: 10, color: Colors.danger },
  addOptionBtn: { direction: 'ltr', borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.primary, backgroundColor: Colors.primaryLighter, padding: 10, alignItems: 'center', marginTop: 4 },
  addOptionText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primary },

  diffRow: { direction: 'ltr', flexDirection: 'row-reverse', gap: 6, flexWrap: 'wrap' },
  diffChip: {
    direction: 'ltr',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  diffChipText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.textSecondary },

  chipsScroll: { marginBottom: 4 },
  chipsRow: { direction: 'ltr', flexDirection: 'row-reverse', gap: 8, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  chipText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },
  switchRow: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, marginTop: 6 },
  switchLabel: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right' },
  metricGrid: { direction: 'ltr', flexDirection: 'row-reverse', gap: 8 },
  metricInput: { flex: 1, textAlign: 'center' },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  statsRow: { direction: 'ltr', flexDirection: 'row-reverse', padding: 12, gap: 8 },

  genBtn: {
    direction: 'ltr',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primaryLighter,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genBtnText: { fontSize: 20 },

  genBanner: {
    marginHorizontal: 12,
    marginBottom: 8,
    backgroundColor: 'rgba(99,102,241,0.12)',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.3)',
    padding: 10,
  },
  genBannerInner: { gap: 6 },
  genProgressTrack: { height: 4, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 2, overflow: 'hidden' },
  genProgressFill: { height: 4, backgroundColor: Colors.primary, borderRadius: 2 },
  genBannerText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.primaryLight, textAlign: 'right' },
  genLogScroll: { maxHeight: 120, marginTop: 6 },
  genLogText: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textTertiary, textAlign: 'right', lineHeight: 18 },

  progressRow: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 16, gap: 10, marginBottom: 8 },
  progressText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textSecondary, width: 50, textAlign: 'right' },
  progressTrack: { flex: 1, height: 6, backgroundColor: Colors.border, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: Colors.warning, borderRadius: 3 },

  cardWrap: { flex: 1, paddingHorizontal: 16, marginBottom: 4 },

  actions: { direction: 'ltr', flexDirection: 'row-reverse', padding: 12, gap: 10, alignItems: 'center' },

  rejectBtn: { direction: 'ltr', width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.dangerLight, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.danger },
  rejectIcon: { fontSize: 20 },
  rejectText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.danger, marginTop: 2 },

  skipBtn: { direction: 'ltr', height: 48, backgroundColor: Colors.surfaceSecondary, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 14 },
  skipText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textSecondary },

  editBtn: { direction: 'ltr', height: 48, paddingHorizontal: 14, backgroundColor: Colors.primaryLighter, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center' },
  editText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.primary },
  deleteBtn: { direction: 'ltr', height: 48, paddingHorizontal: 14, backgroundColor: Colors.dangerLight, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.danger + '55' },
  deleteText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.danger },

  approveBtn: { direction: 'ltr', width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.successLight, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.success },
  approveIcon: { fontSize: 20 },
  approveText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.success, marginTop: 2 },

  saveBtn: { flex: 1, borderRadius: Radius.xl, overflow: 'hidden' },
  saveBtnGrad: { direction: 'ltr', height: 52, alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },

  bulkRow: { direction: 'ltr', flexDirection: 'row-reverse', paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  bulkApproveBtn: { direction: 'ltr', backgroundColor: Colors.successLight, borderRadius: Radius.lg, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: Colors.success },
  bulkApproveText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.success },

  empty: { direction: 'ltr', flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyIcon: { fontSize: 64, marginBottom: 16 },
  emptyTitle: { alignSelf: 'stretch', textAlign: 'right', fontFamily: FontFamily.heading, fontSize: FontSize['2xl'], color: Colors.text, marginBottom: 8 },
  emptyDesc: { alignSelf: 'stretch',  fontFamily: FontFamily.regular, fontSize: FontSize.base, color: Colors.textSecondary, textAlign: 'right' },
  emptyBtn: { marginTop: 20, backgroundColor: Colors.primary, borderRadius: Radius.lg, padding: 14, ...Shadow.primary },
  emptyBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
});
