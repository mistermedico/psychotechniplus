import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Switch, useWindowDimensions, View } from 'react-native';
import { Text, TextInput } from "../../components/HebrewText";
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAdminStore } from '../../store/adminStore';
import { TAXONOMY_DOMAINS, TAXONOMY_SKILLS, TAXONOMY_SUBSKILLS } from '../../data/questionTaxonomy';
import { buildSkillCoverage, isPublicPracticeTopic, questionMatchesClassification, skillCoverageDrilldownFilters } from '../../utils/questionEditorial';
import type { SkillCoverageCell, SkillCoverageMetric } from '../../utils/questionEditorial';
import { Colors } from '../../constants/colors';
import { FontFamily, Radius } from '../../constants/theme';
import AdminSyncToolbar from '../../components/AdminSyncToolbar';

type Metric = SkillCoverageMetric;
type CoverageRow = {
  id: string; label: string; domainId: string; domainLabel: string; skillId?: string; subskillId?: string;
  cells: SkillCoverageCell[];
};
const METRIC_LABELS: Record<Metric, string> = {
  general: 'זמינות לתרגול רגיל', adaptive: 'זמינות לתרגול אדפטיבי', freeGeneral: 'תרגול רגיל בחינם',
  freeAdaptive: 'תרגול אדפטיבי בחינם', simulationCandidates: 'מועמדות לסימולציה לפי תבנית', approved: 'מאושרות',
};

