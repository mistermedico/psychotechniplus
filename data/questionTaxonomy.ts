/** Semantic taxonomy is independent of legacy questionType (renderer) and subtopicId (visual-review fingerprint). */
export interface QuestionTaxonomy {
  version: 1;
  domainId: string;
  skillId: string;
  subskillId: string;
  responseFormat: 'single_choice' | 'true_false';
  familyId: string;
  editorialDifficulty: number;
  calibratedDifficulty: null | { value: number; sampleSize: number; measuredAt: string };
  classificationStatus: 'reviewed' | 'rule_based' | 'needs_review';
  confidence: number;
  method: string;
  evidence: string;
  classifiedAt: string;
  classifiedBy: string;
  contentRevision?: number;
}

export interface TaxonomyDomain { id: string; label: string }
export interface TaxonomySkill { id: string; domainId: string; label: string }
export interface TaxonomySubskill { id: string; skillId: string; label: string }

export const TAXONOMY_DOMAINS: readonly TaxonomyDomain[] = [
  {
    "id": "topic_quantitative",
    "label": "חשיבה כמותית"
  },
  {
    "id": "topic_verbal",
    "label": "חשיבה מילולית"
  },
  {
    "id": "topic_logic",
    "label": "היגיון והסקה"
  },
  {
    "id": "topic_spatial",
    "label": "חשיבה צורנית ומרחבית"
  },
  {
    "id": "topic_english",
    "label": "אנגלית"
  }
];

export const TAXONOMY_SKILLS: readonly TaxonomySkill[] = [
  {
    "id": "quantitative_arithmetic",
    "domainId": "topic_quantitative",
    "label": "חשבון ויחידות"
  },
  {
    "id": "quantitative_percentages",
    "domainId": "topic_quantitative",
    "label": "אחוזים ושינויים"
  },
  {
    "id": "quantitative_ratios",
    "domainId": "topic_quantitative",
    "label": "יחסים ופרופורציות"
  },
  {
    "id": "quantitative_algebra",
    "domainId": "topic_quantitative",
    "label": "אלגברה ומידול"
  },
  {
    "id": "quantitative_rates",
    "domainId": "topic_quantitative",
    "label": "תנועה, עבודה והספק"
  },
  {
    "id": "quantitative_geometry",
    "domainId": "topic_quantitative",
    "label": "גאומטריה כמותית"
  },
  {
    "id": "quantitative_probability",
    "domainId": "topic_quantitative",
    "label": "הסתברות ותוחלת"
  },
  {
    "id": "quantitative_combinatorics",
    "domainId": "topic_quantitative",
    "label": "מנייה וצירופים"
  },
  {
    "id": "quantitative_number_theory",
    "domainId": "topic_quantitative",
    "label": "תכונות מספרים"
  },
  {
    "id": "quantitative_statistics",
    "domainId": "topic_quantitative",
    "label": "נתונים וסטטיסטיקה"
  },
  {
    "id": "quantitative_sequences",
    "domainId": "topic_quantitative",
    "label": "סדרות ותהליכים"
  },
  {
    "id": "quantitative_optimization",
    "domainId": "topic_quantitative",
    "label": "אילוצים ואופטימיזציה"
  },
  {
    "id": "quantitative_unclassified",
    "domainId": "topic_quantitative",
    "label": "ממתין להכרעת סיווג"
  },
  {
    "id": "quantitative_sets",
    "domainId": "topic_quantitative",
    "label": "קבוצות והכלה והפרדה"
  },
  {
    "id": "verbal_vocabulary",
    "domainId": "topic_verbal",
    "label": "אוצר מילים ומשמעות"
  },
  {
    "id": "verbal_analogy",
    "domainId": "topic_verbal",
    "label": "אנלוגיות מילוליות"
  },
  {
    "id": "verbal_completion",
    "domainId": "topic_verbal",
    "label": "השלמת משפטים"
  },
  {
    "id": "verbal_reading",
    "domainId": "topic_verbal",
    "label": "הבנת הנקרא"
  },
  {
    "id": "verbal_deduction",
    "domainId": "topic_verbal",
    "label": "הסקה מילולית פורמלית"
  },
  {
    "id": "verbal_argumentation",
    "domainId": "topic_verbal",
    "label": "הבנה וביקורת של טיעונים"
  },
  {
    "id": "verbal_instructions",
    "domainId": "topic_verbal",
    "label": "הבנת הוראות"
  },
  {
    "id": "verbal_unclassified",
    "domainId": "topic_verbal",
    "label": "ממתין להכרעת סיווג"
  },
  {
    "id": "verbal_sequences",
    "domainId": "topic_verbal",
    "label": "חוקיות מילולית ומספרית"
  },
  {
    "id": "logic_deduction",
    "domainId": "topic_logic",
    "label": "הסקה פורמלית"
  },
  {
    "id": "logic_ordering",
    "domainId": "topic_logic",
    "label": "סידור ושיבוץ"
  },
  {
    "id": "logic_truth",
    "domainId": "topic_logic",
    "label": "אמת ושקר"
  },
  {
    "id": "logic_sets",
    "domainId": "topic_logic",
    "label": "קבוצות ויחסים"
  },
  {
    "id": "logic_sequences",
    "domainId": "topic_logic",
    "label": "סדרות וחוקיות"
  },
  {
    "id": "logic_arithmetic",
    "domainId": "topic_logic",
    "label": "הסקה כמותית בהקשר לוגי"
  },
  {
    "id": "logic_probability",
    "domainId": "topic_logic",
    "label": "הסקה הסתברותית"
  },
  {
    "id": "logic_combinatorics",
    "domainId": "topic_logic",
    "label": "מנייה ותכנון"
  },
  {
    "id": "logic_instructions",
    "domainId": "topic_logic",
    "label": "הוראות ותהליכים"
  },
  {
    "id": "logic_argumentation",
    "domainId": "topic_logic",
    "label": "הערכת מסקנות"
  },
  {
    "id": "logic_unclassified",
    "domainId": "topic_logic",
    "label": "ממתין להכרעת סיווג"
  },
  {
    "id": "logic_text_evidence",
    "domainId": "topic_logic",
    "label": "הסקה מתוך מידע בטקסט"
  },
  {
    "id": "logic_completion",
    "domainId": "topic_logic",
    "label": "השלמת טיעון"
  },
  {
    "id": "logic_relations",
    "domainId": "topic_logic",
    "label": "יחסים וניווט"
  },
  {
    "id": "spatial_discrimination",
    "domainId": "topic_spatial",
    "label": "הבחנה חזותית"
  },
  {
    "id": "spatial_transformations",
    "domainId": "topic_spatial",
    "label": "המרות במישור"
  },
  {
    "id": "spatial_patterns",
    "domainId": "topic_spatial",
    "label": "חוקיות חזותית"
  },
  {
    "id": "spatial_construction",
    "domainId": "topic_spatial",
    "label": "הרכבת צורות וגופים"
  },
  {
    "id": "spatial_folding",
    "domainId": "topic_spatial",
    "label": "קיפול וניקוב"
  },
  {
    "id": "spatial_views",
    "domainId": "topic_spatial",
    "label": "תפיסה תלת־ממדית"
  },
  {
    "id": "spatial_paths",
    "domainId": "topic_spatial",
    "label": "מסלולים ותכנון מרחבי"
  },
  {
    "id": "spatial_geometry",
    "domainId": "topic_spatial",
    "label": "מנייה וגאומטריה חזותית"
  },
  {
    "id": "spatial_unclassified",
    "domainId": "topic_spatial",
    "label": "ממתין להכרעת סיווג"
  },
  {
    "id": "english_reading",
    "domainId": "topic_english",
    "label": "הבנת הנקרא באנגלית"
  },
  {
    "id": "english_vocabulary",
    "domainId": "topic_english",
    "label": "אוצר מילים באנגלית"
  },
  {
    "id": "english_unclassified",
    "domainId": "topic_english",
    "label": "ממתין להכרעת סיווג"
  }
];

