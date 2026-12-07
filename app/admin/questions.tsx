import React, { useEffect, useState, useMemo } from 'react';
import { View, StyleSheet, FlatList, Pressable, Alert, ScrollView, ActivityIndicator } from 'react-native';
import { Text, TextInput } from "../../components/HebrewText";
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from '../../utils/haptics';
import { useAdminStore, BulkValidateResult } from '../../store/adminStore';
import { AccessLevel, Question, QuestionType, ValidationStatus } from '../../data/types';
import { Colors } from '../../constants/colors';
import { FontFamily, FontSize, Radius, Shadow } from '../../constants/theme';
import { detectDir, textAlign as ta, formatQuestionText } from '../../utils/textDirection';
import { buildQuestionPerformanceMap } from '../../utils/questionQaAgent';
import { getSkillsForDomain, getSubskillsForSkill, getTaxonomyLabels, TAXONOMY_SKILLS } from '../../data/questionTaxonomy';
import { availabilitySummary, EDITORIAL_PRIORITY_LABELS, EDITORIAL_REASONS, editorialReasonLabel, editorialReviewSummary,
  getQuestionAvailability, parseQuestionClassificationFilter, parseQuestionPoolFilter, questionMatchesClassification } from '../../utils/questionEditorial';
import type { QuestionClassificationFilter, QuestionPoolFilter } from '../../utils/questionEditorial';
import type { EditorialPriority } from '../../utils/questionEditorial';
import AdminSyncToolbar from '../../components/AdminSyncToolbar';
import { VisualImage } from '../../components/VisualImage';

const STATUS_COLORS: Record<ValidationStatus, string> = {
  validated: Colors.success,
  pending: Colors.warning,
  draft: Colors.textTertiary,
  rejected: Colors.danger,
  deleted: Colors.textTertiary,
};

const STATUS_LABELS: Record<ValidationStatus, string> = {
  validated: 'מאושר',
  pending: 'ממתין',
  draft: 'טיוטה',
  rejected: 'נדחה',
  deleted: 'נמחק',
};

const SORT_OPTIONS = ['חדש → ישן', 'ישן → חדש', 'קושי ↑', 'קושי ↓', 'גישה חופשית', 'גישה פרמיום', 'עדיפות טיפול'];

const TYPE_LABELS: Partial<Record<QuestionType, string>> = {
  quantitative: 'כמותי',
  logic: 'לוגי',
  verbal: 'מילולי',
  shapes: 'מרחבי',
  fill_in_the_blank: 'השלמה',
  reading_comprehension: 'הבנת הנקרא',
  multiple_choice: 'רב ברירה',
};

type QualityFilter = 'all' | 'missingExplanation' | 'weakOptions' | 'invalidAnswer' | 'difficulty';

function hasQualityIssue(q: Question, issue: Exclude<QualityFilter, 'all'>) {
  if (issue === 'missingExplanation') return !q.explanation?.trim() || q.explanation.trim().length < 12;
  if (issue === 'weakOptions') return q.questionType === 'true_false' ? q.options.length !== 2 : q.options.length > 0 && q.options.length < 4;
  if (issue === 'difficulty') return q.difficulty < 1 || q.difficulty > 10;
  const markedCorrect = q.options.filter(option => option.isCorrect);
  return markedCorrect.length !== 1 || markedCorrect[0].id !== q.correctAnswer;
}

function isSpatialQuestion(q: Question) {
  return q.topicId === 'topic_spatial' || q.questionType === 'shapes';
}