export default function QuestionCoverage() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { questions, topics, targets, premiumConfig, practiceSettings } = useAdminStore();
  const [domainId, setDomainId] = useState('all');
  const [skillId, setSkillId] = useState('all');
  const [groupBy, setGroupBy] = useState<'skill' | 'subskill'>('skill');
  const [metric, setMetric] = useState<Metric>('general');
  const [onlyReviewed, setOnlyReviewed] = useState(false);
  const [search, setSearch] = useState('');
  const domainIds = useMemo(() => domainId === 'all'
    ? topics.filter(topic => isPublicPracticeTopic(topic, targets)).map(topic => topic.id) : [domainId], [topics, targets, domainId]);
  const relevantSkills = TAXONOMY_SKILLS.filter(skill => domainIds.includes(skill.domainId));
  const context = useMemo(() => ({ topics, targets, premiumConfig, practiceSettings }), [topics, targets, premiumConfig, practiceSettings]);
  const scopedQuestions = useMemo(() => questions.filter(question => domainIds.includes(question.topicId)
    && question.validationStatus !== 'deleted' && questionMatchesClassification(question, onlyReviewed ? 'reviewed' : 'all')),
  [questions, domainIds, onlyReviewed]);
  const coverage = useMemo(() => buildSkillCoverage(scopedQuestions, context), [scopedQuestions, context]);
  const rows = useMemo(() => {
    const definitions = groupBy === 'skill'
      ? relevantSkills.filter(skill => skillId === 'all' || skill.id === skillId).map(skill => ({ id: skill.id, label: skill.label, domainId: skill.domainId, skillId: skill.id, subskillId: undefined as string | undefined }))
      : TAXONOMY_SUBSKILLS.flatMap(subskill => {
        const skill = relevantSkills.find(item => item.id === subskill.skillId);
        return skill && (skillId === 'all' || skill.id === skillId) ? [{ id: subskill.id, label: `${skill.label} · ${subskill.label}`, domainId: skill.domainId, skillId: skill.id, subskillId: subskill.id }] : [];
      });
    // Build the full catalog × ten levels. An entirely empty cell must remain
    // visible; deriving rows only from questions would hide the actual gaps.
    const result: CoverageRow[] = definitions.map(definition => ({
      ...definition,
      domainLabel: TAXONOMY_DOMAINS.find(domain => domain.id === definition.domainId)?.label ?? definition.domainId,
      cells: Array.from({ length: 10 }, (_, index) => {
        const difficulty = index + 1;
        const matching = coverage.filter(cell => cell.skillId === definition.skillId && cell.difficulty === difficulty
          && (!definition.subskillId || cell.subskillId === definition.subskillId));
        const empty: SkillCoverageCell = { skillId: definition.skillId, subskillId: definition.subskillId ?? '', difficulty,
          total: 0, approved: 0, pending: 0, general: 0, adaptive: 0, smart: 0, freeGeneral: 0, freeAdaptive: 0,
          simulationCandidates: 0, smartAssigned: 0, families: 0, simulationFamilies: 0, unconfirmed: 0 };
        return matching.reduce((sum, cell) => ({ ...sum, total: sum.total + cell.total, approved: sum.approved + cell.approved,
          pending: sum.pending + cell.pending, general: sum.general + cell.general, adaptive: sum.adaptive + cell.adaptive,
          smart: sum.smart + cell.smart, freeGeneral: sum.freeGeneral + cell.freeGeneral, freeAdaptive: sum.freeAdaptive + cell.freeAdaptive,
          simulationCandidates: sum.simulationCandidates + cell.simulationCandidates, smartAssigned: sum.smartAssigned + cell.smartAssigned,
          families: sum.families + cell.families, simulationFamilies: sum.simulationFamilies + cell.simulationFamilies,
          unconfirmed: sum.unconfirmed + cell.unconfirmed }), empty);
      }),
    }));
    return result.filter(row => !search.trim() || `${row.label} ${row.domainLabel}`.includes(search.trim()));
  }, [coverage, relevantSkills, skillId, groupBy, search]);
  const missingTaxonomy = scopedQuestions.filter(question => !question.taxonomy).length;
  const approved = scopedQuestions.filter(question => question.validationStatus === 'validated').length;
  const pending = scopedQuestions.filter(question => question.validationStatus === 'pending').length;
  const confirmed = scopedQuestions.filter(question => question.taxonomy?.classificationStatus === 'reviewed').length;
  const selectedTopic = topics.find(topic => topic.id === domainId);
  const openCell = (row: CoverageRow, difficulty: number, pendingOnly = false) => {
    router.push({ pathname: '/admin/questions', params: skillCoverageDrilldownFilters({
      domainId: row.domainId, skillId: row.skillId ?? '', subskillId: row.subskillId, difficulty, metric, onlyReviewed, pendingOnly,
    }) });
  };

  const header = <View style={styles.header}>
    <AdminSyncToolbar title="מפת מיומנויות ורמות" subtitle="כיסוי סמנטי, זמינות לתרגול ושאלות שממתינות לטיפול."
      counters={[{ label: 'מאושרות בתחום', value: approved, tone: 'success' }, { label: 'ממתינות בתחום', value: pending, tone: 'warning' },
        { label: 'מיפוי נבדק', value: confirmed, tone: 'primary' }]} />
    <Text style={styles.body}>כל רמה היא דירוג עריכתי. הספירות מוצגות גם בתאים ריקים, ואינן קובעות יעד כמותי או מעידות שהקושי כבר כויל מנתוני שימוש.</Text>
    <Text style={styles.label}>תחום</Text>
    <View style={styles.wrap}>
      <Choice label="כל התחומים הגלויים" selected={domainId === 'all'} onPress={() => { setDomainId('all'); setSkillId('all'); }} />
      {TAXONOMY_DOMAINS.filter(domain => topics.some(topic => topic.id === domain.id)).map(domain => <Choice key={domain.id}
        label={`${domain.label}${topics.some(topic => topic.id === domain.id && !isPublicPracticeTopic(topic, targets)) ? ' · אינו גלוי בתרגול' : ''}`}
        selected={domainId === domain.id} onPress={() => { setDomainId(domain.id); setSkillId('all'); }} />)}
    </View>
    {selectedTopic && !isPublicPracticeTopic(selectedTopic, targets) && <Text style={styles.warning}>נושא זה אינו גלוי בבחירת התרגול הרגיל והאדפטיבי. תאים ריקים בתרגולים האלה אינם פער במסלול גלוי. מועמדות לסימולציה נבדקת בנפרד, לפי שיוך למסלול ותבנית.</Text>}
    {domainId === 'all' && domainIds.length === 0 && <Text style={styles.warning}>אין כרגע נושאים במסלול תרגול גלוי. אפשר לבחור תחום בנפרד כדי לבדוק את המיפוי והשאלות שבו.</Text>}
    <Text style={styles.label}>מיומנות</Text>
    <View style={styles.wrap}>
      <Choice label="כל המיומנויות" selected={skillId === 'all'} onPress={() => setSkillId('all')} />
      {relevantSkills.map(skill => <Choice key={skill.id} label={skill.label} selected={skillId === skill.id} onPress={() => setSkillId(skill.id)} />)}
    </View>
    <Text style={styles.label}>פירוט המפה</Text>
    <View style={styles.wrap}>
      <Choice label="מיומנות × רמה" selected={groupBy === 'skill'} onPress={() => setGroupBy('skill')} />
      <Choice label="תת־מיומנות × רמה" selected={groupBy === 'subskill'} onPress={() => setGroupBy('subskill')} />
    </View>
    <Text style={styles.label}>איזו ספירה להציג?</Text>
    <View style={styles.wrap}>
      {(Object.entries(METRIC_LABELS) as Array<[Metric, string]>).map(([value, label]) => <Choice key={value} label={label} selected={metric === value} onPress={() => setMetric(value)} />)}
    </View>
    <Text style={styles.note}>תרגול רגיל ואדפטיבי משתמשים במאגר הכללי. הזמינות כוללת תקינות, אישור, מסלול ונושא גלויים, הרשאות מצב התרגול ותקרת קושי בחינם. סימון השיוך החכם הישן הוא שדה ניהולי נפרד, ואינו קובע את הספירות האלה.</Text>
    <Text style={styles.note}>סימולציות דורשות פרימיום. ספירת המועמדות מתייחסת לשאלות מאושרות ותקינות במסלול הפסיכוטכני הגלוי; התבנית וההחרגות קובעות אם שאלה תיבחר ואם אפשר להרכיב מבחן מלא. היסטוריה ומכסת חשבון עשויות לצמצם גם את התרגול בפועל.</Text>
    <View style={styles.toggleRow}>
      <Switch accessibilityLabel="הצג רק שאלות שהמיפוי שלהן נבדק" value={onlyReviewed} onValueChange={setOnlyReviewed} />
      <Text style={[styles.body, { flex: 1 }]}>רק מיפויים שנבדקו</Text>
    </View>
    {!onlyReviewed && <Text style={styles.note}>המפה כוללת גם מיפויים לפי כללים ומיפויים שדורשים בדיקה. בכל קבוצה מצוין כמה מהם טרם אושרו.</Text>}
    {missingTaxonomy > 0 && <Text style={styles.warning}>{missingTaxonomy} שאלות בתחום עדיין ללא מיפוי, ולכן אינן משויכות לתאי מיומנויות במפה.</Text>}
    <TextInput accessibilityLabel="חיפוש במפת המיומנויות" value={search} onChangeText={setSearch} style={styles.search}
      placeholder="חיפוש מיומנות או תת־מיומנות" placeholderTextColor={Colors.textTertiary} textAlign="right" />
    <Text style={styles.note}>{rows.length} קבוצות · לחיצה על ספירה פותחת את השאלות המתאימות. לחיצה על ממתינות פותחת את תור הטיפול באותו תא.</Text>
  </View>;

  return <SafeAreaView edges={['bottom']} style={styles.safe}>
    <FlatList data={rows} keyExtractor={row => row.id} ListHeaderComponent={header}
      contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: insets.bottom + 28 }} keyboardShouldPersistTaps="handled"
      ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
      ListEmptyComponent={<Text style={styles.note}>לא נמצאו מיומנויות שתואמות לחיפוש.</Text>}
      renderItem={({ item: row }) => <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>{row.label}</Text>
        <Text style={styles.note}>{row.domainLabel}</Text>
        <Text style={styles.note}>מיפויים שטרם אושרו: {row.cells.reduce((sum, cell) => sum + cell.unconfirmed, 0)}</Text>
        <View style={styles.levelGrid}>
          {row.cells.map(cell => <View key={cell.difficulty} style={[styles.cell, { width: width >= 600 ? '18.5%' : '47.5%' }]}>
            <Pressable accessibilityRole="button" onPress={() => openCell(row, cell.difficulty)} style={styles.cellMain}
              accessibilityLabel={`${row.label}, רמה ${cell.difficulty}, ${cell[metric]} ${METRIC_LABELS[metric]}, ${metric === 'simulationCandidates' ? cell.simulationFamilies : cell.families} משפחות ${metric === 'simulationCandidates' ? 'מועמדות לסימולציה' : 'בתרגול רגיל ואדפטיבי'}`}>
              <Text style={styles.level}>רמה {cell.difficulty}</Text>
              <Text style={[styles.count, cell[metric] === 0 && { color: Colors.warning }]}>{cell[metric]}</Text>
              <Text style={styles.cellLabel}>{METRIC_LABELS[metric]}</Text>
              <Text style={styles.cellLabel}>{metric === 'simulationCandidates' ? cell.simulationFamilies : cell.families} משפחות {metric === 'simulationCandidates' ? 'מועמדות לסימולציה' : 'בתרגול רגיל ואדפטיבי'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => openCell(row, cell.difficulty, true)} style={styles.pendingButton}
              accessibilityLabel={`${cell.pending} שאלות ממתינות, ${row.label}, רמה ${cell.difficulty}`}>
              <Text style={styles.pendingText}>{cell.pending} ממתינות</Text>
            </Pressable>
          </View>)}
        </View>
      </View>} />
  </SafeAreaView>;
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, selected && styles.selected]}>
    <Text style={styles.choiceText}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: { gap: 12, paddingBottom: 20, minWidth: 0, maxWidth: '100%' },
  title: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 19, lineHeight: 27, textAlign: 'right', writingDirection: 'rtl' },
  label: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 15, textAlign: 'right', writingDirection: 'rtl' },
  body: { color: Colors.text, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 24, textAlign: 'right', writingDirection: 'rtl' },
  note: { color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: 13, lineHeight: 21, textAlign: 'right', writingDirection: 'rtl' },
  warning: { color: Colors.warning, fontFamily: FontFamily.medium, fontSize: 14, lineHeight: 23, textAlign: 'right', writingDirection: 'rtl' },
  wrap: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, maxWidth: '100%', padding: 10, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md, justifyContent: 'center' },
  selected: { borderColor: Colors.primary, backgroundColor: Colors.primaryLighter },
  choiceText: { color: Colors.text, fontFamily: FontFamily.medium, fontSize: 13, lineHeight: 20, textAlign: 'right', writingDirection: 'rtl' },
  toggleRow: { direction: 'ltr', flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  search: { minHeight: 48, padding: 12, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.borderStrong, color: Colors.text, fontFamily: FontFamily.regular, fontSize: 15 },
  card: { backgroundColor: Colors.surfaceSecondary, padding: 14, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg, gap: 8, minWidth: 0 },
  levelGrid: { direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginTop: 8 },
  cell: { borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md, overflow: 'hidden' },
  cellMain: { direction: 'ltr', minHeight: 128, alignItems: 'center', justifyContent: 'center', padding: 8, gap: 4 },
  level: { color: Colors.textSecondary, fontFamily: FontFamily.medium, fontSize: 13, textAlign: 'center' },
  count: { color: Colors.success, fontFamily: FontFamily.bold, fontSize: 28, textAlign: 'center' },
  cellLabel: { alignSelf: 'stretch',  color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: 11, lineHeight: 17, textAlign: 'right', writingDirection: 'rtl' },
  pendingButton: { direction: 'ltr', minHeight: 44, justifyContent: 'center', alignItems: 'center', padding: 8, backgroundColor: Colors.warningLight },
  pendingText: { alignSelf: 'stretch',  color: Colors.warning, fontFamily: FontFamily.medium, fontSize: 13, textAlign: 'right', writingDirection: 'rtl' },
});