export const TAXONOMY_SUBSKILLS: readonly TaxonomySubskill[] = [
  {
    "id": "quantitative_arithmetic_basic",
    "skillId": "quantitative_arithmetic",
    "label": "פעולות חשבון וכמויות"
  },
  {
    "id": "quantitative_arithmetic_fractions",
    "skillId": "quantitative_arithmetic",
    "label": "שברים ומספרים עשרוניים"
  },
  {
    "id": "quantitative_arithmetic_units",
    "skillId": "quantitative_arithmetic",
    "label": "המרת יחידות"
  },
  {
    "id": "quantitative_arithmetic_signed",
    "skillId": "quantitative_arithmetic",
    "label": "מספרים מכוונים"
  },
  {
    "id": "quantitative_arithmetic_powers",
    "skillId": "quantitative_arithmetic",
    "label": "חזקות ושורשים"
  },
  {
    "id": "quantitative_arithmetic_money",
    "skillId": "quantitative_arithmetic",
    "label": "עלות ועודף"
  },
  {
    "id": "quantitative_arithmetic_elapsed",
    "skillId": "quantitative_arithmetic",
    "label": "משך זמן ולוחות זמנים"
  },
  {
    "id": "quantitative_percentages_basic",
    "skillId": "quantitative_percentages",
    "label": "אחוז מתוך כמות"
  },
  {
    "id": "quantitative_percentages_successive",
    "skillId": "quantitative_percentages",
    "label": "שינויים עוקבים באחוזים"
  },
  {
    "id": "quantitative_percentages_inverse",
    "skillId": "quantitative_percentages",
    "label": "שחזור הבסיס או האחוז"
  },
  {
    "id": "quantitative_percentages_margin",
    "skillId": "quantitative_percentages",
    "label": "רווח ועלויות באחוזים"
  },
  {
    "id": "quantitative_ratios_direct",
    "skillId": "quantitative_ratios",
    "label": "חלוקה ויחס ישר"
  },
  {
    "id": "quantitative_ratios_inverse",
    "skillId": "quantitative_ratios",
    "label": "יחס הפוך"
  },
  {
    "id": "quantitative_ratios_composition",
    "skillId": "quantitative_ratios",
    "label": "הרכב ותערובות משתנים"
  },
  {
    "id": "quantitative_ratios_scale",
    "skillId": "quantitative_ratios",
    "label": "קנה מידה ויחס גדלים"
  },
  {
    "id": "quantitative_algebra_linear",
    "skillId": "quantitative_algebra",
    "label": "משוואה ליניארית"
  },
  {
    "id": "quantitative_algebra_simultaneous",
    "skillId": "quantitative_algebra",
    "label": "מערכת משוואות"
  },
  {
    "id": "quantitative_algebra_ages",
    "skillId": "quantitative_algebra",
    "label": "בעיות גיל"
  },
  {
    "id": "quantitative_algebra_identities",
    "skillId": "quantitative_algebra",
    "label": "ביטויים וזהויות"
  },
  {
    "id": "quantitative_algebra_functions",
    "skillId": "quantitative_algebra",
    "label": "פונקציות והצבה"
  },
  {
    "id": "quantitative_algebra_inequalities",
    "skillId": "quantitative_algebra",
    "label": "אי־שוויונות ותחומים"
  },
  {
    "id": "quantitative_algebra_reverse",
    "skillId": "quantitative_algebra",
    "label": "שחזור תהליך הפוך"
  },
  {
    "id": "quantitative_algebra_consecutive",
    "skillId": "quantitative_algebra",
    "label": "מספרים עוקבים"
  },
  {
    "id": "quantitative_rates_motion",
    "skillId": "quantitative_rates",
    "label": "מרחק, מהירות וזמן"
  },
  {
    "id": "quantitative_rates_relative",
    "skillId": "quantitative_rates",
    "label": "תנועה יחסית ומפגש"
  },
  {
    "id": "quantitative_rates_work",
    "skillId": "quantitative_rates",
    "label": "עבודה משותפת"
  },
  {
    "id": "quantitative_rates_net",
    "skillId": "quantitative_rates",
    "label": "קצב נטו ותהליכים בשלבים"
  },
  {
    "id": "quantitative_rates_constant",
    "skillId": "quantitative_rates",
    "label": "קצב קבוע ותפוקה"
  },
  {
    "id": "quantitative_geometry_plane",
    "skillId": "quantitative_geometry",
    "label": "שטחים, היקפים וזוויות"
  },
  {
    "id": "quantitative_geometry_solid",
    "skillId": "quantitative_geometry",
    "label": "נפח ושטח פנים"
  },
  {
    "id": "quantitative_geometry_scale",
    "skillId": "quantitative_geometry",
    "label": "שינוי קנה מידה בגאומטריה"
  },
  {
    "id": "quantitative_geometry_pythagorean",
    "skillId": "quantitative_geometry",
    "label": "יחסים במשולש ישר־זווית"
  },
  {
    "id": "quantitative_probability_basic",
    "skillId": "quantitative_probability",
    "label": "הסתברות פשוטה"
  },
  {
    "id": "quantitative_probability_conditional",
    "skillId": "quantitative_probability",
    "label": "הסתברות מותנית ותלות"
  },
  {
    "id": "quantitative_probability_complement",
    "skillId": "quantitative_probability",
    "label": "אירוע משלים"
  },
  {
    "id": "quantitative_probability_expectation",
    "skillId": "quantitative_probability",
    "label": "תוחלת וכללי עצירה"
  },
  {
    "id": "quantitative_combinatorics_selections",
    "skillId": "quantitative_combinatorics",
    "label": "בחירה ללא חשיבות לסדר"
  },
  {
    "id": "quantitative_combinatorics_arrangements",
    "skillId": "quantitative_combinatorics",
    "label": "סידורים תחת אילוצים"
  },
  {
    "id": "quantitative_combinatorics_distributions",
    "skillId": "quantitative_combinatorics",
    "label": "חלוקת פריטים לקבוצות"
  },
  {
    "id": "quantitative_combinatorics_paths",
    "skillId": "quantitative_combinatorics",
    "label": "מניית מסלולים ורצפים"
  },
  {
    "id": "quantitative_number_theory_divisibility",
    "skillId": "quantitative_number_theory",
    "label": "התחלקות וגורמים"
  },
  {
    "id": "quantitative_number_theory_remainder",
    "skillId": "quantitative_number_theory",
    "label": "שאריות ומחזוריות"
  },
  {
    "id": "quantitative_number_theory_gcd_lcm",
    "skillId": "quantitative_number_theory",
    "label": "מחלק וכפולה משותפים"
  },
  {
    "id": "quantitative_number_theory_digits",
    "skillId": "quantitative_number_theory",
    "label": "ספרות וייצוג מספרים"
  },
  {
    "id": "quantitative_number_theory_primes",
    "skillId": "quantitative_number_theory",
    "label": "מספרים ראשוניים"
  },
  {
    "id": "quantitative_statistics_mean",
    "skillId": "quantitative_statistics",
    "label": "ממוצע ושינוי בקבוצה"
  },
  {
    "id": "quantitative_statistics_weighted",
    "skillId": "quantitative_statistics",
    "label": "ממוצע משוקלל"
  },
  {
    "id": "quantitative_statistics_median",
    "skillId": "quantitative_statistics",
    "label": "חציון ושכיחויות"
  },
  {
    "id": "quantitative_statistics_extrema",
    "skillId": "quantitative_statistics",
    "label": "חסמים מתוך נתונים חלקיים"
  },
  {
    "id": "quantitative_sequences_numeric",
    "skillId": "quantitative_sequences",
    "label": "חוקיות בסדרה מספרית"
  },
  {
    "id": "quantitative_sequences_iteration",
    "skillId": "quantitative_sequences",
    "label": "תהליך חוזר ותנאי עצירה"
  },
  {
    "id": "quantitative_optimization_integer",
    "skillId": "quantitative_optimization",
    "label": "מיטוב בכמויות שלמות"
  },
  {
    "id": "quantitative_optimization_minimax",
    "skillId": "quantitative_optimization",
    "label": "הקצאה מיטבית וחסמים"
  },
  {
    "id": "quantitative_optimization_invariant",
    "skillId": "quantitative_optimization",
    "label": "גדלים שנשמרים בתהליך"
  },
  {
    "id": "quantitative_optimization_coverage",
    "skillId": "quantitative_optimization",
    "label": "כיסוי, הבטחה ועקרון שובך היונים"
  },
  {
    "id": "quantitative_unclassified_review",
    "skillId": "quantitative_unclassified",
    "label": "נדרשת בדיקת מיומנות"
  },
  {
    "id": "quantitative_sets_two",
    "skillId": "quantitative_sets",
    "label": "שתי קבוצות וחיתוך"
  },
  {
    "id": "quantitative_sets_three",
    "skillId": "quantitative_sets",
    "label": "שלוש קבוצות והכלה והפרדה"
  },
  {
    "id": "verbal_vocabulary_meaning",
    "skillId": "verbal_vocabulary",
    "label": "פירוש מילה או ביטוי"
  },
  {
    "id": "verbal_vocabulary_synonyms",
    "skillId": "verbal_vocabulary",
    "label": "מילים נרדפות"
  },
  {
    "id": "verbal_vocabulary_antonyms",
    "skillId": "verbal_vocabulary",
    "label": "ניגודים"
  },
  {
    "id": "verbal_vocabulary_classification",
    "skillId": "verbal_vocabulary",
    "label": "מילה יוצאת דופן וקבוצות משמעות"
  },
  {
    "id": "verbal_vocabulary_context",
    "skillId": "verbal_vocabulary",
    "label": "משמעות מילה בתוך משפט"
  },
  {
    "id": "verbal_analogy_relations",
    "skillId": "verbal_analogy",
    "label": "זיהוי יחס בין מושגים"
  },
  {
    "id": "verbal_completion_context",
    "skillId": "verbal_completion",
    "label": "בחירת מילה לפי ההקשר"
  },
  {
    "id": "verbal_completion_connectors",
    "skillId": "verbal_completion",
    "label": "קשרים לוגיים בין חלקי משפט"
  },
  {
    "id": "verbal_completion_scope",
    "skillId": "verbal_completion",
    "label": "שלילה, כמתים והיקף טענה"
  },
  {
    "id": "verbal_completion_conditions",
    "skillId": "verbal_completion",
    "label": "תנאים, סייגים וחריגים"
  },
  {
    "id": "verbal_reading_detail",
    "skillId": "verbal_reading",
    "label": "איתור פרט מפורש"
  },
  {
    "id": "verbal_reading_main_idea",
    "skillId": "verbal_reading",
    "label": "רעיון מרכזי וסיכום"
  },
  {
    "id": "verbal_reading_inference",
    "skillId": "verbal_reading",
    "label": "הסקה מבוססת על הקטע"
  },
  {
    "id": "verbal_reading_causality",
    "skillId": "verbal_reading",
    "label": "קשר סיבתי בטקסט"
  },
  {
    "id": "verbal_reading_reference",
    "skillId": "verbal_reading",
    "label": "אזכורים וקישוריות"
  },
  {
    "id": "verbal_reading_time",
    "skillId": "verbal_reading",
    "label": "סדר זמנים"
  },
  {
    "id": "verbal_reading_meaning",
    "skillId": "verbal_reading",
    "label": "משמעות בהקשר וטון"
  },
  {
    "id": "verbal_reading_purpose",
    "skillId": "verbal_reading",
    "label": "מטרת הטקסט ותפקיד רכיב"
  },
  {
    "id": "verbal_reading_scope",
    "skillId": "verbal_reading",
    "label": "תחולת תנאים וסייגים בטקסט"
  },
  {
    "id": "verbal_reading_argument",
    "skillId": "verbal_reading",
    "label": "מבנה טיעון והבחנות בטקסט"
  },
  {
    "id": "verbal_reading_evidence",
    "skillId": "verbal_reading",
    "label": "הערכת היגד על סמך הטקסט"
  },
  {
    "id": "verbal_deduction_conditional",
    "skillId": "verbal_deduction",
    "label": "תנאי הכרחי ומספיק"
  },
  {
    "id": "verbal_deduction_quantifiers",
    "skillId": "verbal_deduction",
    "label": "כל, חלק ואף אחד"
  },
  {
    "id": "verbal_deduction_negation",
    "skillId": "verbal_deduction",
    "label": "שלילה והיקף טענה"
  },
  {
    "id": "verbal_deduction_exclusive",
    "skillId": "verbal_deduction",
    "label": "או בלעדי ושילוב תנאים"
  },
  {
    "id": "verbal_argumentation_assumptions",
    "skillId": "verbal_argumentation",
    "label": "הנחה סמויה"
  },
  {
    "id": "verbal_argumentation_conclusion",
    "skillId": "verbal_argumentation",
    "label": "מסקנה מתחייבת"
  },
  {
    "id": "verbal_argumentation_evaluation",
    "skillId": "verbal_argumentation",
    "label": "הערכת טיעון והסקה סיבתית"
  },
  {
    "id": "verbal_argumentation_strengthening",
    "skillId": "verbal_argumentation",
    "label": "חיזוק והחלשה"
  },
  {
    "id": "verbal_argumentation_ambiguity",
    "skillId": "verbal_argumentation",
    "label": "דיוק ניסוח ודו־משמעות"
  },
  {
    "id": "verbal_instructions_rules",
    "skillId": "verbal_instructions",
    "label": "יישום הוראות מילוליות"
  },
  {
    "id": "verbal_unclassified_review",
    "skillId": "verbal_unclassified",
    "label": "נדרשת בדיקת מיומנות"
  },
  {
    "id": "verbal_sequences_numeric",
    "skillId": "verbal_sequences",
    "label": "סדרה מספרית המנוסחת במילים"
  },
  {
    "id": "logic_deduction_conditional",
    "skillId": "logic_deduction",
    "label": "תנאי הכרחי ומספיק"
  },
  {
    "id": "logic_deduction_quantifiers",
    "skillId": "logic_deduction",
    "label": "כמתים והכללות"
  },
  {
    "id": "logic_deduction_negation",
    "skillId": "logic_deduction",
    "label": "שלילה ושקילות"
  },
  {
    "id": "logic_deduction_exclusive",
    "skillId": "logic_deduction",
    "label": "או בלעדי ושילוב תנאים"
  },
  {
    "id": "logic_deduction_knowledge",
    "skillId": "logic_deduction",
    "label": "הסקה על סמך ידע של משתתפים"
  },
  {
    "id": "logic_deduction_testing",
    "skillId": "logic_deduction",
    "label": "בדיקת כלל ודוגמה נגדית"
  },
  {
    "id": "logic_ordering_linear",
    "skillId": "logic_ordering",
    "label": "סידור בשורה"
  },
  {
    "id": "logic_ordering_circular",
    "skillId": "logic_ordering",
    "label": "סידור במעגל"
  },
  {
    "id": "logic_ordering_assignment",
    "skillId": "logic_ordering",
    "label": "שיוך ושיבוץ תחת אילוצים"
  },
  {
    "id": "logic_ordering_ranking",
    "skillId": "logic_ordering",
    "label": "יחסי סדר ודירוג"
  },
  {
    "id": "logic_truth_liars",
    "skillId": "logic_truth",
    "label": "דוברי אמת, שקר ועקביות"
  },
  {
    "id": "logic_sets_overlap",
    "skillId": "logic_sets",
    "label": "חפיפה והכלה בין קבוצות"
  },
  {
    "id": "logic_sequences_numeric",
    "skillId": "logic_sequences",
    "label": "סדרות מספריות"
  },
  {
    "id": "logic_sequences_symbolic",
    "skillId": "logic_sequences",
    "label": "סדרות אותיות וסמלים"
  },
  {
    "id": "logic_sequences_tables",
    "skillId": "logic_sequences",
    "label": "חוקיות בטבלאות"
  },
  {
    "id": "logic_arithmetic_basic",
    "skillId": "logic_arithmetic",
    "label": "כמויות ופעולות חשבון"
  },
  {
    "id": "logic_arithmetic_equations",
    "skillId": "logic_arithmetic",
    "label": "אילוצים ומשוואות"
  },
  {
    "id": "logic_probability_basic",
    "skillId": "logic_probability",
    "label": "הסתברות מתוך נתונים"
  },
  {
    "id": "logic_probability_conditional",
    "skillId": "logic_probability",
    "label": "מידע מותנה ודגימה"
  },
  {
    "id": "logic_combinatorics_counting",
    "skillId": "logic_combinatorics",
    "label": "מניית אפשרויות"
  },
  {
    "id": "logic_combinatorics_optimization",
    "skillId": "logic_combinatorics",
    "label": "תכנון מיטבי והבטחת תוצאה"
  },
  {
    "id": "logic_instructions_rules",
    "skillId": "logic_instructions",
    "label": "יישום כללי החלטה"
  },
  {
    "id": "logic_instructions_codes",
    "skillId": "logic_instructions",
    "label": "קידוד ומיפוי סמלים"
  },
  {
    "id": "logic_instructions_retrieval",
    "skillId": "logic_instructions",
    "label": "שליפת נתון מתוך תיאור קצר"
  },
  {
    "id": "logic_argumentation_evaluation",
    "skillId": "logic_argumentation",
    "label": "הבחנה בין מסקנה לטענה אפשרית"
  },
  {
    "id": "logic_argumentation_classification",
    "skillId": "logic_argumentation",
    "label": "יוצא דופן על פי כלל"
  },
  {
    "id": "logic_unclassified_review",
    "skillId": "logic_unclassified",
    "label": "נדרשת בדיקת מיומנות"
  },
  {
    "id": "logic_text_evidence_judgement",
    "skillId": "logic_text_evidence",
    "label": "הערכת היגד מול קטע"
  },
  {
    "id": "logic_text_evidence_causality",
    "skillId": "logic_text_evidence",
    "label": "גבולות מסקנה סיבתית"
  },
  {
    "id": "logic_text_evidence_conditions",
    "skillId": "logic_text_evidence",
    "label": "תחולת תנאים בתוך קטע"
  },
  {
    "id": "logic_completion_connectors",
    "skillId": "logic_completion",
    "label": "השלמה לפי קשרים לוגיים"
  },
  {
    "id": "logic_relations_kinship",
    "skillId": "logic_relations",
    "label": "יחסי משפחה"
  },
  {
    "id": "logic_relations_directions",
    "skillId": "logic_relations",
    "label": "כיוונים ופניות"
  },
  {
    "id": "spatial_discrimination_match",
    "skillId": "spatial_discrimination",
    "label": "התאמה מדויקת"
  },
  {
    "id": "spatial_discrimination_attributes",
    "skillId": "spatial_discrimination",
    "label": "תכונות צורות וכיוונים"
  },
  {
    "id": "spatial_discrimination_relative",
    "skillId": "spatial_discrimination",
    "label": "מיקום וגודל יחסי"
  },
  {
    "id": "spatial_discrimination_containment",
    "skillId": "spatial_discrimination",
    "label": "הכלה, חורים וחלל שלילי"
  },
  {
    "id": "spatial_discrimination_contour",
    "skillId": "spatial_discrimination",
    "label": "קווי מתאר ופרופיל"
  },
  {
    "id": "spatial_transformations_rotation",
    "skillId": "spatial_transformations",
    "label": "סיבוב"
  },
  {
    "id": "spatial_transformations_reflection",
    "skillId": "spatial_transformations",
    "label": "שיקוף"
  },
  {
    "id": "spatial_transformations_composition",
    "skillId": "spatial_transformations",
    "label": "הרכבה והיפוך של פעולות"
  },
  {
    "id": "spatial_transformations_translation",
    "skillId": "spatial_transformations",
    "label": "הזזה"
  },
  {
    "id": "spatial_transformations_scale",
    "skillId": "spatial_transformations",
    "label": "שינוי קנה מידה"
  },
  {
    "id": "spatial_patterns_sequence",
    "skillId": "spatial_patterns",
    "label": "סדרה צורנית"
  },
  {
    "id": "spatial_patterns_matrix",
    "skillId": "spatial_patterns",
    "label": "מטריצה ושילוב סימנים"
  },
  {
    "id": "spatial_patterns_grid_rules",
    "skillId": "spatial_patterns",
    "label": "כללי שינוי בלוח"
  },
  {
    "id": "spatial_patterns_analogy",
    "skillId": "spatial_patterns",
    "label": "אנלוגיה חזותית"
  },
  {
    "id": "spatial_construction_assembly",
    "skillId": "spatial_construction",
    "label": "הרכבה מחלקים"
  },
  {
    "id": "spatial_construction_cubes",
    "skillId": "spatial_construction",
    "label": "מבני קוביות ושכבות"
  },
  {
    "id": "spatial_construction_painted",
    "skillId": "spatial_construction",
    "label": "קוביות צבועות"
  },
  {
    "id": "spatial_construction_surface",
    "skillId": "spatial_construction",
    "label": "פאות ושטח פנים"
  },
  {
    "id": "spatial_construction_nets",
    "skillId": "spatial_construction",
    "label": "פריסות גופים"
  },
  {
    "id": "spatial_folding_paper",
    "skillId": "spatial_folding",
    "label": "קיפול נייר וניקוב"
  },
  {
    "id": "spatial_folding_layers",
    "skillId": "spatial_folding",
    "label": "שכבות, מסכות וסדר חפיפה"
  },
  {
    "id": "spatial_views_orthographic",
    "skillId": "spatial_views",
    "label": "התאמת מבטים"
  },
  {
    "id": "spatial_views_sections",
    "skillId": "spatial_views",
    "label": "חתכי גופים"
  },
  {
    "id": "spatial_views_orientation",
    "skillId": "spatial_views",
    "label": "כיוון גוף וגלגול קובייה"
  },
  {
    "id": "spatial_paths_routes",
    "skillId": "spatial_paths",
    "label": "תכנון מסלול וקישור"
  },
  {
    "id": "spatial_paths_rays",
    "skillId": "spatial_paths",
    "label": "מסלולי קרן והחזרה"
  },
  {
    "id": "spatial_paths_tiles",
    "skillId": "spatial_paths",
    "label": "תנועת אריחים וחלקים"
  },
  {
    "id": "spatial_paths_constraints",
    "skillId": "spatial_paths",
    "label": "מסלול תחת אילוצים"
  },
  {
    "id": "spatial_geometry_counting",
    "skillId": "spatial_geometry",
    "label": "ספירת צורות ואזורים"
  },
  {
    "id": "spatial_geometry_tiling",
    "skillId": "spatial_geometry",
    "label": "ריצוף וחלוקה"
  },
  {
    "id": "spatial_geometry_perimeter",
    "skillId": "spatial_geometry",
    "label": "קווי שפה והיקף"
  },
  {
    "id": "spatial_geometry_measure",
    "skillId": "spatial_geometry",
    "label": "שטח, היקף ויחסי גדלים"
  },
  {
    "id": "spatial_unclassified_review",
    "skillId": "spatial_unclassified",
    "label": "נדרשת בדיקת מיומנות"
  },
  {
    "id": "english_reading_detail",
    "skillId": "english_reading",
    "label": "איתור מידע"
  },
  {
    "id": "english_reading_inference",
    "skillId": "english_reading",
    "label": "הסקה מהטקסט"
  },
  {
    "id": "english_vocabulary_meaning",
    "skillId": "english_vocabulary",
    "label": "משמעות בהקשר"
  },
  {
    "id": "english_unclassified_review",
    "skillId": "english_unclassified",
    "label": "נדרשת בדיקת מיומנות"
  }
];

