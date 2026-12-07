import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Text, TextInput } from "../HebrewText";
import {
  getSkillsForDomain, getSubskillsForSkill, getTaxonomyLabels, validateQuestionTaxonomy,
} from '../../data/questionTaxonomy';
import type { QuestionTaxonomy } from '../../data/questionTaxonomy';
import { Colors } from '../../constants/colors';
import { FontFamily, Radius } from '../../constants/theme';

export function QuestionTaxonomyEditor({ value, domainId, difficulty, reviewerId, familyOptions = [], onChange }: {
  value?: QuestionTaxonomy; domainId: string; difficulty: number; reviewerId: string;
  familyOptions?: Array<{ id: string; label: string; count: number }>;
  onChange: (value: QuestionTaxonomy) => void;
}) {
  const skills = useMemo(() => getSkillsForDomain(domainId), [domainId]);
  const selectedSkill = skills.find(skill => skill.id === value?.skillId);
  const subskills = useMemo(() => getSubskillsForSkill(selectedSkill?.id ?? ''), [selectedSkill?.id]);
  const labels = value ? getTaxonomyLabels(value) : null;
  const issues = value ? validateQuestionTaxonomy({ ...value, domainId, editorialDifficulty: difficulty }) : [];
  const empty: QuestionTaxonomy = {
    version: 1, domainId, skillId: '', subskillId: '', responseFormat: 'single_choice', familyId: '',
    editorialDifficulty: difficulty, calibratedDifficulty: null,
    classificationStatus: 'needs_review', confidence: 0, method: 'manual_editor', evidence: '',
    classifiedAt: new Date().toISOString(), classifiedBy: reviewerId || 'admin_editor',
  };
  const edit = (patch: Partial<QuestionTaxonomy>, confirmed = false) => onChange({
    ...(value ?? empty), ...patch, domainId, editorialDifficulty: difficulty,
    classificationStatus: confirmed ? 'reviewed' : 'needs_review',
    confidence: confirmed ? 1 : (value?.confidence ?? 0),
    method: 'manual_editor', classifiedAt: new Date().toISOString(), classifiedBy: reviewerId || 'admin_editor',
  });

  return <View style={styles.panel} testID="question-taxonomy-editor">
    <Text accessibilityRole="header" style={styles.title}>מיפוי מיומנויות</Text>
    <Text style={styles.note}>התחום נקבע לפי הנושא שנבחר. המיומנות ודרך המענה נשמרות בנפרד מהסוג הישן של השאלה.</Text>
    <Text style={styles.label}>מיומנות</Text>
    <View style={styles.wrap}>
      {skills.map(skill => <Choice key={skill.id} selected={selectedSkill?.id === skill.id} label={skill.label}
        onPress={() => edit({ skillId: skill.id, subskillId: '', familyId: '' })} />)}
    </View>
    {!skills.length && <Text style={styles.warning}>יש לבחור נושא שקיים בקטלוג המיומנויות.</Text>}
    {selectedSkill && <>
      <Text style={styles.label}>תת־מיומנות</Text>
      <View style={styles.wrap}>
        {subskills.map(subskill => <Choice key={subskill.id} label={subskill.label} selected={value?.subskillId === subskill.id}
          onPress={() => edit({ subskillId: subskill.id, familyId: '' })} />)}
      </View>
    </>}
    <Text style={styles.label}>דרך המענה</Text>
    <View style={styles.wrap}>
      <Choice label="בחירה בתשובה אחת" selected={(value?.responseFormat ?? 'single_choice') === 'single_choice'} onPress={() => edit({ responseFormat: 'single_choice' })} />
      <Choice label="נכון / לא נכון" selected={value?.responseFormat === 'true_false'} onPress={() => edit({ responseFormat: 'true_false' })} />
    </View>
    <Text style={styles.label}>משפחת שאלות</Text>
    {labels && value?.familyId && <Text style={styles.body}>{labels.family}</Text>}
    {familyOptions.length > 0 && <View style={styles.wrap}>
      {familyOptions.slice(0, 12).map(family => <Choice key={family.id} label={`${family.label} · ${family.count} שאלות`}
        selected={family.id === value?.familyId} onPress={() => edit({ familyId: family.id })} />)}
    </View>}
    <Text style={styles.note}>מזהה המשפחה לצורך ניהול וחיפוש</Text>
    <TextInput accessibilityLabel="מזהה משפחת שאלות" value={value?.familyId ?? ''} autoCapitalize="none" autoCorrect={false}
      onChangeText={familyId => edit({ familyId: familyId.trim() })} style={styles.input} maxLength={160}
      placeholder="למשל ratios_after_change" placeholderTextColor={Colors.textTertiary} textAlign="right" />
    <Text style={styles.note}>יש להשתמש באותו מזהה עבור וריאציות של אותו מבנה פתרון. המזהה יכול לשמש גם לחיפוש ולסינון המאגר.</Text>
    <Text style={styles.body}>רמת קושי עריכתית: {difficulty}</Text>
    <Text style={styles.note}>קושי מנתוני שימוש: {value?.calibratedDifficulty
      ? `${value.calibratedDifficulty.value} (${value.calibratedDifficulty.sampleSize} תצפיות)` : 'טרם כויל'}</Text>
    <Text style={styles.label}>נימוק למיפוי</Text>
    <TextInput accessibilityLabel="נימוק למיפוי המיומנות" multiline value={value?.evidence ?? ''} maxLength={2000}
      onChangeText={evidence => edit({ evidence })} style={[styles.input, { minHeight: 80 }]} textAlign="right"
      placeholder="מה בשאלה ובדרך הפתרון מצדיק את המיומנות ואת המשפחה שנבחרו?" placeholderTextColor={Colors.textTertiary} />
    {labels && <Text style={styles.note}>המיפוי הנוכחי: {labels.skill} ← {labels.subskill}</Text>}
    {value?.classificationStatus === 'rule_based' && <Text style={styles.note}>המיפוי הנוכחי נקבע לפי כללי סיווג. הוא עדיין לא אושר ידנית.</Text>}
    {value?.classificationStatus === 'needs_review' && <Text style={styles.warning}>המיפוי דורש בדיקה.</Text>}
    <View style={styles.confirmRow}>
      <Switch accessibilityLabel="אישור בדיקת מיפוי המיומנות" value={value?.classificationStatus === 'reviewed'}
        disabled={!value || issues.length > 0 || !value.evidence?.trim()}
        onValueChange={confirmed => edit({}, confirmed)} />
      <Text style={[styles.body, { flex: 1 }]}>בדקתי שהמיומנות, תת־המיומנות והמשפחה תואמות לשאלה.</Text>
    </View>
    {issues.map(issue => <Text key={issue} style={styles.warning}>{issue}</Text>)}
    <Text style={styles.note}>המיפוי יישמר יחד עם השאלה. אישור המיפוי אינו אישור תוכן או פרסום.</Text>
  </View>;
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, selected && styles.selected]}>
    <Text style={styles.choiceText}>{selected ? '✓ ' : ''}{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  panel: { minWidth: 0, maxWidth: '100%', gap: 11, paddingVertical: 14 },
  title: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 20, textAlign: 'right', writingDirection: 'rtl' },
  label: { color: Colors.text, fontFamily: FontFamily.bold, fontSize: 15, textAlign: 'right', writingDirection: 'rtl' },
  body: { color: Colors.text, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 24, textAlign: 'right', writingDirection: 'rtl' },
  note: { color: Colors.textSecondary, fontFamily: FontFamily.regular, fontSize: 13, lineHeight: 21, textAlign: 'right', writingDirection: 'rtl' },
  warning: { color: Colors.warning, fontFamily: FontFamily.medium, fontSize: 14, lineHeight: 22, textAlign: 'right', writingDirection: 'rtl' },
  wrap: { direction: 'ltr',  flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, maxWidth: '100%', padding: 10, justifyContent: 'center', borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md },
  selected: { backgroundColor: Colors.primaryLighter, borderColor: Colors.primary },
  choiceText: { color: Colors.text, fontFamily: FontFamily.medium, fontSize: 13, lineHeight: 20, textAlign: 'right', writingDirection: 'rtl' },
  input: { color: Colors.text, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 23, padding: 12, minHeight: 48, textAlignVertical: 'top', borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md, backgroundColor: Colors.surfaceSecondary },
  confirmRow: { direction: 'ltr',  flexDirection: 'row-reverse', gap: 12, alignItems: 'center' },
});