export default function QuestionsAdmin() {
  const insets = useSafeAreaInsets();
  const routeFilters = useLocalSearchParams<{ skillId?: string; subskillId?: string; difficulty?: string; topicId?: string; status?: string; familyId?: string; pool?: string; classification?: string }>();
  const { questions, topics, targets, premiumConfig, practiceSettings, selectedQuestionIds, toggleSelectQuestion, clearSelection,
    selectAll, deleteQuestions, bulkValidate, deleteQuestion, addQuestion,
    setQuestionsAccessLevel, setQuestionsAdaptiveEligibility,
    sessionHistory, loadSessionHistory, editorialReviews, visualQaReviews, editorialMetadataLoaded,
    editorialMetadataError, isLoadingEditorialMetadata, loadEditorialMetadata } = useAdminStore();

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<ValidationStatus | 'all'>('all');
  const [filterTopicId, setFilterTopicId] = useState<string>('all');
  const [filterAccess, setFilterAccess] = useState<AccessLevel | 'all'>('all');
  const [filterType, setFilterType] = useState<QuestionType | 'all'>('all');
  const [filterPool, setFilterPool] = useState<QuestionPoolFilter>('all');
  const [qualityFilter, setQualityFilter] = useState<QualityFilter>('all');
  const [sortIdx, setSortIdx] = useState(0);
  const [bulkMode, setBulkMode] = useState(false);
  const [filterSkill, setFilterSkill] = useState('all');
  const [filterSubskill, setFilterSubskill] = useState('all');
  const [filterDifficulty, setFilterDifficulty] = useState<number | 'all'>('all');
  const [filterFamily, setFilterFamily] = useState('');
  const [filterReason, setFilterReason] = useState('all');
  const [filterPriority, setFilterPriority] = useState<EditorialPriority | 'all'>('all');
  const [filterClassification, setFilterClassification] = useState<QuestionClassificationFilter>('all');
  const [showEditorialFilters, setShowEditorialFilters] = useState(false);
  const availabilityByQuestion = useMemo(() => new Map(questions.map(question => [question.id,
    getQuestionAvailability(question, { topics, targets, premiumConfig, practiceSettings }, visualQaReviews[question.id], editorialMetadataLoaded && !editorialMetadataError)])),
  [questions, topics, targets, premiumConfig, practiceSettings, visualQaReviews, editorialMetadataLoaded, editorialMetadataError]);
  const availableSkills = filterTopicId === 'all' ? TAXONOMY_SKILLS : getSkillsForDomain(filterTopicId);
  const availableSubskills = filterSkill === 'all' ? [] : getSubskillsForSkill(filterSkill);

  useEffect(() => {
    if (typeof routeFilters.topicId === 'string') setFilterTopicId(routeFilters.topicId);
    if (typeof routeFilters.skillId === 'string') setFilterSkill(routeFilters.skillId);
    if (typeof routeFilters.subskillId === 'string') setFilterSubskill(routeFilters.subskillId);
    if (typeof routeFilters.familyId === 'string') setFilterFamily(routeFilters.familyId);
    const difficulty = Number(routeFilters.difficulty);
    if (Number.isInteger(difficulty) && difficulty >= 1 && difficulty <= 10) setFilterDifficulty(difficulty);
    if (['pending', 'validated', 'draft', 'rejected'].includes(routeFilters.status ?? '')) setFilterStatus(routeFilters.status as ValidationStatus);
    const pool = parseQuestionPoolFilter(routeFilters.pool);
    if (pool) setFilterPool(pool);
    const classification = parseQuestionClassificationFilter(routeFilters.classification);
    if (classification) setFilterClassification(classification);
    if (routeFilters.skillId || routeFilters.subskillId || routeFilters.difficulty) setShowEditorialFilters(true);
  }, [routeFilters.topicId, routeFilters.skillId, routeFilters.subskillId, routeFilters.familyId, routeFilters.difficulty, routeFilters.status, routeFilters.pool, routeFilters.classification]);

  useEffect(() => { void loadEditorialMetadata(); }, [loadEditorialMetadata]);
  useEffect(() => {
    if (filterSkill !== 'all' && !availableSkills.some(skill => skill.id === filterSkill)) { setFilterSkill('all'); setFilterSubskill('all'); }
  }, [filterTopicId, filterSkill]);

  useEffect(() => {
    loadSessionHistory();
  }, [loadSessionHistory]);

  // A selection made under one filter must not silently carry over to another.
  useEffect(() => {
    clearSelection();
  }, [search, filterStatus, filterTopicId, filterAccess, filterType, filterPool, qualityFilter, filterSkill, filterSubskill, filterDifficulty, filterFamily, filterReason, filterPriority, filterClassification, clearSelection]);

  const filtered = useMemo(() => {
    let q = questions.filter(x => x.validationStatus !== 'deleted');
    if (search.trim()) {
      const s = search.toLowerCase();
      q = q.filter(x => x.questionText.toLowerCase().includes(s) ||
        x.explanation?.toLowerCase().includes(s) ||
        x.id.toLowerCase().includes(s) ||
        Object.values(getTaxonomyLabels(x.taxonomy)).join(' ').toLowerCase().includes(s) ||
        x.taxonomy?.familyId?.toLowerCase().includes(s));
    }
    if (filterStatus !== 'all') q = q.filter(x => x.validationStatus === filterStatus);
    if (filterTopicId !== 'all') q = q.filter(x => x.topicId === filterTopicId);
    if (filterAccess !== 'all') q = q.filter(x => x.accessLevel === filterAccess);
    if (filterType !== 'all') q = q.filter(x => x.questionType === filterType);
    if (filterPool === 'adaptive') q = q.filter(x => availabilityByQuestion.get(x.id)?.adaptivePremium);
    if (filterPool === 'general') q = q.filter(x => availabilityByQuestion.get(x.id)?.generalPremium);
    if (filterPool === 'freeGeneral') q = q.filter(x => availabilityByQuestion.get(x.id)?.generalFree);
    if (filterPool === 'freeAdaptive') q = q.filter(x => availabilityByQuestion.get(x.id)?.adaptiveFree);
    if (filterPool === 'simulation') q = q.filter(x => availabilityByQuestion.get(x.id)?.simulationPremium);
    if (filterPool === 'smartAssigned') q = q.filter(x => availabilityByQuestion.get(x.id)?.smartAssigned);
    if (filterPool === 'missing') q = q.filter(x => !availabilityByQuestion.get(x.id)?.generalPremium
      && !availabilityByQuestion.get(x.id)?.adaptivePremium && !availabilityByQuestion.get(x.id)?.simulationPremium);
    if (qualityFilter !== 'all') q = q.filter(x => hasQualityIssue(x, qualityFilter));
    if (filterSkill !== 'all') q = q.filter(x => x.taxonomy?.skillId === filterSkill);
    if (filterSubskill !== 'all') q = q.filter(x => x.taxonomy?.subskillId === filterSubskill);
    if (filterDifficulty !== 'all') q = q.filter(x => x.difficulty === filterDifficulty);
    if (filterFamily.trim()) q = q.filter(x => x.taxonomy?.familyId?.toLowerCase().includes(filterFamily.trim().toLowerCase()));
    if (filterReason === 'unrecorded') q = q.filter(x => !editorialReviews[x.id]);
    else if (filterReason !== 'all') q = q.filter(x => editorialReviews[x.id]?.reasonCodes.includes(filterReason));
    if (filterPriority !== 'all') q = q.filter(x => editorialReviews[x.id]?.priority === filterPriority);
    q = q.filter(x => questionMatchesClassification(x, filterClassification));

    switch (sortIdx) {
      case 0: /* natural order = newest first (loaded by created_at desc) */ break;
      case 1: q = q.slice().reverse(); break;
      case 2: q = q.slice().sort((a, b) => a.difficulty - b.difficulty); break;
      case 3: q = q.slice().sort((a, b) => b.difficulty - a.difficulty); break;
      case 4: q = q.slice().sort((a, b) => (a.accessLevel === 'free' ? -1 : 1) - (b.accessLevel === 'free' ? -1 : 1)); break;
      case 5: q = q.slice().sort((a, b) => (a.accessLevel === 'premium' ? -1 : 1) - (b.accessLevel === 'premium' ? -1 : 1)); break;
      case 6: q = q.slice().sort((a, b) => Number((editorialReviews[a.id]?.priority ?? 'P3').slice(1)) - Number((editorialReviews[b.id]?.priority ?? 'P3').slice(1))); break;
    }
    return q;
  }, [questions, search, filterStatus, filterTopicId, filterAccess, filterType, filterPool, qualityFilter, sortIdx, filterSkill, filterSubskill, filterDifficulty, filterFamily, filterReason, filterPriority, filterClassification, editorialReviews, availabilityByQuestion]);

  const audit = useMemo(() => {
    const visibleQuestions = questions.filter(q => q.validationStatus !== 'deleted');
    const validated = visibleQuestions.filter(q => q.validationStatus === 'validated').length;
    const premium = visibleQuestions.filter(q => q.accessLevel === 'premium').length;
    const adaptive = visibleQuestions.filter(q => availabilityByQuestion.get(q.id)?.adaptivePremium).length;
    const simulationCandidates = visibleQuestions.filter(q => availabilityByQuestion.get(q.id)?.simulationPremium).length;
    const missingPool = visibleQuestions.filter(q => !availabilityByQuestion.get(q.id)?.adaptivePremium
      && !availabilityByQuestion.get(q.id)?.generalPremium && !availabilityByQuestion.get(q.id)?.simulationPremium).length;
    const qualityIssues = visibleQuestions.filter(q =>
      hasQualityIssue(q, 'missingExplanation') ||
      hasQualityIssue(q, 'weakOptions') ||
      hasQualityIssue(q, 'invalidAnswer') ||
      hasQualityIssue(q, 'difficulty')
    ).length;
    const avgDifficulty = visibleQuestions.length ? (visibleQuestions.reduce((sum, q) => sum + q.difficulty, 0) / visibleQuestions.length).toFixed(1) : '0.0';
    return { validated, premium, adaptive, simulationCandidates, missingPool, qualityIssues, avgDifficulty };
  }, [questions, availabilityByQuestion]);

  const topicAudit = useMemo(() => {
    return topics.map(topic => {
      const topicQuestions = questions.filter(q => q.validationStatus !== 'deleted' && q.topicId === topic.id);
      const validated = topicQuestions.filter(q => q.validationStatus === 'validated').length;
      const pending = topicQuestions.filter(q => q.validationStatus === 'pending').length;
      const premium = topicQuestions.filter(q => q.accessLevel === 'premium').length;
      const spatialWithoutVisuals = topicQuestions.filter(q =>
        isSpatialQuestion(q) && (!q.mediaUrl || q.options.some(option => !option.imageUrl))
      ).length;
      const qualityIssues = topicQuestions.filter(q =>
        hasQualityIssue(q, 'missingExplanation') ||
        hasQualityIssue(q, 'weakOptions') ||
        hasQualityIssue(q, 'invalidAnswer') ||
        hasQualityIssue(q, 'difficulty')
      ).length;
      return { topic, total: topicQuestions.length, validated, pending, premium, spatialWithoutVisuals, qualityIssues };
    }).sort((a, b) => b.qualityIssues - a.qualityIssues || b.pending - a.pending || b.total - a.total);
  }, [questions, topics]);

  const performanceByQuestion = useMemo(
    () => buildQuestionPerformanceMap(sessionHistory),
    [sessionHistory]
  );

  const handleBulkAction = (action: 'approve' | 'reject' | 'delete') => {
    if (selectedQuestionIds.length === 0) return;
    Alert.alert(
      'פעולה קבוצתית',
      `${action === 'delete' ? 'מחיקת' : action === 'approve' ? 'אישור' : 'דחיית'} ${selectedQuestionIds.length} שאלות?`,
      [
        { text: 'ביטול', style: 'cancel' },
        {
          text: 'אישור',
          style: action === 'delete' ? 'destructive' : 'default',
          onPress: async () => {
            if (action === 'delete') {
              const result = await deleteQuestions(selectedQuestionIds);
              Alert.alert(result.ok ? 'נמחק' : 'שגיאת מחיקה', result.ok ? 'השאלות נמחקו גם מ-Supabase.' : result.error ?? 'המחיקה נכשלה.');
            } else if (action === 'approve') {
              reportValidateResult(await bulkValidate(selectedQuestionIds, 'validated'), 'אושרו');
            } else {
              reportValidateResult(await bulkValidate(selectedQuestionIds, 'rejected'), 'נדחו');
            }
            clearSelection();
            setBulkMode(false);
          },
        },
      ]
    );
  };

  const reportValidateResult = (result: BulkValidateResult, verb: string) => {
    const lines: string[] = [];
    if (result.error) lines.push(`השמירה ב-Supabase נכשלה: ${result.error}`);
    if (result.blocked.length > 0) {
      lines.push(`${result.updatedIds.length} ${verb}. ${result.blocked.length} נחסמו בבדיקת איכות:`);
      lines.push(...result.blocked.slice(0, 5).map(row => `• ${row.id}: ${row.issues.join(' ')}`));
      if (result.blocked.length > 5) lines.push(`ועוד ${result.blocked.length - 5}...`);
    }
    if (lines.length > 0) {
      Alert.alert(result.error ? 'שגיאת שמירה' : 'חלק מהשאלות לא אושרו', lines.join('\n'));
    }
  };

  const handleDuplicate = async (item: Question) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const { id: _id, ...rest } = item;
    const result = await addQuestion({
      ...rest,
      questionText: `[עותק] ${item.questionText}`,
      validationStatus: 'draft',
      smartPracticeEligible: false,
      generalPracticeEligible: false,
    });
    if (result.ok) Alert.alert('שוכפל', 'עותק נוצר כטיוטה');
    else Alert.alert('שגיאת שמירה', result.error ?? 'השכפול לא נשמר ב-Supabase.');
  };

  const applyBulkAccess = async (level: AccessLevel) => {
    if (selectedQuestionIds.length === 0) return;
    const result = await setQuestionsAccessLevel(selectedQuestionIds, level);
    if (!result.ok) Alert.alert('שגיאת שמירה', result.error ?? 'השמירה ב-Supabase נכשלה.');
    clearSelection();
    setBulkMode(false);
  };

  const applyBulkPool = async (smart: boolean, general: boolean) => {
    if (selectedQuestionIds.length === 0) return;
    const result = await setQuestionsAdaptiveEligibility(selectedQuestionIds, smart, general);
    if (!result.ok) Alert.alert('שגיאת שמירה', result.error ?? 'השמירה ב-Supabase נכשלה.');
    clearSelection();
    setBulkMode(false);
  };

  const renderItem = ({ item }: { item: Question }) => {
    const topic = topics.find(t => t.id === item.topicId);
    const isSelected = selectedQuestionIds.includes(item.id);
    const itemQualityIssues = ([
      ['missingExplanation', 'הסבר חסר'],
      ['weakOptions', 'מעט אפשרויות'],
      ['invalidAnswer', 'תשובה לבדיקה'],
      ['difficulty', 'קושי חריג'],
    ] as Array<[Exclude<QualityFilter, 'all'>, string]>).filter(([issue]) => hasQualityIssue(item, issue));
    const itemStats = performanceByQuestion[item.id];
    const availability = availabilityByQuestion.get(item.id)!;
    const visibility = availabilitySummary(availability);
    const taxonomyLabels = getTaxonomyLabels(item.taxonomy);
    const review = editorialReviews[item.id];

    return (
      <Pressable
        onPress={() => {
          if (bulkMode) {
            Haptics.selectionAsync();
            toggleSelectQuestion(item.id);
          } else {
            router.push({ pathname: '/admin/question-editor', params: { questionId: item.id, mode: 'edit' } });
          }
        }}
        onLongPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          setBulkMode(true);
          toggleSelectQuestion(item.id);
        }}
        style={({ pressed }) => [
          styles.card,
          isSelected && styles.cardSelected,
          pressed && { opacity: 0.85 },
        ]}
      >
        {/* Status + difficulty */}
        <View style={styles.cardHeader}>
          <View style={[styles.statusDot, { backgroundColor: STATUS_COLORS[item.validationStatus] }]} />
          <Text style={[styles.statusText, { color: STATUS_COLORS[item.validationStatus] }]}>
            {STATUS_LABELS[item.validationStatus]}
          </Text>
          <View style={[styles.diffBadge, {
            backgroundColor: item.difficulty <= 3 ? Colors.successLight :
              item.difficulty <= 6 ? Colors.warningLight : Colors.dangerLight,
          }]}>
            <Text style={[styles.diffText, {
              color: item.difficulty <= 3 ? Colors.success :
                item.difficulty <= 6 ? Colors.warning : Colors.danger,
            }]}>
              רמה {item.difficulty}
            </Text>
          </View>
          <Text style={styles.eloText}>ELO {item.psychometricStats.elo}</Text>
          <Text style={[styles.accessBadge, { color: item.accessLevel === 'premium' ? Colors.warning : Colors.success }]}>
            {item.accessLevel === 'premium' ? '💎' : '🆓'}
          </Text>
          {bulkMode && (
            <View style={[styles.checkCircle, isSelected && styles.checkCircleActive]}>
              {isSelected && <Text style={styles.checkMark}>✓</Text>}
            </View>
          )}
        </View>

        {/* Question text */}
        <View style={styles.questionTextRow}>
          <Text
            style={[styles.questionText, { flex: 1, textAlign: ta(item.questionText), writingDirection: detectDir(item.questionText) }]}
            numberOfLines={2}
          >
            {formatQuestionText(item.questionText)}
          </Text>
          {item.mediaUrl && <Text style={styles.imageBadge}>🖼️</Text>}
        </View>

        {itemQualityIssues.length > 0 && (
          <View style={styles.qualityRow}>
            {itemQualityIssues.map(([issue, label]) => (
              <View key={issue} style={styles.qualityBadge}>
                <Text style={styles.qualityBadgeText}>{label}</Text>
              </View>
            ))}
          </View>
        )}

        <QuestionAssetPreview question={item} />

        {/* Topic + type */}
        <View style={styles.cardFooter}>
          <Text style={styles.footerMeta}>{item.questionType}</Text>
          {topic && (
            <View style={[styles.topicPill, { backgroundColor: topic.color + '18', borderColor: topic.color + '40' }]}>
              <Text style={[styles.topicPillText, { color: topic.color }]}>
                {topic.icon} {topic.name}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.visibilityPanel}>
          <Text style={styles.visibilityText}>{visibility}</Text>
          <Text style={styles.editorialText}>{taxonomyLabels.skill} · {taxonomyLabels.subskill}</Text>
          <Text style={styles.editorialText}>{taxonomyLabels.responseFormat} · משפחה: {taxonomyLabels.family}</Text>
          <Text style={[styles.editorialText, { color: item.taxonomy?.classificationStatus === 'reviewed' ? Colors.success : Colors.warning }]}>
            {item.taxonomy?.classificationStatus === 'reviewed' ? 'מיפוי נבדק' : item.taxonomy?.classificationStatus === 'rule_based' ? 'מיפוי לפי כללים — טרם אושר ידנית' : 'מיפוי דורש בדיקה'}
          </Text>
          <Text style={styles.editorialText}>{editorialMetadataLoaded && !editorialMetadataError ? editorialReviewSummary(item, review) : 'תיעוד הבקרה טרם נטען'}</Text>
          {review && <Text style={styles.editorialText}>{EDITORIAL_PRIORITY_LABELS[review.priority]} · {review.reasonCodes.map(editorialReasonLabel).join(' · ')}</Text>}
          {review?.nextAction && <Text style={styles.editorialText}>הפעולה הבאה: {review.nextAction}</Text>}
          <View style={styles.performanceRow}>
            <Text style={styles.performanceText}>ענו: {itemStats?.attempts ?? 0}</Text>
            <Text style={styles.performanceText}>דיוק: {itemStats?.accuracy === null || itemStats?.accuracy === undefined ? '—' : `${itemStats.accuracy}%`}</Text>
            <Text style={styles.performanceText}>דילוגים: {itemStats?.skipRate === null || itemStats?.skipRate === undefined ? '—' : `${itemStats.skipRate}%`}</Text>
          </View>
        </View>

        {/* Quick actions — horizontal scroll so they never wrap */}
        {!bulkMode && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.quickActionsScroll}
            contentContainerStyle={styles.quickActionsContent}
          >
            <Pressable
              onPress={() => router.push({ pathname: '/admin/question-editor', params: { questionId: item.id, mode: 'edit' } })}
              style={[styles.qaBtn, { backgroundColor: Colors.primaryLighter }]}
            >
              <Text style={[styles.qaBtnText, { color: Colors.primary }]}>✏️ ערוך</Text>
            </Pressable>
            {item.validationStatus !== 'validated' && (
              <Pressable
                onPress={async () => {
                  const result = await bulkValidate([item.id], 'validated');
                  if (result.ok) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  reportValidateResult(result, 'אושרו');
                }}
                style={[styles.qaBtn, { backgroundColor: Colors.successLight }]}
              >
                <Text style={[styles.qaBtnText, { color: Colors.success }]}>✅ אשר</Text>
              </Pressable>
            )}
            {(item.validationStatus === 'pending' || item.validationStatus === 'validated') && (
              <Pressable
                onPress={async () => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                  reportValidateResult(await bulkValidate([item.id], 'rejected'), 'נדחו');
                }}
                style={[styles.qaBtn, { backgroundColor: Colors.dangerLight }]}
              >
                <Text style={[styles.qaBtnText, { color: Colors.danger }]}>❌ דחה</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => handleDuplicate(item)}
              style={[styles.qaBtn, { backgroundColor: Colors.surfaceSecondary }]}
            >
              <Text style={[styles.qaBtnText, { color: Colors.textSecondary }]}>📋 שכפל</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                Alert.alert('מחיקה', 'למחוק שאלה זו?', [
                  { text: 'ביטול', style: 'cancel' },
                  {
                    text: 'מחק',
                    style: 'destructive',
                    onPress: async () => {
                      const result = await deleteQuestion(item.id);
                      Alert.alert(result.ok ? 'נמחק' : 'שגיאת מחיקה', result.ok ? 'השאלה נמחקה גם מ-Supabase.' : result.error ?? 'המחיקה נכשלה.');
                    },
                  },
                ]);
              }}
              style={[styles.qaBtn, { backgroundColor: Colors.dangerLight }]}
            >
              <Text style={[styles.qaBtnText, { color: Colors.danger }]}>🗑️ מחק</Text>
            </Pressable>
          </ScrollView>
        )}
      </Pressable>
    );
  };

  const visibleQuestions = questions.filter(q => q.validationStatus !== 'deleted');
  const pendingCount = visibleQuestions.filter(q => q.validationStatus === 'pending').length;
  const clearFilters = () => {
    setSearch(''); setFilterStatus('all'); setFilterTopicId('all'); setFilterAccess('all'); setFilterType('all');
    setFilterPool('all'); setQualityFilter('all'); setFilterSkill('all'); setFilterSubskill('all');
    setFilterDifficulty('all'); setFilterFamily(''); setFilterReason('all'); setFilterPriority('all'); setFilterClassification('all');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <FlatList
        ListHeaderComponent={<>
      <AdminSyncToolbar
        title="ניהול שאלות"
        subtitle="עריכה, אימות, שיוך לפרקים, פרימיום ופולי תרגול מסונכרנים מול Supabase."
        counters={[
          { label: 'סה״כ שאלות', value: visibleQuestions.length, tone: 'primary' },
          { label: 'מאומתות', value: audit.validated, tone: 'success' },
          { label: 'פרימיום', value: audit.premium, tone: 'warning' },
          { label: 'בעיות איכות', value: audit.qualityIssues, tone: audit.qualityIssues ? 'danger' : 'success' },
        ]}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.auditScroll}
        contentContainerStyle={styles.auditGrid}
      >
        <AuditPill label="מאושרות" value={`${audit.validated}/${visibleQuestions.length}`} color={Colors.success} />
        <AuditPill label="פרימיום" value={audit.premium} color={Colors.warning} />
        <AuditPill label="זמינות לתרגול אדפטיבי" value={audit.adaptive} color={Colors.primary} />
        <AuditPill label="מועמדות לסימולציה לפי תבנית" value={audit.simulationCandidates} color={Colors.accent} />
        <AuditPill label="אינן זמינות במסלולים" value={audit.missingPool} color={audit.missingPool ? Colors.danger : Colors.success} />
        <AuditPill label="בעיות איכות" value={audit.qualityIssues} color={audit.qualityIssues ? Colors.warning : Colors.success} />
        <AuditPill label="קושי ממוצע" value={audit.avgDifficulty} color={Colors.accent} />
      </ScrollView>

      <View style={styles.topicAuditPanel}>
        <View style={styles.topicAuditHeader}>
          <Text style={styles.topicAuditTitle}>בקרת פרקים ושאלות</Text>
          <Text style={styles.topicAuditHint}>לחיצה על פרק מסננת את המאגר</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topicAuditRow}>
          {topicAudit.map(row => {
            const hasIssues = row.qualityIssues > 0 || row.pending > 0 || row.spatialWithoutVisuals > 0;
            return (
              <Pressable
                key={row.topic.id}
                onPress={() => setFilterTopicId(filterTopicId === row.topic.id ? 'all' : row.topic.id)}
                style={[
                  styles.topicAuditCard,
                  { borderColor: hasIssues ? Colors.warning + '66' : row.topic.color + '55' },
                  filterTopicId === row.topic.id && { backgroundColor: row.topic.color + '18', borderColor: row.topic.color },
                ]}
              >
                <Text style={[styles.topicAuditName, { color: row.topic.color }]} numberOfLines={1}>
                  {row.topic.icon} {row.topic.name}
                </Text>
                <View style={styles.topicAuditStats}>
                  <Text style={styles.topicAuditStat}>סה"כ {row.total}</Text>
                  <Text style={styles.topicAuditStat}>מאומתות {row.validated}</Text>
                  <Text style={styles.topicAuditStat}>ממתינות {row.pending}</Text>
                  <Text style={styles.topicAuditStat}>פרימיום {row.premium}</Text>
                </View>
                {(row.qualityIssues > 0 || row.spatialWithoutVisuals > 0) && (
                  <View style={styles.topicAuditWarnings}>
                    {row.qualityIssues > 0 && <Text style={styles.topicAuditWarning}>בעיות איכות {row.qualityIssues}</Text>}
                    {row.spatialWithoutVisuals > 0 && <Text style={styles.topicAuditWarning}>מרחב בלי תמונה {row.spatialWithoutVisuals}</Text>}
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.editorialFilters}>
        <Pressable accessibilityRole="button" style={styles.editorialButton} onPress={() => router.push('/admin/question-coverage')}>
          <Text style={styles.editorialButtonText}>מפת מיומנויות ורמות →</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showEditorialFilters }}
          style={styles.editorialButton} onPress={() => setShowEditorialFilters(value => !value)}>
          <Text style={styles.editorialButtonText}>{showEditorialFilters ? 'הסתר סינון מיומנויות ובקרה' : 'סינון מיומנויות, רמות ותור תיקונים'}</Text>
        </Pressable>
        {isLoadingEditorialMetadata && <ActivityIndicator accessibilityLabel="טוען תיעוד בקרת שאלות" color={Colors.primary} />}
        {editorialMetadataError && <>
          <Text style={styles.editorialWarning}>{editorialMetadataError}</Text>
          <Pressable accessibilityRole="button" style={styles.editorialButton} onPress={() => void loadEditorialMetadata()}><Text style={styles.editorialButtonText}>נסה שוב לטעון את נתוני הבקרה</Text></Pressable>
        </>}
        {showEditorialFilters && <>
          <Text style={styles.editorialLabel}>מיומנות</Text>
          <FilterChoices value={filterSkill} onChange={value => { setFilterSkill(value); setFilterSubskill('all'); }}
            options={[['all', 'כל המיומנויות'], ...availableSkills.map(skill => [skill.id, skill.label] as [string, string])]} />
          {availableSubskills.length > 0 && <>
            <Text style={styles.editorialLabel}>תת־מיומנות</Text>
            <FilterChoices value={filterSubskill} onChange={setFilterSubskill}
              options={[['all', 'כל תתי־המיומנויות'], ...availableSubskills.map(skill => [skill.id, skill.label] as [string, string])]} />
          </>}
          <Text style={styles.editorialLabel}>רמת קושי עריכתית</Text>
          <FilterChoices value={String(filterDifficulty)} onChange={value => setFilterDifficulty(value === 'all' ? 'all' : Number(value))}
            options={[['all', 'כל הרמות'], ...Array.from({ length: 10 }, (_, i) => [String(i + 1), String(i + 1)] as [string, string])]} />
          <TextInput accessibilityLabel="סינון לפי מזהה משפחת שאלות" style={styles.familyInput} value={filterFamily} onChangeText={setFilterFamily}
            placeholder="חיפוש לפי מזהה משפחה" placeholderTextColor={Colors.textTertiary} textAlign="right" autoCapitalize="none" />
          <Text style={styles.editorialLabel}>מצב המיפוי</Text>
          <FilterChoices value={filterClassification} onChange={value => setFilterClassification(parseQuestionClassificationFilter(value) ?? 'all')} options={[
            ['all', 'כל המיפויים'], ['reviewed', 'נבדק'], ['rule_based', 'לפי כללים'], ['needs_review', 'דורש בדיקה'], ['unclassified', 'ללא מיפוי'],
          ]} />
          <Text style={styles.editorialLabel}>עדיפות טיפול</Text>
          <FilterChoices value={filterPriority} onChange={value => setFilterPriority(value as EditorialPriority | 'all')}
            options={[['all', 'כל העדיפויות'], ...Object.entries(EDITORIAL_PRIORITY_LABELS)]} />
          <Text style={styles.editorialLabel}>סיבת בדיקה או המתנה</Text>
          <FilterChoices value={filterReason} onChange={setFilterReason} options={[
            ['all', 'כל הסיבות'], ['unrecorded', 'טרם תועד'], ...EDITORIAL_REASONS.map(reason => [reason.id, reason.label] as [string, string]),
          ]} />
          <Text style={styles.editorialText}>מסנני הסיבות והעדיפות נשענים על תיעוד הבקרה. השלמת תיקון אינה משנה את סטטוס הפרסום.</Text>
        </>}
        <Pressable accessibilityRole="button" style={styles.editorialButton} onPress={clearFilters}><Text style={styles.editorialButtonText}>נקה את כל המסננים</Text></Pressable>
      </View>

      {/* Search */}
      <View style={styles.searchBar}>
        <TextInput
          style={styles.searchInput}
          placeholder="🔍 חיפוש בשאלות ובהסברים..."
          placeholderTextColor={Colors.textTertiary}
          value={search}
          onChangeText={setSearch}
          textAlign="right"
          clearButtonMode="while-editing"
        />
      </View>

      {/* Status filter — horizontal scroll */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScrollWrap}
        contentContainerStyle={styles.filterRow}
      >
        {(['all', 'validated', 'pending', 'draft', 'rejected'] as const).map(s => (
          <Pressable
            key={s}
            onPress={() => setFilterStatus(s)}
            style={[
              styles.filterChip,
              filterStatus === s && (s === 'all'
                ? styles.filterChipActive
                : { backgroundColor: STATUS_COLORS[s], borderColor: STATUS_COLORS[s] }),
            ]}
          >
            <Text style={[styles.filterChipText, filterStatus === s && { color: '#fff' }]}>
              {s === 'all' ? 'הכל' : STATUS_LABELS[s]}
              {s === 'pending' && pendingCount > 0 ? ` (${pendingCount})` : ''}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScrollWrap}
        contentContainerStyle={styles.filterRow}
      >
        {([
          ['all', 'כל הגישות'],
          ['free', 'חינמי'],
          ['premium', 'פרימיום'],
        ] as Array<[AccessLevel | 'all', string]>).map(([value, label]) => (
          <Pressable
            key={value}
            onPress={() => setFilterAccess(value)}
            style={[styles.filterChip, filterAccess === value && styles.filterChipActive]}
          >
            <Text style={[styles.filterChipText, filterAccess === value && { color: '#fff' }]}>{label}</Text>
          </Pressable>
        ))}
        {([
          ['all', 'כל הסוגים'],
          ['quantitative', TYPE_LABELS.quantitative ?? 'כמותי'],
          ['logic', TYPE_LABELS.logic ?? 'לוגי'],
          ['verbal', TYPE_LABELS.verbal ?? 'מילולי'],
          ['shapes', TYPE_LABELS.shapes ?? 'מרחבי'],
          ['fill_in_the_blank', TYPE_LABELS.fill_in_the_blank ?? 'השלמה'],
        ] as Array<[QuestionType | 'all', string]>).map(([value, label]) => (
          <Pressable
            key={value}
            onPress={() => setFilterType(value)}
            style={[styles.filterChip, filterType === value && styles.filterChipActive]}
          >
            <Text style={[styles.filterChipText, filterType === value && { color: '#fff' }]}>{label}</Text>
          </Pressable>
        ))}
        {([
          ['all', 'כל השיוכים'],
          ['adaptive', 'זמינות לתרגול אדפטיבי'],
          ['general', 'זמינות לתרגול רגיל'],
          ['freeGeneral', 'תרגול רגיל בחינם'],
          ['freeAdaptive', 'תרגול אדפטיבי בחינם'],
          ['simulation', 'מועמדות לסימולציה לפי תבנית'],
          ['smartAssigned', 'סימון שיוך חכם — ניהולי'],
          ['missing', 'אינן זמינות במסלולים'],
        ] as Array<[typeof filterPool, string]>).map(([value, label]) => (
          <Pressable
            key={value}
            onPress={() => setFilterPool(value)}
            style={[styles.filterChip, filterPool === value && styles.filterChipActive]}
          >
            <Text style={[styles.filterChipText, filterPool === value && { color: '#fff' }]}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScrollWrap}
        contentContainerStyle={styles.filterRow}
      >
        {([
          ['all', 'כל השאלות'],
          ['missingExplanation', 'בלי הסבר תקין'],
          ['weakOptions', 'מעט אפשרויות'],
          ['invalidAnswer', 'תשובה בעייתית'],
          ['difficulty', 'קושי חריג'],
        ] as Array<[QualityFilter, string]>).map(([value, label]) => (
          <Pressable
            key={value}
            onPress={() => setQualityFilter(value)}
            style={[styles.filterChip, qualityFilter === value && styles.filterChipActive]}
          >
            <Text style={[styles.filterChipText, qualityFilter === value && { color: '#fff' }]}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Topic filter + sort — horizontal scroll */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScrollWrap}
        contentContainerStyle={styles.filterRow}
      >
        <Pressable
          onPress={() => setFilterTopicId('all')}
          style={[styles.filterChip, filterTopicId === 'all' && styles.filterChipActive]}
        >
          <Text style={[styles.filterChipText, filterTopicId === 'all' && { color: '#fff' }]}>
            📚 כל הנושאים
          </Text>
        </Pressable>
        {topics.map(t => (
          <Pressable
            key={t.id}
            onPress={() => setFilterTopicId(filterTopicId === t.id ? 'all' : t.id)}
            style={[
              styles.filterChip,
              filterTopicId === t.id && { backgroundColor: t.color, borderColor: t.color },
            ]}
          >
            <Text style={[styles.filterChipText, filterTopicId === t.id && { color: '#fff' }]}>
              {t.icon} {t.name}
            </Text>
          </Pressable>
        ))}
        <Pressable
          onPress={() => setSortIdx(i => (i + 1) % SORT_OPTIONS.length)}
          style={styles.sortChip}
        >
          <Text style={styles.filterChipText}>⇅ {SORT_OPTIONS[sortIdx]}</Text>
        </Pressable>
      </ScrollView>

      {/* Bulk mode bar — horizontal scroll */}
      {bulkMode && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bulkBarWrap}
          contentContainerStyle={styles.bulkBar}
        >
          <Pressable onPress={() => { clearSelection(); setBulkMode(false); }} style={styles.bulkCancel}>
            <Text style={styles.bulkCancelText}>✕ ביטול</Text>
          </Pressable>
          <Text style={styles.bulkCount}>{selectedQuestionIds.length} נבחרו</Text>
          <Pressable onPress={() => selectAll(filtered.map(q => q.id))} style={styles.bulkAction}>
            <Text style={styles.bulkActionText}>בחר הכל</Text>
          </Pressable>
          <Pressable onPress={() => handleBulkAction('approve')} style={[styles.bulkAction, { backgroundColor: Colors.successLight }]}>
            <Text style={[styles.bulkActionText, { color: Colors.success }]}>✅ אשר</Text>
          </Pressable>
          <Pressable onPress={() => handleBulkAction('reject')} style={[styles.bulkAction, { backgroundColor: Colors.dangerLight }]}>
            <Text style={[styles.bulkActionText, { color: Colors.danger }]}>❌ דחה</Text>
          </Pressable>
          <Pressable onPress={() => handleBulkAction('delete')} style={[styles.bulkAction, { backgroundColor: Colors.dangerLight }]}>
            <Text style={[styles.bulkActionText, { color: Colors.danger }]}>🗑️ מחק</Text>
          </Pressable>
        </ScrollView>
      )}

      {bulkMode && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bulkBarWrap}
          contentContainerStyle={styles.bulkBar}
        >
          <Pressable onPress={() => applyBulkAccess('premium')} style={[styles.bulkAction, { backgroundColor: Colors.warningLight }]}>
            <Text style={[styles.bulkActionText, { color: Colors.warning }]}>פרימיום</Text>
          </Pressable>
          <Pressable onPress={() => applyBulkAccess('free')} style={[styles.bulkAction, { backgroundColor: Colors.successLight }]}>
            <Text style={[styles.bulkActionText, { color: Colors.success }]}>חינמי</Text>
          </Pressable>
          <Pressable onPress={() => applyBulkPool(true, true)} style={[styles.bulkAction, { backgroundColor: Colors.primaryLighter }]}>
            <Text style={[styles.bulkActionText, { color: Colors.primary }]}>כללי + סימון חכם</Text>
          </Pressable>
          <Pressable onPress={() => applyBulkPool(false, true)} style={[styles.bulkAction, { backgroundColor: Colors.surfaceSecondary }]}>
            <Text style={[styles.bulkActionText, { color: Colors.textSecondary }]}>כללי ללא סימון חכם</Text>
          </Pressable>
        </ScrollView>
      )}

      {/* Count + pending indicator */}
      <View style={styles.summaryRow}>
        <Text style={styles.resultCount}>{filtered.length} מתוך {questions.length} שאלות</Text>
        {pendingCount > 0 && (
          <Text style={styles.pendingIndicator}>⏳ {pendingCount} ממתינות לאישור</Text>
        )}
      </View>

        </>}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        data={filtered}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 80 }]}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        ListEmptyComponent={<Text style={styles.editorialText}>{editorialMetadataError && (filterReason !== 'all' || filterPriority !== 'all') ? 'לא ניתן להסיק שאין תוצאות עד שנטענים נתוני הבקרה.' : 'אין שאלות שמתאימות למסננים שנבחרו.'}</Text>}
      />

      {/* FAB — respects safe area */}
      {!bulkMode && (
        <Pressable
          onPress={() => router.push({ pathname: '/admin/question-editor', params: { mode: 'add' } })}
          style={[styles.fab, { bottom: Math.max(24, insets.bottom + 16) }]}
        >
          <Text style={styles.fabText}>+</Text>
        </Pressable>
      )}
    </SafeAreaView>
  );
}