const FAMILY_LABELS: Readonly<Record<string, string>> = {
  "equal_groups_total": "כמות כוללת בקבוצות שוות",
  "remaining_after_removal": "כמות שנותרה לאחר הוצאה",
  "part_of_equal_whole": "חלק מתוך שלם המחולק שווה",
  "capacity_unit_conversion": "כמות מנות מתוך נפח נתון",
  "offset_periodic_discrete_output": "השלמות ייצור בדידות במחזורים מוזזים",
  "median_range_conditioned_subset": "בחירת קבוצה בהתניה על חציון וטווח",
  "product_spacing_parity": "מיטוב מכפלה תחת רווחים וזוגיות",
  "minimum_boundary_unit_cells": "היקף מזערי לאוסף תאי יחידה",
  "largest_unrepresentable_three_sizes": "הכמות הבלתי־ניתנת לייצוג הגדולה ביותר",
  "cyclic_multiset_symmetry": "סידור מעגלי של פריטים זהים וסימטריות",
  "overlapping_pattern_waiting_time": "זמן המתנה לתבנית בעלת חפיפות",
  "capacitated_shipping_route_fees": "משלוח עם קיבולת ודמי הפעלה ליעד",
  "three_stage_bottleneck_schedule": "תזמון מיטבי בשלושה שלבים",
  "unknown_base_reverse_digits": "שחזור בסיס מספרי מתוך היפוך ספרות",
  "biased_report_remaining_draw": "דיווח מוטה ודגימה מהיתרה",
  "minimum_monochromatic_triangles": "חסם על שלשות בצבע אחיד",
  "sufficient_condition_and_converse": "תנאי מספיק והבחנה מהכיוון ההפוך",
  "polysemy_preservation": "שימור ריבוי משמעויות",
  "correlated_sources_independence": "תלות בין מקורות ראיה",
  "qualification_without_retraction": "סייג לטענה ללא חזרה ממנה",
  "necessary_condition_and_converse": "תנאי הכרחי והבחנה מהכיוון ההפוך",
  "provisional_hypothesis_revision": "עדכון השערה זמנית",
  "proxy_metric_vs_objective": "מדד עקיף לעומת המטרה הנמדדת",
  "brevity_scope_depth": "קיצור, היקף ועומק",
  "exception_scope_and_converse": "תחולת חריג והסקה הפוכה",
  "qualified_agreement": "הסכמה מסויגת",
  "nonreplication_vs_refutation": "אי־שחזור לעומת הפרכה",
  "antecedent_and_limitation": "מאזכר וסייג לתועלת המתוארת",
  "reference_evidence_vs_hypothesis": "אזכור המבחין בין ראיה להשערה",
  "antecedent_and_confounding": "מאזכר ומשתנה מתערב",
  "evidence_discovery_vs_inference": "סדר גילוי ראיות ושינוי מסקנה",
  "sequence_and_confounding": "רצף זמנים והפרדת גורמים",
  "collection_vs_reinterpretation": "מועד איסוף לעומת פירוש מחודש",
  "condition_scope_generalization": "היקף תנאי וגבולות הכללה",
  "uncertainty_generalization_scope": "אי־ודאות והכללה לקהל אחר",
  "selection_bias_scope": "ברירה עצמית והיקף המסקנה",
  "counterexample_vs_causal_attribution": "דוגמה נגדית לעומת ייחוס סיבתי",
  "dismantling_false_dichotomy": "פירוק בחירה המוצגת כבינארית",
  "conceding_problem_rejecting_solution": "קבלת הבעיה והצעת פתרון אחר",
  "quant_units": "המרת יחידות אורך",
  "quant_time": "חישוב משך זמן",
  "quant_order_operations": "סדר פעולות חשבון",
  "quant_decimals": "השוואת מספרים עשרוניים",
  "quant_fraction_equivalence": "שברים שקולים",
  "quant_signed_numbers": "מספרים חיוביים ושליליים",
  "quant_perimeter": "היקף לעומת שטח",
  "quant_money": "עלות ועודף",
  "quant_probability_complement": "הסתברות באמצעות אירוע משלים",
  "quant_break_even": "רווח מינימלי ועלויות קבועות",
  "quant_ordered_statistics": "ממוצע וחציון תחת אילוצי סדר",
  "quant_modular_constraints": "שילוב תנאי שארית וחלוקה",
  "quant_piecewise_motion": "תנועה בשלבים עם עצירה",
  "quant_geometry_pythagoras_area": "גובה ושטח במשולש שווה־שוקיים",
  "quant_power_cycles": "מחזורי ספרת יחידות בחזקות",
  "quant_inverse_transfers": "שחזור העברות של כמויות",
  "quant_arrangements_spacing": "סידור בשורה עם מרווח קבוע",
  "quant_stopping_expectation": "תוחלת בתהליך עם כלל עצירה",
  "quant_repeated_dilution": "דילול חוזר של תמיסה",
  "quant_geometry_tiling": "שחזור מידות וריצוף בריבועים",
  "quant_algebra_identities": "זהויות אלגבריות ושברים",
  "quant_offset_schedules": "סנכרון לוחות זמנים מוזזים",
  "quant_bayes_two_draws": "הסקה על מקור לאחר שתי שליפות",
  "quant_exactly_one_divisor": "ספירת מספרים המתחלקים בדיוק בגורם אחד",
  "quant_integer_packages": "בחירת חבילות בעלות מזערית",
  "quant_periodic_rates": "קצבים מחזוריים עם מנוחות",
  "quant_grid_paths": "מסלולי רשת עם מכשולים",
  "quant_fixed_points": "שיבוצים עם מספר התאמות מדויק",
  "quant_integer_optimization": "אופטימיזציה בשלמים בשני משאבים",
  "quant_bayes_reinforcement": "הסתברות מותנית אחרי שינוי ההרכב",
  "quant_circular_synchronization": "סנכרון תנועה מעגלית",
  "quant_circular_arrangements": "סידור מעגלי עם איסורי סמיכות",
  "quant_bounded_distributions": "חלוקה עם חסמים וזוגיות",
  "quant_digit_divisibility_count": "ספירת מספרים ותנאי חלוקה",
  "quant_cube_conditional_probability": "צביעת קוביות והסתברות מותנית",
  "quant_divisor_factorization": "מספר מחלקים ופירוק לגורמים",
  "quant_triangle_area_ratios": "יחסי שטחים וחיתוך קטעים",
  "quant_lattice_rectangle_count": "ספירת מלבנים תחת אילוצים",
  "quant_conditional_dice_count": "הסתברות מותנית בארבע קוביות",
  "quant_optimal_stopping": "בחירה מיטבית והסקה לאחור",
  "spatial_exact_match": "התאמה חזותית מדויקת",
  "spatial_containment": "יחסי פנים וחוץ",
  "spatial_relative_position": "מיקום יחסי בלוח",
  "spatial_closed_boundary": "קווי מתאר פתוחים וסגורים",
  "spatial_part_whole": "השלמת צורה מחלקים",
  "spatial_shape_attributes": "תכונות צורות וספירת פינות",
  "spatial_grid_matching": "התאמת דגם משבצות",
  "spatial_direction": "כיווני חצים",
  "spatial_orthographic_views": "התאמת מבט חזית ומבט צד",
  "spatial_minimum_structure": "מבטים ומספר קוביות מזערי",
  "spatial_polyomino_assembly": "הרכבת צללית משני חלקים",
  "spatial_multi_piece_assembly": "הרכבת צללית משלושה חלקים",
  "spatial_diagonal_paper_folding": "קיפולים אלכסוניים וניקוב נייר",
  "spatial_fold_boundary_cases": "נקבים על קווי קיפול",
  "spatial_rotated_exclusive_overlay": "סיבוב ושילוב שכבות ללא חפיפות",
  "spatial_three_layer_mask": "שלוש שכבות ומסכה",
  "majority_after_transforms": "שילוב שלוש שכבות לפי רוב לאחר המרות",
  "spatial_inverse_transformations": "שחזור הפוך של פעולות מרחביות",
  "spatial_route_planning": "תכנון מסלול עם תחנת ביניים",
  "spatial_cube_rolling": "גלגול קובייה לאורך מסלול",
  "spatial_net_marker_orientation": "כיווני סימנים לאחר קיפול פריסה",
  "spatial_3d_chirality": "סיבובים במרחב והבחנה משיקוף",
  "spatial_horizontal_sections": "חתכים אופקיים וסיבוב",
  "spatial_embedded_figures": "איתור צורות מוטמעות בלוח",
  "spatial_cube_view_consistency": "הסקת פאות וכיוונים מכמה מבטים",
  "gap2_20261129_quant_001": "הפרש בין קריאות מצטברות",
  "gap2_20261129_quant_002": "בחירת המכנה בסקר",
  "gap2_20261129_quant_003": "התאמת מתכון והמרת יחידות מסה",
  "gap2_20261129_quant_004": "חיוב על יחידת זמן שהתחילה",
  "gap2_20261129_quant_005": "חציון מתוך טבלת שכיחויות",
  "gap2_20261129_quant_006": "שינוי בכמות לעומת שינוי בשיעור",
  "gap2_20261129_quant_007": "איחוד נתוני צריכה לפי המכנה הנכון",
  "gap2_20261129_quant_008": "רווח נטו ומכנה עלות לאחר עמלה",
  "gap2_20261129_quant_009": "קנה מידה של אורך לעומת שטח",
  "gap2_20261129_quant_010": "שטח פנים חיצוני של תיבה ללא מכסה",
  "gap2_20261129_quant_011": "קצב גידול נטו של צבר בקשות פתוחות",
  "gap2_20261129_quant_012": "קשר בין זווית פנימית לחיצונית במצולע",
  "gap2_20261129_quant_013": "שחזור שינוי בתמהיל מתוך שיעורי הצלחה",
  "gap2_20261129_quant_014": "נפח מים והכרעה אם גוף שקוע במלואו",
  "gap2_20261129_quant_015": "תיקנון שיעור לפי משקלי האוכלוסייה",
  "gap2_20261129_quant_016": "השוואת תעריפים מדורגים וגבולות שוויון",
  "gap2_20261129_quant_017": "גבול כמותי מתוך אחוזים מעוגלים",
  "gap2_20261129_quant_018": "רגישות תהליך דו־שלבי לקיצור שלב",
  "gap2_20261129_quant_019": "שטח מרבי של מלבן בתוך משולש ישר־זווית",
  "gap2_20261129_quant_020": "חלוקה יחסית עם תקרות שונות",
  "gap2_20261129_quant_021": "חסם להפרש ממוצע וחציון מנתונים מקובצים",
  "gap2_20261129_quant_022": "עלות מזערית בתעריף מדורג עם דמי פתיחה",
  "gap2_20261129_quant_023": "חתך מקביל המחלק טרפז לשטחים שווים",
  "gap2_20261129_quant_024": "שחזור סל קבוע משלוש מערכות מחירים",
  "reading_explicit_detail": "איתור מידע מפורש",
  "reading_causal_relation": "קשר סיבתי",
  "reading_reference": "אזכורים וקישור בין משפטים",
  "reading_temporal_sequence": "סדר זמנים",
  "reading_condition_scope": "תנאים וסייגים",
  "reading_contextual_meaning": "משמעות ביטוי בהקשר",
  "reading_purpose": "מטרה ותפקיד של דוגמה או בחירה",
  "reading_main_idea": "רעיון מרכזי והבחנות",
  "reading_supported_inference": "מסקנה מבוססת על הקטע",
  "spatial_translation": "הזזה של דגם ללא שינוי כיוון",
  "spatial_uniform_scaling": "הגדלה אחידה ושמירת פרופורציות",
  "spatial_symmetry_count": "מספר צירי סימטריה של מתאר",
  "spatial_connected_regions": "הבחנה בין חיבור בצלע לנגיעה בפינה",
  "spatial_negative_space_fit": "התאמת חלק לשטח ריק",
  "spatial_occlusion_order": "הסקת סדר שכבות מתוך הסתרה",
  "spatial_nested_square_count": "ספירת ריבועים מורכבים באיור",
  "spatial_contour_extraction": "חילוץ גבול חיצוני של צורה",
  "spatial_ray_reflection": "מעקב אחר מסלול בהחזרות",
  "spatial_aperture_intersection": "חפיפה של פתחים ומעבר אור",
  "spatial_sliding_tiles": "מעקב אחר החלפה עם מקום ריק",
  "spatial_path_connector": "התאמת מקטע להמשכיות של קו",
  "spatial_cube_net_validity": "בדיקת תקינות של פריסת קובייה",
  "spatial_painted_cuboid": "ספירת פאות צבועות אחרי פירוק תיבה",
  "spatial_vertical_section": "הבחנה בין חתך פנימי למבט חיצוני",
  "spatial_three_view_consistency": "שילוב מפת נוכחות ושני מבטי גובה",
  "spatial_run_length_grid": "פענוח לוח לפי רצפים בשורות ובעמודות",
  "spatial_domino_tileability": "ריצוף עם תאים חסרים ושמירת זוגיות",
  "spatial_one_stroke_trail": "מסלול רציף ללא חזרה על קטע",
  "spatial_wrapping_navigation": "ניווט יחסי עם מעבר בין קצוות",
  "quant_overlapping_window_reconstruction": "שחזור נתונים מסכומים חופפים",
  "quant_affine_iteration_threshold": "התקרבות לערך קבוע בתהליך חוזר",
  "quant_pigeonhole_fixed_difference": "הבטחת הפרש קבוע בשיקול קיצון",
  "quant_three_set_overlap_extremum": "חסם קיצוני מחפיפות של שלוש קבוצות",
  "quant_gcd_lcm_minimum_sum": "שחזור שני מספרים ממחלק ומכפלה משותפים",
  "quant_factorial_zero_plateau": "ספירת ערכים לפי אפסים בסוף עצרת",
  "quant_position_weighted_digit_sum": "סכום מספרים תחת אילוצי ספרות",
  "quant_merge_operation_invariant": "גילוי גודל הנשמר בתהליך איחוד",
  "quant_absolute_distance_integer_count": "ספירת נקודות מתוך סכום מרחקים",
  "quant_concentric_annulus_tangent_chord": "שטח טבעת מתוך מיתר משיק",
  "quant_right_triangle_hypotenuse_altitude": "שטח משולש מתוך חלקי היתר",
  "quant_bouncing_distance_event_boundary": "מרחק כולל בתהליך עם קפיצות חוזרות",
  "quant_forbidden_pair_matching": "זיווג אקראי עם זוגות אסורים",
  "quant_expected_distinct_categories": "תוחלת מספר הסוגים שנצפו",
  "quant_conditional_system_failure": "הסתברות מותנית במערכת רכיבים",
  "quant_prefix_balance_sequences": "ספירת סדרות שאינן יורדות מתחת לאפס",
  "quant_reconstruct_urn_from_probability": "שחזור הרכב מתוך הסתברות לזוג",
  "quant_binary_run_compositions": "ספירת רצפים לפי מספר החלפות",
  "quant_distinct_integer_convex_minimum": "מזעור סכום ריבועים של שלמים שונים",
  "quant_tournament_points_reconstruction": "שחזור תוצאות מתוך סכום נקודות",
  "quant_contiguous_sum_residue_count": "ספירת קטעים רצופים לפי שאריות סכומים",
  "quant_maximin_integer_allocation": "חלוקה שממקסמת תוצאה מובטחת",
  "quant_independent_toggle_parity": "הסתברות לפי זוגיות מספר החלפות",
  "quant_balanced_scale_complete_range": "טווח שלם שניתן לשקול עם ארבע משקולות",
  "completion_context_opposition": "בחירת תכונה לפי תיאור מפורש",
  "completion_context_material": "בחירת מילה לפי הגדרה בהקשר",
  "completion_permission_word": "הבחנה בין רשות לחובה",
  "completion_responsibility": "הבנת ביטוי לפי פעולה",
  "completion_disambiguating_names": "הבנת פעולה שמבדילה בין פריטים",
  "completion_reference_order": "הבחנה בין קבוצה שלמה לחלק ממנה",
  "completion_polysemy_resolution": "הבחנה בין דחייה בזמן לפסילה",
  "completion_fixed_vs_variable": "הבחנה בין כלל קבוע למימוש משתנה",
  "completion_exception_intersection": "תחולת חריג על שתי קבוצות",
  "completion_reported_claim_scope": "הבחנה בין דיווח על עמדה לאימוצה",
  "completion_alternative_routes": "הסקה משתי דרכי עמידה בכלל",
  "completion_version_date_scope": "תחולת כלל לפי תאריך יצירה ולא עדכון",
  "completion_metric_condition": "בדיקת גבול של מדד יחיד",
  "completion_counterfactual_policy": "הבדלה בין תנאי להחלת כלל לבין תוצאתו",
  "completion_nested_qualification": "היקף הסכמה וביקורת בתוך טענה מסויגת",
  "completion_selection_evidence": "הבחנה בין תוכן שנכלל לבין כלל בחירה",
  "reading_symbol_definition": "פירוש סימון מתוך הוראה",
  "reading_label_scope": "זיהוי משמעות של תווית",
  "reading_included_service": "קריאת פירוט של שירות",
  "reading_revision_detail": "זיהוי פרט שהשתנה בהודעה",
  "reading_audience_condition": "התאמת הודעה לנמען",
  "reading_relative_time": "פענוח זמן יחסי בהודעה",
  "reading_quotation_source": "הבחנה בין דוברים בקטע",
  "reading_reference_possessive": "פתרון אזכור של חפץ",
  "reading_rule_location_scope": "תחולת כלל על אזור מוגדר",
  "reading_tone_in_context": "הסקת כוונה מהקשר ולא ממשמעות מילולית",
  "reading_summary_multiple_criteria": "בחירת כותרת המשקפת שני היבטים",
  "reading_rule_purpose_transfer": "העברת עיקרון ממקרה למקרה",
  "reading_guiding_principle": "זיהוי העיקרון שמנחה התנגדות להצעה",
  "reading_descriptive_normative": "הבחנה בין תיאור שימוש לבין המלצה",
  "reading_survival_bias": "הבחנה בין מה שנוצר לבין מה שנשמר",
  "reading_counterargument_dependency": "בחינת נימוק באמצעות שינוי בהנחותיו",
  "spatial_parallel_identification": "זיהוי קווים מקבילים",
  "spatial_relative_size": "השוואת גודל באותו קנה מידה",
  "spatial_enclosed_hole": "הבחנה בין חור סגור לפתח",
  "spatial_full_edge_contact": "מגע בצלע שלמה לעומת פינה ורווח",
  "spatial_curved_contour": "הבחנה בין קו עקום לקטע ישר",
  "spatial_center_location": "מיקום מרכז ביחס לקו מתאר",
  "spatial_polyomino_perimeter": "חישוב גבול משותף בהיקף דגם",
  "spatial_edge_matching": "התאמת שפות פנימיות וחיצוניות",
  "spatial_grid_segment_crossing": "מעבר בפנים תא לעומת נגיעה בקודקוד",
  "spatial_polycube_surface": "שטח פנים דרך מספר החיבורים",
  "spatial_quadtree_partition": "חלוקה היררכית לפי אחידות",
  "spatial_triangular_prism_net": "קיפול פס דפנות ושני מכסים",
  "spatial_two_agent_coordination": "תיאום תנועה ומניעת התנגשות",
  "spatial_fold_layer_order": "סדר שכבות בקיפול רב־שלבי",
  "spatial_double_rotation_slice": "שני סיבובים במרחב וזיהוי שכבה",
  "spatial_tomographic_reconstruction": "שילוב ספירות משלושה כיוונים",
  "spatial_simultaneous_neighbour_rule": "חוק שכנים ועדכון בו־זמני",
  "spatial_max_empty_rectangle": "אופטימיזציה של שטח פנוי",
  "spatial_box_push_planning": "תכנון דחיפות עם מגבלת גישה",
  "spatial_jump_waypoints": "מסלולי קפיצה דרך תחנות חובה",
  "spatial_row_cycle_optimization": "חסם מינימום בסידור מחזורי",
  "spatial_glyph_constraint_grid": "הסקה משילוב אילוצי שורה ואזור",
  "spatial_contour_profile": "המרת מפה של תחומים לפרופיל גובה",
  "spatial_open_cavity_surface": "שטח פנים של חלל פתוח",
  "quant_cumulative_counter": "הפרש בין קריאות מצטברות",
  "quant_response_denominator": "בחירת המכנה בסקר",
  "quant_recipe_mass_scaling": "התאמת מתכון והמרת יחידות מסה",
  "quant_started_interval_tariff": "חיוב על יחידת זמן שהתחילה",
  "quant_frequency_median": "חציון מתוך טבלת שכיחויות",
  "quant_rate_vs_count_change": "שינוי בכמות לעומת שינוי בשיעור",
  "quant_pooled_fuel_rate": "איחוד נתוני צריכה לפי המכנה הנכון",
  "quant_net_margin_after_fee": "רווח נטו ומכנה עלות לאחר עמלה",
  "quant_map_area_scale": "קנה מידה של אורך לעומת שטח",
  "quant_open_box_surface": "שטח פנים חיצוני של תיבה ללא מכסה",
  "quant_queue_net_growth": "קצב גידול נטו של צבר בקשות פתוחות",
  "quant_regular_polygon_angles": "קשר בין זווית פנימית לחיצונית במצולע",
  "quant_composition_shift": "שחזור שינוי בתמהיל מתוך שיעורי הצלחה",
  "quant_displacement_regime": "נפח מים והכרעה אם גוף שקוע במלואו",
  "quant_population_standardization": "תיקנון שיעור לפי משקלי האוכלוסייה",
  "quant_piecewise_plan_comparison": "השוואת תעריפים מדורגים וגבולות שוויון",
  "quant_rounded_percentage_bounds": "גבול כמותי מתוך אחוזים מעוגלים",
  "quant_pipeline_bottleneck_sensitivity": "רגישות תהליך דו־שלבי לקיצור שלב",
  "quant_inscribed_rectangle_optimum": "שטח מרבי של מלבן בתוך משולש ישר־זווית",
  "quant_capped_proportional_allocation": "חלוקה יחסית עם תקרות שונות",
  "quant_grouped_statistics_extremum": "חסם להפרש ממוצע וחציון מנתונים מקובצים",
  "quant_tiered_cost_lower_bound": "עלות מזערית בתעריף מדורג עם דמי פתיחה",
  "quant_trapezoid_equal_area_cut": "חתך מקביל המחלק טרפז לשטחים שווים",
  "quant_fixed_basket_reconstruction": "שחזור סל קבוע משלוש מערכות מחירים",
  "condition_chain": "שרשרת של תנאי אם–אז",
  "contrapositive": "הסקה באמצעות היפוך ושלילה",
  "necessary_sufficient": "הבחנה בין תנאי הכרחי למספיק",
  "conditional_inference": "הסקה מכלל מותנה",
  "categorical_syllogism": "הסקה בין קבוצות וכמתים",
  "conditional_rule_test": "בחירת בדיקות להפרכת כלל",
  "knowledge_elimination": "הסקה מתוך הידע של משתתפים",
  "fixed_truth_count": "מספר קבוע של טענות נכונות",
  "truth_liar_constraints": "עקביות בין דוברי אמת ושקר",
  "truth_liars": "דוברי אמת ושקר",
  "three_way_text_evidence": "נכון, לא נכון או לא ניתן לדעת מתוך קטע",
  "causal_claim_evidence": "בדיקת תמיכה בטענה סיבתית",
  "condition_scope_evidence": "תחולת כלל מותנה מתוך קטע",
  "decision_tree": "מעבר בעץ החלטה",
  "letter_instruction_sequence": "ביצוע רצף פעולות על אותיות",
  "alphabetical_order": "סדר אלפביתי",
  "letter_number_code": "קידוד אותיות למספרים",
  "linear_constraints": "סידור ליניארי לפי אילוצים",
  "comparison_ranking": "דירוג על סמך השוואות",
  "transitive_ranking": "שרשרת דירוג טרנזיטיבית",
  "partial_order_maximum": "זיהוי מקסימום בסדר חלקי",
  "one_to_one_assignment": "שיוך חד־חד־ערכי",
  "product_counting": "עקרון הכפל במנייה",
  "kinship_chain": "שרשרת יחסי משפחה",
  "part_whole_relation": "יחס בין חלק לשלם",
  "opposite_relation": "יחס של ניגוד",
  "tool_function_relation": "יחס בין כלי לפעולה",
  "creator_product_relation": "יחס בין יוצר לתוצר",
  "cause_result_relation": "יחס בין סיבה לתוצאה",
  "absence_relation": "יחס המוגדר באמצעות היעדר",
  "semantic_pair_relation": "הקבלה ביחס בין מושגים",
  "antonyms": "בחירת מילה מנוגדת",
  "synonym_selection": "בחירת מילה נרדפת",
  "contextual_word_meaning": "פירוש מילה במשפט",
  "word_definition": "בחירת מילה לפי הגדרה",
  "word_classification": "מיון לפי קבוצת משמעות",
  "word_meaning": "משמעות מילה או ביטוי",
  "idiom_in_context": "פירוש ביטוי בהקשר",
  "anachronism_in_context": "זיהוי אנכרוניזם בהקשר",
  "contrast_completion": "השלמה לפי ניגוד או ויתור",
  "causal_completion": "השלמה לפי קשר סיבתי",
  "additive_completion": "השלמה לפי הוספה והרחבה",
  "purpose_completion": "השלמה לפי מטרה ואמצעי",
  "open_sentence_completion": "המשך משפט פתוח",
  "open_argument_completion": "השלמת מהלך טיעון",
  "conditional_word_selection": "בחירת מילה לפי כלל וחריג",
  "confounded_causal_claim": "זיהוי משתנה מתערב בהסקה סיבתית",
  "isolating_component_effect": "הפרדת תרומתם של רכיבים",
  "evidence_vs_refutation": "הבחנה בין היעדר ראיה להפרכה",
  "goal_means_recommendation": "בחירת אמצעי התואם מטרה",
  "argument_assumption": "הנחה הנחוצה לטיעון",
  "argument_evidence_test": "השפעת ראיה על טיעון",
  "argument_strengthening": "חיזוק או החלשת טיעון",
  "argument_evaluation": "בחינת תקפות המסקנה",
  "sentence_scope_interpretation": "היקף ומשמעות של משפט",
  "negating_conditional_claim": "שלילת טענה מותנית",
  "negated_statement": "שלילת טענה",
  "matrix_xor": "שילוב סימנים בלעדי ללא חפיפות",
  "matrix_union": "איחוד סימנים במטריצה",
  "matrix_cycle": "מחזוריות במטריצה",
  "matrix_attribute_rule": "שילוב תכונות במטריצה",
  "visual_size_relation": "אנלוגיה של שינוי גודל",
  "visual_fill_relation": "אנלוגיה של שינוי מילוי",
  "visual_analogy_transform": "אנלוגיה של המרת צורה",
  "rotation_and_fill": "סיבוב ושינוי מילוי",
  "outlier_fill": "חריג לפי מילוי",
  "compound_transform": "הרכבת כמה המרות",
  "rotation": "סיבוב צורה",
  "reflection": "שיקוף צורה",
  "cube_structure": "ספירת מבנה קוביות",
  "paper_folding": "קיפול וניקוב נייר",
  "solid_net": "התאמת פריסה לגוף",
  "orthographic_views": "התאמת מבטים אורתוגרפיים",
  "painted_solid": "קוביות צבועות לאחר חיתוך",
  "interior_count": "מניית קוביות פנימיות",
  "shape_assembly": "הרכבת צורה מחלקים",
  "grid_route": "מסלול על לוח",
  "count_shapes": "ספירת צורות",
  "geometric_measure": "מדידה גאומטרית",
  "shape_attribute_definition": "זיהוי לפי תכונות צורה",
  "visual_sequence": "חוקיות ברצף צורות",
  "isosceles_height_pythagoras": "גובה במשולש שווה־שוקיים ופיתגורס",
  "constant_output_from_time": "תפוקה מתוך קצב וזמן",
  "identical_parallel_constant_producers": "יצרנים זהים במקביל",
  "add_one_group_fixed_other": "שינוי יחס בעקבות הוספה לקבוצה",
  "consecutive_triple_outer_product": "מספרים עוקבים ומכפלת הקיצוניים",
  "difference_from_sum_product": "שחזור הפרש מתוך סכום ומכפלה",
  "committee_minimum_group_count": "חסם על הרכב ועדה",
  "pigeonhole_guaranteed_pair": "הבטחת זוג בעקרון שובך היונים",
  "successive_fractional_remainders": "שברים עוקבים מתוך יתרה",
  "three_sets_triple_intersection": "שלוש קבוצות וחיתוך משולש",
  "two_sets_exactly_one": "מנייה של חברות בקבוצה אחת בלבד",
  "two_sets_intersection_from_neither": "חיתוך מתוך משלימים",
  "two_score_categories_fixed_total": "שני סוגי ניקוד וסכום קבוע",
  "verbal_completion_contrast": "ניגוד בין חלקי משפט",
  "verbal_completion_change": "שינוי מצב לאורך המשפט",
  "verbal_completion_sequence": "רצף אירועים",
  "verbal_completion_resumption": "חזרה לפעילות לאחר הפסקה",
  "verbal_completion_exclusive_choice": "בחירה בלעדית בין חלופות",
  "verbal_completion_aspect": "שלב בהתרחשות פעולה",
  "verbal_completion_condition": "תנאי והשלכתו",
  "verbal_completion_length_content": "הבחנה בין אורך לתוכן",
  "verbal_completion_priority_concession": "עדיפות לצד ויתור",
  "verbal_completion_description_explanation": "תיאור לעומת הסבר",
  "verbal_completion_goal_method": "מטרה לעומת דרך פעולה",
  "verbal_completion_equal_not_inferior": "שוויון לעומת היעדר נחיתות",
  "verbal_completion_necessary_sufficient": "תנאי הכרחי ומספיק במשפט",
  "verbal_completion_reporting_bias": "הטיית דיווח",
  "verbal_completion_aggregate_scope": "יחיד לעומת נתון מצרפי",
  "verbal_completion_relevance_of_reply": "רלוונטיות התשובה לטענה",
  "verbal_completion_denial_and_belief": "הכחשה לעומת אמונה",
  "verbal_completion_negated_quantifier": "שלילה של כמת",
  "verbal_completion_conditional_converse": "הבחנה בין תנאי להיפוכו",
  "verbal_completion_joint_change_evidence": "שינויים מקבילים והראיה הנובעת מהם",
  "completion_context": "בחירת מילה לפי ההקשר",
  "ordering_ranking": "יחסי סדר ודירוג",
  "completion_scope": "שלילה, כמתים והיקף טענה",
  "completion_conditions": "תנאים, סייגים וחריגים",
  "embedded_passage_detail": "איתור פרט מפורש",
  "embedded_passage_inference": "הסקה מבוססת על הקטע",
  "embedded_passage_purpose": "מטרת הטקסט ותפקיד רכיב",
  "embedded_passage_main_idea": "רעיון מרכזי וסיכום",
  "embedded_passage_time": "סדר זמנים",
  "embedded_passage_causality": "קשר סיבתי בטקסט",
  "ordering_linear": "סידור בשורה",
  "argumentation_classification": "יוצא דופן על פי כלל",
  "deduction_negation": "שלילה ושקילות",
  "reading_detail": "איתור פרט מפורש",
  "ordering_circular": "סידור במעגל",
  "instructions_codes": "קידוד ומיפוי סמלים",
  "combinatorics_optimization": "תכנון מיטבי והבטחת תוצאה",
  "arithmetic_equations": "אילוצים ומשוואות",
  "combinatorics_counting": "מניית אפשרויות",
  "deduction_exclusive": "או בלעדי ושילוב תנאים",
  "explicit_fact_retrieval": "שליפת נתון מתוך תיאור קצר",
  "sequences_numeric": "סדרות מספריות",
  "verbal_conclusion": "מסקנה מתחייבת",
  "reading_argument": "מבנה טיעון והבחנות בטקסט",
  "reading_inference": "הסקה מבוססת על הקטע",
  "reading_context_meaning": "משמעות בהקשר וטון",
  "reading_causality": "קשר סיבתי בטקסט",
  "formal_exclusive": "או בלעדי ושילוב תנאים",
  "doubling_sequence": "סדרה מספרית המנוסחת במילים",
  "sequences_tables": "חוקיות בטבלאות",
  "algebra_linear": "משוואה ליניארית",
  "number_theory_remainder": "שאריות ומחזוריות",
  "geometry_plane": "שטחים, היקפים וזוויות",
  "geometry_solid": "נפח ושטח פנים",
  "percentages_basic": "אחוז מתוך כמות",
  "probability_basic": "הסתברות פשוטה",
  "rates_relative": "תנועה יחסית ומפגש",
  "ratios_direct": "חלוקה ויחס ישר",
  "statistics_weighted": "ממוצע משוקלל",
  "rates_work": "עבודה משותפת",
  "completion_connectors": "קשרים לוגיים בין חלקי משפט",
  "odd_one_out": "יוצא דופן על פי כלל",
  "probability_conditional": "מידע מותנה ודגימה",
  "rates_net": "קצב נטו ותהליכים בשלבים",
  "ratios_composition": "הרכב ותערובות משתנים",
  "rates_motion": "מרחק, מהירות וזמן",
  "statistics_mean": "ממוצע ושינוי בקבוצה",
  "combinatorics_arrangements": "סידורים תחת אילוצים",
  "number_theory_digits": "ספרות וייצוג מספרים",
  "percentages_successive": "שינויים עוקבים באחוזים",
  "number_theory_primes": "מספרים ראשוניים",
  "arithmetic_fractions": "שברים ומספרים עשרוניים",
  "algebra_ages": "בעיות גיל",
  "arithmetic_powers": "חזקות ושורשים",
  "geometry_scale": "שינוי קנה מידה בגאומטריה",
  "combinatorics_selections": "בחירה ללא חשיבות לסדר",
  "geometry_pythagorean": "יחסים במשולש ישר־זווית",
  "number_theory_divisibility": "התחלקות וגורמים",
  "percentages_inverse": "שחזור הבסיס או האחוז",
  "algebra_simultaneous": "מערכת משוואות",
  "number_theory_gcd_lcm": "מחלק וכפולה משותפים",
  "algebra_functions": "פונקציות והצבה",
  "arithmetic_units": "המרת יחידות",
  "verbal_instruction": "יישום הוראות מילוליות",
  "sentence_interpretation": "דיוק ניסוח ודו־משמעות"
};


export const TAXONOMY_CATALOG = { version: 1, domains: TAXONOMY_DOMAINS, skills: TAXONOMY_SKILLS, subskills: TAXONOMY_SUBSKILLS } as const;
const domainById = new Map(TAXONOMY_DOMAINS.map(row => [row.id, row]));
const skillById = new Map(TAXONOMY_SKILLS.map(row => [row.id, row]));
const subskillById = new Map(TAXONOMY_SUBSKILLS.map(row => [row.id, row]));

export function getSkillsForDomain(domainId: string): readonly TaxonomySkill[] {
  return TAXONOMY_SKILLS.filter(row => row.domainId === domainId);
}
export function getSubskillsForSkill(skillId: string): readonly TaxonomySubskill[] {
  return TAXONOMY_SUBSKILLS.filter(row => row.skillId === skillId);
}
export function getTaxonomyLabels(taxonomy?: Partial<QuestionTaxonomy> | null) {
  const domain = domainById.get(taxonomy?.domainId ?? '')?.label ?? 'טרם סווג';
  const skill = skillById.get(taxonomy?.skillId ?? '')?.label ?? 'טרם סווג';
  const subskill = subskillById.get(taxonomy?.subskillId ?? '')?.label ?? 'טרם סווג';
  const familyKey = typeof taxonomy?.familyId === 'string' ? taxonomy.familyId.split(':').slice(1).join(':') : '';
  return { domain, skill, subskill, responseFormat: taxonomy?.responseFormat === 'true_false' ? 'נכון / לא נכון' : taxonomy?.responseFormat === 'single_choice' ? 'בחירה מרובה — תשובה אחת' : 'טרם הוגדר', family: FAMILY_LABELS[familyKey] ?? (taxonomy?.familyId ? subskill : 'טרם הוגדרה') };
}