function AuditPill({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <View style={[styles.auditPill, { borderColor: color + '55', backgroundColor: color + '12' }]}>
      <Text style={[styles.auditValue, { color }]}>{value}</Text>
      <Text style={styles.auditLabel}>{label}</Text>
    </View>
  );
}

function FilterChoices({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: Array<[string, string]> }) {
  return <View style={styles.editorialChoices}>{options.map(([id, label]) => <Pressable key={id}
    accessibilityRole="button" accessibilityState={{ selected: value === id }} onPress={() => onChange(id)}
    style={[styles.filterChip, { minHeight: 44, justifyContent: 'center', maxWidth: '100%' }, value === id && styles.filterChipActive]}>
    <Text style={[styles.filterChipText, value === id && { color: '#fff' }]}>{label}</Text>
  </Pressable>)}</View>;
}

function QuestionAssetPreview({ question }: { question: Question }) {
  const hasQuestionImage = !!question.mediaUrl;
  const hasOptionImages = question.options.some(option => !!option.imageUrl);
  const hasExplanationImage = !!question.explanationImageUrl;
  const shouldShow = hasQuestionImage || hasOptionImages || hasExplanationImage || !!question.explanation?.trim();
  if (!shouldShow) return null;

  return (
    <View style={styles.previewPanel}>
      <View style={styles.previewHeader}>
        <Text style={styles.previewTitle}>תצוגה מלאה לפני פרסום</Text>
        <Text style={styles.previewHint}>שאלה, תשובות, תשובה נכונה והסבר כפי שהמשתמש יקבל</Text>
      </View>

      <View style={styles.previewGrid}>
        <View style={styles.previewMain}>
          <Text style={styles.previewLabel}>תמונת השאלה</Text>
          <VisualImage uri={question.mediaUrl} style={styles.questionPreviewImage} fallbackLabel="אין תמונת שאלה" />
        </View>

        <View style={styles.previewOptions}>
          <Text style={styles.previewLabel}>תמונות התשובות</Text>
          <View style={styles.optionPreviewGrid}>
            {question.options.map(option => (
              <View key={option.id} style={[styles.optionPreviewCard, option.isCorrect && styles.optionPreviewCorrect]}>
                <View style={styles.optionPreviewTop}>
                  <Text style={[styles.optionPreviewId, option.isCorrect && styles.optionPreviewCorrectText]}>
                    {option.id.toUpperCase()}
                  </Text>
                  {option.isCorrect && <Text style={styles.correctBadge}>נכונה</Text>}
                </View>
                <VisualImage uri={option.imageUrl} style={styles.optionPreviewImage} fallbackLabel="אין תמונה" />
                {!!option.text?.trim() && (
                  <Text
                    style={[styles.optionPreviewText, { textAlign: ta(option.text), writingDirection: detectDir(option.text) }]}
                    numberOfLines={2}
                  >
                    {formatQuestionText(option.text)}
                  </Text>
                )}
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={styles.explanationPreview}>
        <View style={styles.explanationPreviewTextWrap}>
          <Text style={styles.previewLabel}>הסבר למשתמש</Text>
          <Text
            style={[styles.explanationPreviewText, { textAlign: ta(question.explanation), writingDirection: detectDir(question.explanation) }]}
            numberOfLines={5}
          >
            {formatQuestionText(question.explanation?.trim() || 'אין הסבר')}
          </Text>
        </View>
        <VisualImage uri={question.explanationImageUrl} style={styles.explanationPreviewImage} fallbackLabel="אין תמונת הסבר" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  editorialFilters: { margin: 16, padding: 12, gap: 10, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, minWidth: 0, maxWidth: '100%' },
  editorialChoices: { direction: 'ltr',  flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  editorialButton: { direction: 'ltr',  minHeight: 44, padding: 10, backgroundColor: Colors.primaryLighter, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  editorialButtonText: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 14, lineHeight: 22, textAlign: 'center', writingDirection: 'rtl' },
  editorialLabel: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 14, textAlign: 'right', writingDirection: 'rtl' },
  editorialText: { color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: 13, lineHeight: 21, textAlign: 'right', writingDirection: 'rtl' },
  editorialWarning: { color: Colors.warning, fontFamily: FontFamily.medium, fontSize: 14, lineHeight: 22, textAlign: 'right', writingDirection: 'rtl' },
  familyInput: { minHeight: 44, color: Colors.text, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md, padding: 10, fontFamily: FontFamily.regular },
  safe: { flex: 1, backgroundColor: Colors.background, writingDirection: 'rtl' },

  auditScroll: { maxHeight: 76, borderBottomWidth: 1, borderBottomColor: Colors.border },
  auditGrid: { direction: 'ltr',  flexDirection: 'row-reverse', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  auditPill: { direction: 'ltr',  minWidth: 96, borderRadius: Radius.lg, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'flex-end' },
  auditValue: { fontFamily: FontFamily.bold, fontSize: FontSize.base },
  auditLabel: { fontFamily: FontFamily.regular, fontSize: 10, color: Colors.textTertiary, marginTop: 2, textAlign: 'right', writingDirection: 'rtl' },

  topicAuditPanel: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingVertical: 10,
    writingDirection: 'rtl',
  },
  topicAuditHeader: { direction: 'ltr',  paddingHorizontal: 14, marginBottom: 8, alignItems: 'flex-end' },
  topicAuditTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text, textAlign: 'right', writingDirection: 'rtl' },
  topicAuditHint: { fontFamily: FontFamily.regular, fontSize: 10, color: Colors.textTertiary, textAlign: 'right', marginTop: 2, writingDirection: 'rtl' },
  topicAuditRow: { direction: 'ltr',  flexDirection: 'row-reverse', gap: 8, paddingHorizontal: 12 },
  topicAuditCard: { direction: 'ltr', 
    width: 168,
    borderRadius: Radius.lg,
    borderWidth: 1,
    backgroundColor: Colors.surfaceSecondary,
    padding: 10,
    alignItems: 'flex-end',
  },
  topicAuditName: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, textAlign: 'right', writingDirection: 'rtl', marginBottom: 6 },
  topicAuditStats: { direction: 'ltr',  alignItems: 'flex-end', gap: 2 },
  topicAuditStat: { fontFamily: FontFamily.regular, fontSize: 10, color: Colors.textSecondary, textAlign: 'right', writingDirection: 'rtl' },
  topicAuditWarnings: { direction: 'ltr',  marginTop: 7, gap: 4, alignItems: 'flex-end' },
  topicAuditWarning: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: Colors.warning,
    backgroundColor: Colors.warningLight,
    borderRadius: Radius.full,
    paddingHorizontal: 7,
    paddingVertical: 3,
    textAlign: 'right',
    overflow: 'hidden',
  },

  searchBar: { padding: 12, paddingBottom: 8 },
  searchInput: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: 12,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.text,
    borderWidth: 1,
    borderColor: Colors.border,
    writingDirection: 'rtl',
    textAlign: 'right',
  },

  filterScrollWrap: { maxHeight: 44 },
  filterRow: { direction: 'ltr',  paddingHorizontal: 12, paddingVertical: 6, gap: 6, flexDirection: 'row-reverse' },

  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterChipText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },

  sortChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  bulkBarWrap: { backgroundColor: '#0F172A', maxHeight: 52 },
  bulkBar: { direction: 'ltr',  paddingHorizontal: 10, paddingVertical: 10, gap: 8, flexDirection: 'row-reverse', alignItems: 'center' },
  bulkCancel: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.md, backgroundColor: 'rgba(255,255,255,0.1)' },
  bulkCancelText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: '#94A3B8' },
  bulkCount: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#fff', paddingHorizontal: 6 },
  bulkAction: {
    backgroundColor: Colors.primaryLighter,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  bulkActionText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.primary },

  summaryRow: { direction: 'ltr',  flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 4 },
  resultCount: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary },
  pendingIndicator: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.warning },

  list: { paddingHorizontal: 12 },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    padding: 14,
    ...Shadow.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardSelected: { borderColor: Colors.primary, borderWidth: 2, backgroundColor: Colors.primaryLighter },

  cardHeader: { direction: 'ltr',  flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs },
  diffBadge: { borderRadius: Radius.full, paddingHorizontal: 8, paddingVertical: 2 },
  diffText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs },
  eloText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary, flex: 1, textAlign: 'right' },
  accessBadge: { fontSize: 12 },
  checkCircle: { direction: 'ltr', 
    width: 24, height: 24, borderRadius: 12,
    borderWidth: 2, borderColor: Colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  checkCircleActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  checkMark: { fontFamily: FontFamily.bold, fontSize: 12, color: '#fff' },

  questionTextRow: { direction: 'ltr',  flexDirection: 'row-reverse', alignItems: 'flex-start', marginBottom: 8, gap: 6 },
  questionText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.text, lineHeight: 20 },
  imageBadge: { fontSize: 14 },
  qualityRow: { direction: 'ltr',  flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  qualityBadge: { borderRadius: Radius.full, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: Colors.warningLight, borderWidth: 1, borderColor: Colors.warning + '44' },
  qualityBadgeText: { fontFamily: FontFamily.bold, fontSize: 10, color: Colors.warning, textAlign: 'right' },

  previewPanel: {
    marginTop: 12,
    marginBottom: 10,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.background2,
    padding: 12,
    gap: 12,
    writingDirection: 'rtl',
  },
  previewHeader: { direction: 'ltr',  alignItems: 'flex-end', gap: 2 },
  previewTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.text,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  previewHint: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  previewGrid: { direction: 'ltr',  flexDirection: 'row-reverse', gap: 12, flexWrap: 'wrap' },
  previewMain: { direction: 'ltr',  flexGrow: 1, flexBasis: 280, minWidth: 240, alignItems: 'flex-end', gap: 6 },
  previewOptions: { direction: 'ltr',  flexGrow: 2, flexBasis: 420, minWidth: 280, alignItems: 'flex-end', gap: 6 },
  previewLabel: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primaryLight,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  questionPreviewImage: {
    width: '100%',
    height: 220,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.backgroundDark,
  },
  optionPreviewGrid: { direction: 'ltr',  width: '100%', flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  optionPreviewCard: {
    flexGrow: 1,
    flexBasis: 145,
    minWidth: 135,
    maxWidth: 220,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    padding: 8,
    gap: 6,
  },
  optionPreviewCorrect: { borderColor: Colors.success, backgroundColor: Colors.successLight },
  optionPreviewTop: { direction: 'ltr', 
    minHeight: 20,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  optionPreviewId: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.textSecondary },
  optionPreviewCorrectText: { color: Colors.success },
  correctBadge: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: Colors.success,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  optionPreviewImage: {
    width: '100%',
    height: 104,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.backgroundDark,
  },
  optionPreviewText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    minHeight: 18,
  },
  explanationPreview: { direction: 'ltr',  flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12, alignItems: 'stretch' },
  explanationPreviewTextWrap: { direction: 'ltr',  flex: 2, minWidth: 260, alignItems: 'flex-end', gap: 6 },
  explanationPreviewText: {
    width: '100%',
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  explanationPreviewImage: {
    flex: 1,
    minWidth: 220,
    height: 150,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.backgroundDark,
  },

  cardFooter: { direction: 'ltr',  flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  footerMeta: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textTertiary },
  topicPill: { borderRadius: Radius.full, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
  topicPillText: { fontFamily: FontFamily.medium, fontSize: 11 },
  visibilityPanel: { direction: 'ltr', 
    marginTop: 10,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    padding: 9,
    alignItems: 'flex-end',
  },
  visibilityText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.text,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  performanceRow: { direction: 'ltr', 
    marginTop: 6,
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 6,
  },
  performanceText: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: Colors.textSecondary,
    backgroundColor: Colors.surfaceStrong,
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
    textAlign: 'right',
  },

  quickActionsScroll: { marginTop: 8, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 8 },
  quickActionsContent: { direction: 'ltr',  flexDirection: 'row-reverse', gap: 6 },
  qaBtn: { borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 7 },
  qaBtnText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs },

  fab: { direction: 'ltr', 
    position: 'absolute',
    left: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.primary,
  },
  fabText: { fontFamily: FontFamily.bold, fontSize: 28, color: '#fff', lineHeight: 32 },
});