/** Reject inconsistent or incomplete confirmed mappings; an explicit unresolved mapping remains visible for triage. */
export function validateQuestionTaxonomy(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['מיפוי המיומנויות חסר'];
  const taxonomy = value as Partial<QuestionTaxonomy>;
  const errors: string[] = [];
  if (taxonomy.version !== 1) errors.push('גרסת המיפוי אינה נתמכת');
  const domain = domainById.get(taxonomy.domainId ?? '');
  const skill = skillById.get(taxonomy.skillId ?? '');
  const subskill = subskillById.get(taxonomy.subskillId ?? '');
  if (!domain) errors.push('יש לבחור תחום מוכר');
  if (!skill || skill.domainId !== taxonomy.domainId) errors.push('המיומנות אינה שייכת לתחום שנבחר');
  if (!subskill || subskill.skillId !== taxonomy.skillId) errors.push('תת־המיומנות אינה שייכת למיומנות שנבחרה');
  if (!['single_choice','true_false'].includes(taxonomy.responseFormat ?? '')) errors.push('דרך המענה אינה תקינה');
  if (typeof taxonomy.familyId !== 'string' || !/^[a-z0-9][a-z0-9_:.\-]{2,159}$/.test(taxonomy.familyId)) errors.push('משפחת השאלות חייבת להכיל מזהה תקין באורך 3–160 תווים');
  if (!Number.isInteger(taxonomy.editorialDifficulty) || Number(taxonomy.editorialDifficulty) < 1 || Number(taxonomy.editorialDifficulty) > 10) errors.push('רמת הקושי העריכתית חייבת להיות מספר שלם בין 1 ל־10');
  if (!['reviewed','rule_based','needs_review'].includes(taxonomy.classificationStatus ?? '')) errors.push('מצב בדיקת המיפוי אינו תקין');
  if (typeof taxonomy.confidence !== 'number' || !Number.isFinite(taxonomy.confidence) || taxonomy.confidence < 0 || taxonomy.confidence > 1) errors.push('רמת הביטחון במיפוי אינה תקינה');
  if (typeof taxonomy.method !== 'string' || !taxonomy.method.trim()) errors.push('יש לתעד את שיטת הסיווג');
  if (typeof taxonomy.evidence !== 'string' || !taxonomy.evidence.trim()) errors.push('יש לתעד נימוק למיפוי');
  if (typeof taxonomy.classifiedBy !== 'string' || !taxonomy.classifiedBy.trim()) errors.push('יש לתעד מי סיווג');
  if (typeof taxonomy.classifiedAt !== 'string' || !Number.isFinite(Date.parse(taxonomy.classifiedAt))) errors.push('מועד הסיווג אינו תקין');
  if (taxonomy.contentRevision !== undefined && (!Number.isInteger(taxonomy.contentRevision) || taxonomy.contentRevision < 1)) errors.push('גרסת התוכן אינה תקינה');
  if (typeof taxonomy.skillId === 'string' && taxonomy.skillId.endsWith('_unclassified') && taxonomy.classificationStatus !== 'needs_review') errors.push('סיווג שטרם הוכרע חייב להישאר ממתין לבדיקה');
  const calibrated = taxonomy.calibratedDifficulty;
  if (calibrated != null && (!Number.isFinite(calibrated.value) || calibrated.value < 1 || calibrated.value > 10 || !Number.isInteger(calibrated.sampleSize) || calibrated.sampleSize < 1 || !Number.isFinite(Date.parse(calibrated.measuredAt)))) errors.push('נתוני כיול הקושי אינם תקינים');
  return errors;
}
