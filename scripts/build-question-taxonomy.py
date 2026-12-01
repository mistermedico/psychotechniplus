from pathlib import Path
import json,re,hashlib,collections,sys,datetime
BASE=Path(__file__).resolve().parents[1]
WORK=Path.cwd()
REPO=BASE
OVERRIDE_FILES=[]
STAMP=datetime.datetime.now(datetime.timezone.utc).isoformat()
DOMAIN_LABELS={'topic_quantitative':'חשיבה כמותית','topic_verbal':'חשיבה מילולית','topic_logic':'היגיון והסקה','topic_spatial':'חשיבה צורנית ומרחבית','topic_english':'אנגלית'}
# Fixed semantic categories. Existing question_type stays unchanged for renderer compatibility.
SPEC={
'quantitative':{
 'arithmetic':('חשבון ויחידות',{'basic':'פעולות חשבון וכמויות','fractions':'שברים ומספרים עשרוניים','units':'המרת יחידות','signed':'מספרים מכוונים','powers':'חזקות ושורשים','money':'עלות ועודף','elapsed':'משך זמן ולוחות זמנים'}),
 'percentages':('אחוזים ושינויים',{'basic':'אחוז מתוך כמות','successive':'שינויים עוקבים באחוזים','inverse':'שחזור הבסיס או האחוז','margin':'רווח ועלויות באחוזים'}),
 'ratios':('יחסים ופרופורציות',{'direct':'חלוקה ויחס ישר','inverse':'יחס הפוך','composition':'הרכב ותערובות משתנים','scale':'קנה מידה ויחס גדלים'}),
 'algebra':('אלגברה ומידול',{'linear':'משוואה ליניארית','simultaneous':'מערכת משוואות','ages':'בעיות גיל','identities':'ביטויים וזהויות','functions':'פונקציות והצבה','inequalities':'אי־שוויונות ותחומים','reverse':'שחזור תהליך הפוך'}),
 'rates':('תנועה, עבודה והספק',{'motion':'מרחק, מהירות וזמן','relative':'תנועה יחסית ומפגש','work':'עבודה משותפת','net':'קצב נטו ותהליכים בשלבים'}),
 'geometry':('גאומטריה כמותית',{'plane':'שטחים, היקפים וזוויות','solid':'נפח ושטח פנים','scale':'שינוי קנה מידה בגאומטריה','pythagorean':'יחסים במשולש ישר־זווית'}),
 'probability':('הסתברות ותוחלת',{'basic':'הסתברות פשוטה','conditional':'הסתברות מותנית ותלות','complement':'אירוע משלים','expectation':'תוחלת וכללי עצירה'}),
 'combinatorics':('מנייה וצירופים',{'selections':'בחירה ללא חשיבות לסדר','arrangements':'סידורים תחת אילוצים','distributions':'חלוקת פריטים לקבוצות','paths':'מניית מסלולים ורצפים'}),
 'number_theory':('תכונות מספרים',{'divisibility':'התחלקות וגורמים','remainder':'שאריות ומחזוריות','gcd_lcm':'מחלק וכפולה משותפים','digits':'ספרות וייצוג מספרים','primes':'מספרים ראשוניים'}),
 'statistics':('נתונים וסטטיסטיקה',{'mean':'ממוצע ושינוי בקבוצה','weighted':'ממוצע משוקלל','median':'חציון ושכיחויות','extrema':'חסמים מתוך נתונים חלקיים'}),
 'sequences':('סדרות ותהליכים',{'numeric':'חוקיות בסדרה מספרית','iteration':'תהליך חוזר ותנאי עצירה'}),
 'optimization':('אילוצים ואופטימיזציה',{'integer':'מיטוב בכמויות שלמות','minimax':'הקצאה מיטבית וחסמים','invariant':'גדלים שנשמרים בתהליך','coverage':'כיסוי, הבטחה ועקרון שובך היונים'}),
},
'verbal':{
 'vocabulary':('אוצר מילים ומשמעות',{'meaning':'פירוש מילה או ביטוי','synonyms':'מילים נרדפות','antonyms':'ניגודים','classification':'מילה יוצאת דופן וקבוצות משמעות'}),
 'analogy':('אנלוגיות מילוליות',{'relations':'זיהוי יחס בין מושגים'}),
 'completion':('השלמת משפטים',{'context':'בחירת מילה לפי ההקשר','connectors':'קשרים לוגיים בין חלקי משפט','scope':'שלילה, כמתים והיקף טענה','conditions':'תנאים, סייגים וחריגים'}),
 'reading':('הבנת הנקרא',{'detail':'איתור פרט מפורש','main_idea':'רעיון מרכזי וסיכום','inference':'הסקה מבוססת על הקטע','causality':'קשר סיבתי בטקסט','reference':'אזכורים וקישוריות','time':'סדר זמנים','meaning':'משמעות בהקשר וטון','purpose':'מטרת הטקסט ותפקיד רכיב','scope':'תחולת תנאים וסייגים בטקסט','argument':'מבנה טיעון והבחנות בטקסט'}),
 'deduction':('הסקה מילולית פורמלית',{'conditional':'תנאי הכרחי ומספיק','quantifiers':'כל, חלק ואף אחד','negation':'שלילה והיקף טענה','exclusive':'או בלעדי ושילוב תנאים'}),
 'argumentation':('הבנה וביקורת של טיעונים',{'assumptions':'הנחה סמויה','conclusion':'מסקנה מתחייבת','evaluation':'הערכת טיעון והסקה סיבתית','strengthening':'חיזוק והחלשה','ambiguity':'דיוק ניסוח ודו־משמעות'}),
 'instructions':('הבנת הוראות',{'rules':'יישום הוראות מילוליות'}),
},
'logic':{
 'deduction':('הסקה פורמלית',{'conditional':'תנאי הכרחי ומספיק','quantifiers':'כמתים והכללות','negation':'שלילה ושקילות','exclusive':'או בלעדי ושילוב תנאים'}),
 'ordering':('סידור ושיבוץ',{'linear':'סידור בשורה','circular':'סידור במעגל','assignment':'שיוך ושיבוץ תחת אילוצים','ranking':'יחסי סדר ודירוג'}),
 'truth':('אמת ושקר',{'liars':'דוברי אמת, שקר ועקביות'}),
 'sets':('קבוצות ויחסים',{'overlap':'חפיפה והכלה בין קבוצות'}),
 'sequences':('סדרות וחוקיות',{'numeric':'סדרות מספריות','symbolic':'סדרות אותיות וסמלים','tables':'חוקיות בטבלאות'}),
 'arithmetic':('הסקה כמותית בהקשר לוגי',{'basic':'כמויות ופעולות חשבון','equations':'אילוצים ומשוואות'}),
 'probability':('הסקה הסתברותית',{'basic':'הסתברות מתוך נתונים','conditional':'מידע מותנה ודגימה'}),
 'combinatorics':('מנייה ותכנון',{'counting':'מניית אפשרויות','optimization':'תכנון מיטבי והבטחת תוצאה'}),
 'instructions':('הוראות ותהליכים',{'rules':'יישום כללי החלטה','codes':'קידוד ומיפוי סמלים'}),
 'argumentation':('הערכת מסקנות',{'evaluation':'הבחנה בין מסקנה לטענה אפשרית','classification':'יוצא דופן על פי כלל'}),
},
'spatial':{
 'discrimination':('הבחנה חזותית',{'match':'התאמה מדויקת','attributes':'תכונות צורות וכיוונים','relative':'מיקום וגודל יחסי','containment':'הכלה, חורים וחלל שלילי','contour':'קווי מתאר ופרופיל'}),
 'transformations':('המרות במישור',{'rotation':'סיבוב','reflection':'שיקוף','composition':'הרכבה והיפוך של פעולות','translation':'הזזה','scale':'שינוי קנה מידה'}),
 'patterns':('חוקיות חזותית',{'sequence':'סדרה צורנית','matrix':'מטריצה ושילוב סימנים','grid_rules':'כללי שינוי בלוח'}),
 'construction':('הרכבת צורות וגופים',{'assembly':'הרכבה מחלקים','cubes':'מבני קוביות ושכבות','painted':'קוביות צבועות','surface':'פאות ושטח פנים','nets':'פריסות גופים'}),
 'folding':('קיפול וניקוב',{'paper':'קיפול נייר וניקוב','layers':'שכבות, מסכות וסדר חפיפה'}),
 'views':('תפיסה תלת־ממדית',{'orthographic':'התאמת מבטים','sections':'חתכי גופים','orientation':'כיוון גוף וגלגול קובייה'}),
 'paths':('מסלולים ותכנון מרחבי',{'routes':'תכנון מסלול וקישור','rays':'מסלולי קרן והחזרה','tiles':'תנועת אריחים וחלקים','constraints':'מסלול תחת אילוצים'}),
 'geometry':('מנייה וגאומטריה חזותית',{'counting':'ספירת צורות ואזורים','tiling':'ריצוף וחלוקה','perimeter':'קווי שפה והיקף'}),
},
'english':{'reading':('הבנת הנקרא באנגלית',{'detail':'איתור מידע','inference':'הסקה מהטקסט'}),'vocabulary':('אוצר מילים באנגלית',{'meaning':'משמעות בהקשר'})}
}
for d in SPEC: SPEC[d]['unclassified']=('ממתין להכרעת סיווג',{'review':'נדרשת בדיקת מיומנות'})
SPEC['quantitative']['sets']=('קבוצות והכלה והפרדה',{'two':'שתי קבוצות וחיתוך','three':'שלוש קבוצות והכלה והפרדה'})
SPEC['quantitative']['rates'][1]['constant']='קצב קבוע ותפוקה'
SPEC['quantitative']['algebra'][1]['consecutive']='מספרים עוקבים'
SPEC['verbal']['vocabulary'][1]['context']='משמעות מילה בתוך משפט'
SPEC['verbal']['reading'][1]['evidence']='הערכת היגד על סמך הטקסט'
SPEC['verbal']['sequences']=('חוקיות מילולית ומספרית',{'numeric':'סדרה מספרית המנוסחת במילים'})
SPEC['logic']['text_evidence']=('הסקה מתוך מידע בטקסט',{'judgement':'הערכת היגד מול קטע','causality':'גבולות מסקנה סיבתית','conditions':'תחולת תנאים בתוך קטע'})
SPEC['logic']['completion']=('השלמת טיעון',{'connectors':'השלמה לפי קשרים לוגיים'})
SPEC['logic']['relations']=('יחסים וניווט',{'kinship':'יחסי משפחה','directions':'כיוונים ופניות'})
SPEC['logic']['instructions'][1]['retrieval']='שליפת נתון מתוך תיאור קצר'
SPEC['logic']['deduction'][1]['knowledge']='הסקה על סמך ידע של משתתפים'
SPEC['logic']['deduction'][1]['testing']='בדיקת כלל ודוגמה נגדית'
SPEC['spatial']['patterns'][1]['analogy']='אנלוגיה חזותית'
SPEC['spatial']['geometry'][1]['measure']='שטח, היקף ויחסי גדלים'
SKILLS=[];SUBSKILLS=[]
for d,skills in SPEC.items():
 for s,(label,subs) in skills.items():
  sid=f'{d}_{s}';SKILLS.append({'id':sid,'domainId':f'topic_{d}','label':label})
  for sub,lbl in subs.items():SUBSKILLS.append({'id':f'{sid}_{sub}','skillId':sid,'label':lbl})
CAT={'version':1,'domains':[{'id':k,'label':v} for k,v in DOMAIN_LABELS.items()],'skills':SKILLS,'subskills':SUBSKILLS}
LABELS={}

# Prior editorial subtopics are mapped through an explicit dictionary; no keyword guessing here.
KNOWN={}
def known(category, ids):
 for i in ids.split(): KNOWN[i]=category
known('arithmetic.units','quant_units')
known('arithmetic.elapsed','quant_time quant_offset_schedules')
known('arithmetic.basic','quant_order_operations quant_cumulative_counter')
known('arithmetic.fractions','quant_decimals quant_fraction_equivalence')
known('arithmetic.signed','quant_signed_numbers')
known('arithmetic.money','quant_money')
known('percentages.basic','quant_response_denominator')
known('percentages.inverse','quant_rounded_percentage_bounds')
known('percentages.successive','quant_rate_vs_count_change')
known('percentages.margin','quant_net_margin_after_fee')
known('ratios.direct','quant_recipe_mass_scaling quant_capped_proportional_allocation')
known('ratios.composition','quant_repeated_dilution quant_composition_shift quant_displacement_regime')
known('ratios.scale','quant_population_standardization')
known('algebra.linear','quant_break_even quant_piecewise_plan_comparison quant_tournament_points_reconstruction')
known('algebra.simultaneous','quant_fixed_basket_reconstruction quant_overlapping_window_reconstruction')
known('algebra.identities','quant_algebra_identities')
known('algebra.inequalities','quant_absolute_distance_integer_count')
known('algebra.reverse','quant_inverse_transfers')
known('rates.motion','quant_piecewise_motion quant_pooled_fuel_rate quant_bouncing_distance_event_boundary')
known('rates.relative','quant_circular_synchronization')
known('rates.net','quant_periodic_rates quant_queue_net_growth quant_pipeline_bottleneck_sensitivity')
known('geometry.plane','quant_perimeter quant_geometry_tiling quant_triangle_area_ratios quant_regular_polygon_angles quant_trapezoid_equal_area_cut')
known('geometry.pythagorean','quant_geometry_pythagoras_area quant_right_triangle_hypotenuse_altitude quant_concentric_annulus_tangent_chord')
known('geometry.solid','quant_open_box_surface')
known('geometry.scale','quant_map_area_scale')
known('probability.complement','quant_probability_complement')
known('probability.conditional','quant_bayes_two_draws quant_bayes_reinforcement quant_cube_conditional_probability quant_conditional_dice_count quant_conditional_system_failure quant_reconstruct_urn_from_probability')
known('probability.expectation','quant_stopping_expectation quant_optimal_stopping quant_expected_distinct_categories')
known('combinatorics.arrangements','quant_arrangements_spacing quant_fixed_points quant_circular_arrangements quant_forbidden_pair_matching')
known('combinatorics.distributions','quant_bounded_distributions quant_binary_run_compositions')
known('combinatorics.paths','quant_grid_paths quant_prefix_balance_sequences')
known('combinatorics.selections','quant_lattice_rectangle_count')
known('number_theory.divisibility','quant_exactly_one_divisor quant_divisor_factorization quant_factorial_zero_plateau')
known('number_theory.remainder','quant_modular_constraints quant_power_cycles quant_contiguous_sum_residue_count')
known('number_theory.gcd_lcm','quant_gcd_lcm_minimum_sum')
known('number_theory.digits','quant_digit_divisibility_count quant_position_weighted_digit_sum')
known('statistics.median','quant_frequency_median')
known('statistics.median','quant_ordered_statistics')
known('statistics.extrema','quant_grouped_statistics_extremum')
known('sequences.iteration','quant_affine_iteration_threshold')
known('optimization.integer','quant_integer_packages quant_integer_optimization quant_started_interval_tariff quant_tiered_cost_lower_bound quant_distinct_integer_convex_minimum')
known('optimization.minimax','quant_inscribed_rectangle_optimum quant_three_set_overlap_extremum quant_maximin_integer_allocation')
known('optimization.invariant','quant_merge_operation_invariant quant_independent_toggle_parity')
known('optimization.coverage','quant_pigeonhole_fixed_difference quant_balanced_scale_complete_range')
# Reading and completion retain their semantic task even when formal logic is embedded.
known('reading.detail','reading_explicit_detail reading_symbol_definition reading_included_service reading_revision_detail')
known('reading.inference','reading_supported_inference reading_guiding_principle')
known('reading.causality','reading_causal_relation')
known('reading.reference','reading_reference reading_reference_possessive reading_quotation_source')
known('reading.time','reading_temporal_sequence reading_relative_time')
known('reading.scope','reading_condition_scope reading_label_scope reading_audience_condition reading_rule_location_scope')
known('reading.main_idea','reading_main_idea reading_summary_multiple_criteria')
known('reading.purpose','reading_purpose reading_rule_purpose_transfer')
known('reading.meaning','reading_contextual_meaning reading_tone_in_context')
known('reading.argument','reading_descriptive_normative reading_survival_bias reading_counterargument_dependency')
known('completion.context','verbal_completion_aspect verbal_completion_length_content verbal_completion_description_explanation verbal_completion_goal_method completion_context_material completion_permission_word completion_responsibility completion_disambiguating_names completion_polysemy_resolution completion_fixed_vs_variable')
known('completion.connectors','verbal_completion_contrast verbal_completion_change verbal_completion_sequence verbal_completion_resumption verbal_completion_priority_concession verbal_completion_equal_not_inferior completion_context_opposition')
known('completion.scope','verbal_completion_exclusive_choice verbal_completion_reporting_bias verbal_completion_aggregate_scope verbal_completion_relevance_of_reply verbal_completion_denial_and_belief verbal_completion_negated_quantifier verbal_completion_joint_change_evidence completion_reference_order completion_reported_claim_scope completion_nested_qualification completion_selection_evidence')
known('completion.conditions','verbal_completion_condition verbal_completion_necessary_sufficient verbal_completion_conditional_converse completion_exception_intersection completion_alternative_routes completion_version_date_scope completion_metric_condition completion_counterfactual_policy')
# Spatial subtopics derive from the previously reviewed asset specification, not guesses about image pixels.
known('discrimination.match','spatial_exact_match spatial_grid_matching')
known('discrimination.attributes','spatial_shape_attributes spatial_direction spatial_parallel_identification spatial_curved_contour')
known('discrimination.relative','spatial_relative_position spatial_relative_size spatial_full_edge_contact spatial_center_location')
known('discrimination.containment','spatial_containment spatial_negative_space_fit spatial_enclosed_hole')
known('discrimination.contour','spatial_closed_boundary spatial_contour_extraction spatial_contour_profile')
known('transformations.translation','spatial_translation')
known('transformations.scale','spatial_uniform_scaling')
known('transformations.composition','spatial_inverse_transformations')
known('patterns.grid_rules','spatial_run_length_grid spatial_simultaneous_neighbour_rule spatial_glyph_constraint_grid')
known('patterns.matrix','spatial_rotated_exclusive_overlay spatial_three_layer_mask')
known('construction.assembly','spatial_part_whole spatial_polyomino_assembly spatial_multi_piece_assembly spatial_edge_matching')
known('construction.cubes','spatial_minimum_structure')
known('construction.painted','spatial_painted_cuboid')
known('construction.surface','spatial_polycube_surface spatial_open_cavity_surface')
known('construction.nets','spatial_net_marker_orientation spatial_cube_net_validity spatial_triangular_prism_net')
known('folding.paper','spatial_diagonal_paper_folding spatial_fold_boundary_cases')
known('folding.layers','spatial_occlusion_order spatial_aperture_intersection spatial_fold_layer_order')
known('views.orthographic','spatial_orthographic_views spatial_cube_view_consistency spatial_three_view_consistency spatial_tomographic_reconstruction')
known('views.sections','spatial_horizontal_sections spatial_vertical_section spatial_double_rotation_slice')
known('views.orientation','spatial_cube_rolling spatial_3d_chirality')
known('paths.routes','spatial_route_planning spatial_path_connector spatial_wrapping_navigation spatial_jump_waypoints')
known('paths.rays','spatial_ray_reflection')
known('paths.tiles','spatial_sliding_tiles spatial_box_push_planning spatial_row_cycle_optimization')
known('paths.constraints','spatial_two_agent_coordination spatial_one_stroke_trail')
known('geometry.counting','spatial_symmetry_count spatial_connected_regions spatial_nested_square_count spatial_embedded_figures spatial_grid_segment_crossing spatial_max_empty_rectangle')
known('geometry.tiling','spatial_domino_tileability spatial_quadtree_partition')
known('geometry.perimeter','spatial_polyomino_perimeter')

# Pattern rules are ordered from narrow task evidence to broad categories.
def hit(pattern,text): return re.search(pattern,text,re.I) is not None

def is_analogy_text(t):
 if hit(r'אנלוג|צמד|יחס דומה|אותו יחס|היחס בין|היחס בינה|היא ל.*כמו|הוא ל.*כמו|כמו ש.*הוא|כמו ש.*היא',t):return True
 if t.count(':')==2 and len(t)<130 and hit(r'->|—|כפי ש',t) and not hit(r'^(נתון|הוראות|היגד|שאלה|מדריכה|יוסי אמר)',t):return True
 return bool(hit(r'^[^:\n]{1,35}\s*[:：]\s*[^:\n]{1,45}$',t) and not hit(r'^(מה|מי|בחר|מצא|השל|המילה|מילה|הביטוי|נתו|שאלה|הוראות|משפט|איז|קרא|היגד|הפך|ההפך)|[,،]',t))

def classify(q):
 d=q['topic_id'].replace('topic_','');t=q['question_text'].strip();e=q.get('explanation','') or '';full=t+'\n'+e;old=q.get('subtopic_id');typ=q.get('question_type');qid=q['id'];pas=q.get('reading_passage') or ''
 if old in KNOWN:
  cat=KNOWN[old]
  if (d,cat.split('.')[0]) in [(a,b) for a in SPEC for b in SPEC[a]]:
   return cat,.99,'existing_subtopic',f"תת־נושא מקורי {old}: {LABELS.get(old,old)}",old
 # Explicit spatial wording establishes task category; this does not certify the image or solution.
 if d=='spatial':
  if hit(r'גלגול|מגלגלים|מגלגל|מתגלגל|כיראל',full):return 'views.orientation',.97,'text_rule','נוסח השאלה או ההסבר מגדיר גלגול/כיוון גוף','cube_orientation'
  if hit(r'קיפול|מקופל|מקפלים|ניקוב|מנקבים|מחוררים|קיפולים|קופל',t) and not hit(r'פריס',t):return 'folding.paper',.98,'text_rule','נוסח מפורש של קיפול או ניקוב נייר','paper_folding'
  if hit(r'פריס',t):return 'construction.nets',.98,'text_rule','השאלה מבקשת התאמת פריסה לגוף','solid_net'
  if hit(r'צבוע|נצבע|צבעו',t) and hit(r'קובי|תיבה|פאות',t):return 'construction.painted',.98,'text_rule','מבנה צבוע שחולק לקוביות','painted_solid'
  if hit(r'חתך|חתכ|חיתוך|מישור חותך',t):return 'views.sections',.96,'text_rule','נדרש חתך של גוף','solid_section'
  if hit(r'מבט|היטל',t):return 'views.orthographic',.96,'text_rule','נדרשת התאמת מבט או היטל','orthographic_views'
  if hit(r'שכבות|שכבה|מבנה.*קובי|קוביות קטנות',t):return 'construction.cubes',.98,'text_rule','ספירת מבנה קוביות/שכבות מפורש','cube_structure'
  if hit(r'הרכ|משולש.*חלק|חלקים|להשלים את הצורה',t):return 'construction.assembly',.94,'text_rule','משימת הרכבה או השלמת צורה מחלקים','shape_assembly'
  transforms=sum(bool(hit(p,t)) for p in [r'סיבוב|סובב|מסובב',r'שיקוף|משתקף|מראה|ראי',r'הזזה|מזיזים'])
  if transforms>1:return 'transformations.composition',.98,'text_rule','מפורש שילוב של לפחות שתי המרות','compound_transform'
  if hit(r'שיקוף|מראה|ראי|משתקף',t):return 'transformations.reflection',.99,'text_rule','נוסח מפורש של שיקוף','reflection'
  if hit(r'סיבוב|סובב|מסובב|מסתובב',t):return 'transformations.rotation',.99,'text_rule','נוסח מפורש של סיבוב','rotation'
  if hit(r'הזזה|מזיזים|להזיז',t):return 'transformations.translation',.97,'text_rule','נוסח מפורש של הזזה','translation'
  if hit(r'מטריצ|תא.*חסר|צורה.*חסר|משלים.*תא|משלימה.*תא',t):return 'patterns.matrix',.92,'text_rule','נוסח מבקש השלמת תא במטריצה/דגם','visual_matrix'
  if hit(r'סדרה|הצורה הבאה|איבר הבא',t):return 'patterns.sequence',.97,'text_rule','נוסח מבקש איבר בסדרה צורנית','visual_sequence'
  if hit(r'תבנית|חוקיות|הדגם',t):return 'patterns.matrix',.80,'text_rule','מוגדרת משימת השלמת דגם; פירוט לפי ההסבר','visual_pattern'
  if hit(r'זהה|שונה|יוצא.*דופן|מתאימה בדיוק',t):return 'discrimination.match',.91,'text_rule','נוסח מפורש של התאמה/הבחנה חזותית','visual_matching'
  if hit(r'כמה.*ריבוע|מספר.*ריבוע|כמה.*משולש|כמה.*מלבנ|ספור',t):return 'geometry.counting',.96,'text_rule','משימת ספירת צורות באיור','count_shapes'
  return 'unclassified.review',.25,'unresolved','אין די מידע טקסטואלי לשיוך חזותי בטוח; נדרשת בדיקת האיור',None
 # Verbal tasks: recognizable completion or analogy before generic reading inference.
 if d=='verbal':
  if old and old.startswith(('reading_','completion_','verbal_completion_')):raise ValueError('Unmapped prior subtopic '+old)
  if is_analogy_text(t):
   return 'analogy.relations',.97,'text_rule','השאלה מבקשת יחס בין צמדי מושגים','analogy_relation'
  if hit(r'ההפך|ההפוך|ניגוד|מנוגד|הניגודית|מנגדת',t):return 'vocabulary.antonyms',.98,'text_rule','בקשה מפורשת לניגוד מילולי','antonyms'
  if hit(r'נרדפ|דומה ביותר במשמעות|משמעות הקרובה|קרובה ביותר למשמעות|הקרובה במשמעות',t):return 'vocabulary.synonyms',.97,'text_rule','בקשה מפורשת למשמעות קרובה','synonyms'
  if hit(r'יוצא.*דופן|חריג|אינה שייכת|אינו שייך|שונה.*משמעות|לא שייכת',t) and not hit(r'משפט|קטע|טענה|כלל.*חריג',t):return 'vocabulary.classification',.96,'text_rule','מיון מילים לפי משמעות','word_classification'
  if hit(r'מה.*פירוש|מה.*משמעות|פירושה|פירושו|הביטוי|פירוש המילה',t) and not pas and not hit(r'המשפט|בטענה|מהמשפט|הטענה|בקטע|הקטע',t):return 'vocabulary.meaning',.96,'text_rule','פירוש מילה או ביטוי ללא קטע נלווה','word_meaning'
  completion=(typ=='fill_in_the_blank' or hit(r'השל[ימו]*ם? את|השל[ימו]*מת? משפט|השל[ימו]*מו את|השל[ימו]*ם? את המשפט|השלימו|השלם|השלימי|_{2,}|להשלמת המשפט',t))
  if completion:
   if hit(r'רק אם|אם ורק|תנאי|בתנאי|אלא אם|כל עוד|בכפוף|למעט|למרות.*רק|חריג|מספיק|הכרחי',t):return 'completion.conditions',.95,'text_rule','השלמת משפט שעיקרו תנאי, סייג או חריג','completion_conditions'
   if hit(r'לא כל|אף.*לא|אין.*אלא|כל.*לא|שליל|שולל|טענ|הכחיש|דווקא|לא.*רק',t):return 'completion.scope',.92,'text_rule','השלמת משפט המחייבת היקף טענה או שלילה','completion_scope'
   if hit(r'אף על פי|למרות|ואילו|מפני|משום|אולם|אבל|ככל|לכן|אף ש|חרף|בניגוד|לעומת',t):return 'completion.connectors',.94,'text_rule','השלמת משפט המבוססת על קשר בין חלקיו','completion_connectors'
   return 'completion.context',.94,'text_rule','חסר מפורש במשפט ובחירת מילה לפי הקשר','completion_context'
  formal=hit(r'^נתו[ןנותים]+[:\s]|^כל .*\n|^אם .*אז |^אם [A-Zא-ת].*[→⇒]|כל .*אף |כל .*חלק |רק .*יכולים|רק .*יכולות',t) or (typ=='logic' and hit(r'נובע בהכרח|נכון בהכרח|מתחייב|ניתן להסיק',t) and hit(r'אם|כל |חלק |אף |רק |אין ',t))
  if formal:
   if hit(r'בדיוק אח[דת]|או.*אך לא|אחד.*בלבד',t):return 'deduction.exclusive',.96,'text_rule','כללים מפורשים עם בלעדיות','exclusive_conditions'
   if hit(r'כל |אף |חלק |יש .*ש',t):return 'deduction.quantifiers',.94,'text_rule','טענות פורמליות על כל/חלק/אף אחד','quantified_deduction'
   if hit(r'שליל|לא נכון ש|ניגוד.*טענ',t):return 'deduction.negation',.95,'text_rule','נדרשת שלילה פורמלית','negated_statement'
   return 'deduction.conditional',.95,'text_rule','כללי אם/רק אם והסקה פורמלית','conditional_deduction'
  reading=(typ=='reading_comprehension' or bool(pas.strip()) or 'passage' in qid or hit(r'הבנת הנקרא|לפי הקטע|מן הקטע|בקטע|הקטע|הטקסט|הפסקה|המחבר|הכותב',t))
  if reading:
   if hit(r'רעיון המרכזי|הטענה המרכזית|כותרת|מסכם|מטרת הקטע|עיקר',t):return 'reading.main_idea',.94,'text_rule','שאלה על רעיון מרכזי/סיכום של טקסט','reading_main_idea'
   if hit(r'מתייחס|מתייחסת|אזכור|הכינוי|מכוונת המילה',t):return 'reading.reference',.94,'text_rule','שאלה על אזכור וקישור בטקסט','reading_reference'
   if hit(r'משמעות|פירוש|טון|נימה',t):return 'reading.meaning',.93,'text_rule','משמעות או נימה בהקשר של קטע','reading_context_meaning'
   if hit(r'מדוע|למה|הסיבה|גורם|גרם|משום',t) and not hit(r'מסקנה|מה ניתן להסיק|מה נכון בהכרח',t):return 'reading.causality',.91,'text_rule','שאלה על סיבה המוסברת בטקסט','reading_causality'
   if hit(r'מטרת|תפקיד|נועד|לשם מה',t):return 'reading.purpose',.94,'text_rule','שאלה על מטרה או תפקיד בטקסט','reading_purpose'
   if hit(r'מחזק|מחליש|טיעון|הנחה|ביקורת|היגד',t):return 'reading.argument',.90,'text_rule','הערכת טענה ביחס לקטע קריאה','reading_argument'
   if hit(r'מסקנה|להסיק|נובע|משתמע|בהכרח|הטענה המדויקת|הקביעה המדויקת',t):return 'reading.inference',.93,'text_rule','מסקנה המבוססת על קטע נלווה או פסקה','reading_inference'
   if hit(r'מתי|לפני|לאחר|אחרי|סדר.*זמן',t):return 'reading.time',.90,'text_rule','איתור יחס זמן בטקסט','reading_time'
   return 'reading.detail',.87,'text_rule','איתור מידע בקטע קריאה מזוהה','reading_detail'
  if hit(r'הנחה|מניח|מניחה',t):return 'argumentation.assumptions',.92,'text_rule','בקשה להנחה סמויה','argument_assumption'
  if hit(r'מחזק|מחליש|יחזק|יחליש',t):return 'argumentation.strengthening',.96,'text_rule','בקשה לחיזוק או החלשה','argument_strengthening'
  if hit(r'כשל|טיעון|סיבתיות|מתאם|הסבר חלופי|מסקנת|מסקנה',t):return 'argumentation.evaluation',.89,'text_rule','בחינת טיעון או הסקה','argument_evaluation'
  if hit(r'מה מתחייב|מה.*להסיק|מה.*נובע|מה נכון בהכרח',t):return 'argumentation.conclusion',.88,'text_rule','הסקה ממשפט או תיאור מילולי','verbal_conclusion'
  if hit(r'משפט.*תקין|ניסוח|עמימות|משתמע|דו.משמע|משמעות.*משפט',t):return 'argumentation.ambiguity',.87,'text_rule','דיוק ופרשנות של ניסוח','sentence_interpretation'
  if hit(r'הוראות|פעלו לפי|בצעו',t):return 'instructions.rules',.96,'text_rule','יישום הוראות כתובות','verbal_instruction'
  return 'unclassified.review',.30,'unresolved','נדרשת בדיקה סמנטית נוספת; לא הוסק סיווג מהסוג הכללי בלבד',None
 # Quantitative and logical quantitative rules are separated by registered domain.
 if d=='quantitative':
  qr=[
   (r'הסתברות|סיכוי|תוחלת','probability.conditional' if hit(r'ידוע|בהינתן|בתנאי|התקבל|לאחר|בלי החזר|ללא החזר|כבר|נבחרו|מבין',t) else 'probability.basic','שאלה הסתברותית'),
   (r'תוחלת|בממוצע.*כמה','probability.expectation','תוחלת מפורשת'),
   (r'גיל|בת כמה|בן כמה','algebra.ages','בעיה המגדירה יחסי גיל'),
   (r'עבודה|פועל|ברז|צינור.*ממלא|למלא.*בריכ|לסיים.*יחד|מסיים.*שעות','rates.net' if hit(r'מרוקן|ניקוז|עוזב|שלבים|אחר.*שעות',t) else 'rates.work','קצבי עבודה או מילוי'),
   (r'מהירות|קמ[״"]ש|קילומטר.*שעה|רכבות|כלי רכב|נוסע','rates.relative' if hit(r'לקראת|זה.*זה|ייפגשו|להיפגש|משיג|השיג|תתפוס',t) else 'rates.motion','נתוני תנועה'),
   (r'משוקלל|הממוצע של הבנים|ממוצע.*פריטים|משקל.*%','statistics.weighted','שקלול קבוצות או משקלים'),
   (r'חציון|שכיח','statistics.median','מדדי מרכז ושכיחויות'),
   (r'ממוצע','statistics.mean','חישוב או שחזור ממוצע'),
   (r'נפח|תיבה|קוביי?ת|גליל|כדור.*רדיוס','geometry.scale' if hit(r'אחוז|מוכפל|מצטמצ|פי כמה|גדל פי',t) else 'geometry.solid','גאומטריה של גוף'),
   (r'ישר.?זווית|ניצב|יתר המשולש|אורך יתר','geometry.pythagorean','משולש ישר־זווית'),
   (r'רדיוס|מעגל|ריבוע|מלבן|היקף|משולש|זווית|טרפז|שטח','geometry.scale' if hit(r'מוכפל|פי כמה|גדל פי',t) else 'geometry.plane','שטחים, היקפים או זוויות'),
   (r'לבחור ועדה|לבחור.*מתוך|ועדות שונות|קבוצות שונות','combinatorics.selections','בחירת קבוצה'),
   (r'אפשרויות.*לסדר|דרכים.*לסדר|סידורים|קודים בני|מספר.*סידור','combinatorics.arrangements','סידור עם חשיבות לסדר'),
   (r'כפולה המשותפת|מחלק.*משותף|המספר הגדול ביותר.*מתחלקים','number_theory.gcd_lcm','מחלק או כפולה משותפים'),
   (r'ראשוני','number_theory.primes','ראשוניות'),
   (r'שארית|מודול','number_theory.remainder','שארית חלוקה'),
   (r'ספרות|דו.ספרתי|תלת.ספרתי','number_theory.digits','יחסים בין ספרות'),
   (r'מתחלק|מחלקים|גורמים','number_theory.divisibility','התחלקות'),
   (r'סדרה|האיבר הבא|סכום.*המספרים הטבעיים','sequences.numeric','חוקיות מספרית'),
   (r'תמיסה|תערובת|מלח|ריכוז','ratios.composition','הרכב ותערובת'),
   (r'ביחס|היחס בין','ratios.direct','יחס בין כמויות'),
   (r'ריבית|דריבית|לאחר מכן.*%|ולאחר.*%|נוספת.*%','percentages.successive','שינוי עוקב באחוזים'),
   (r'אחוז הרווח|רווח.*עלות|עלות.*רווח','percentages.margin','רווח ביחס לבסיס עלות'),
   (r'לפני ההנחה|מחירו לפני|מוסיפים לו.*%|שהוא.*%.*וגם|מחירו המקורי','percentages.inverse','שחזור בסיס באחוזים'),
   (r'%|אחוז','percentages.basic','חישוב אחוזים'),
   (r'פתור:|משווא|[0-9]x.*[=]|[xy]=|x²|h\(t\)','algebra.simultaneous' if hit(r'\by\b',t) and hit(r'ו.?x|ו.?y|,',t) else ('algebra.functions' if hit(r'h\(t\)|x=|y=',t) else 'algebra.linear'),'משוואה או הצבה'),
   (r'מטבעות.*סכום|סכום.*עוקבים|מספר הוכפל|מה המספר המקורי','algebra.linear','מידול כמותי במשוואה'),
   (r'√|[⁰¹²³⁴⁵⁶⁷⁸⁹]|חזק|שורש','arithmetic.powers','חזקות או שורשים'),
   (r'\d+/\d+|עשרוני|שברים|שבר','arithmetic.fractions','שברים או עשרוניים'),
   (r'סנטימטר|מטרים|מטר|גרם|יחידות','arithmetic.units','המרת יחידות'),
  ]
  for pat,cat,ev in qr:
   if hit(pat,t):return cat,.94,'text_rule',ev,cat.replace('.','_')
  if hit(r'כמה|חשב|חישוב|מהו המספר|מה המספר',t):return 'arithmetic.basic',.75,'text_rule','חישוב כמותי בסיסי לפי הנוסח','basic_arithmetic'
  return 'unclassified.review',.30,'unresolved','נדרש סיווג כמותי ידני',None
 if d=='logic':
  lr=[
   (r'דובר.*אמת|דוברת.*אמת|משקר|שקרן','truth.liars','טענות על דוברי אמת ושקר'),
   (r'במעגל|סביב.*שולחן|שולחן עגול|מעגלי','ordering.circular','סידור מעגלי'),
   (r'סידור נתונים|סדר.*יחיד|סדר.*מתאים|סדר.*משמאל|מהו הסדר|ארבעה פריטים|בשורה|יושב.*ימין|יושבת.*ימין|יושב.*שמאל|משמאל.*מימין|מימין.*משמאל|לפני.*אחרי|אחרי.*לפני','ordering.linear','אילוצי סידור ליניארי'),
   (r'מבוגר|צעיר|גבוה|נמוך|מהיר.*יותר|הכי.*שמאל|מי.*אחרון|מי.*ראשון','ordering.ranking','יחסי סדר ודירוג'),
   (r'שיבוץ|שיוך|משובץ|מוקצה|כל אחד.*שונה|התאמה.*שם','ordering.assignment','שיבוץ תחת אילוצים'),
   (r'סדרה|האיבר הבא|המספר הבא|מספר חסר','sequences.symbolic' if hit(r'אותיות|האות|[A-Z],',t) else 'sequences.numeric','איבר חסר בסדרה'),
   (r'בטבלה|בכל שורה.*תוצאה|כלל.*טבל','sequences.tables','חוקיות בטבלה'),
   (r'פעלו לפי|פעל לפי|הוראות|בצע.*הוראה|בחר באות','instructions.rules','כללי החלטה או הוראות מפורשות'),
   (r'קוד|קידוד|מוצפן|צופן','instructions.codes','מיפוי או קידוד'),
   (r'הסתברות|סיכוי','probability.conditional' if hit(r'ידוע|בהינתן|בתנאי|נבחרה|נבחר|לאחר|נמצאה|התגלה',t) else 'probability.basic','שאלה הסתברותית בהקשר לוגי'),
   (r'גשר|פנס|הזמן המינימלי|מספר.*הקטן ביותר.*יאפשר|להבטיח|בוודאות.*לפחות|משקלות|שקילות|שקילה|מאזניים','combinatorics.optimization','תכנון והבטחת תוצאה'),
   (r'כמה דרכים|כמה אפשרויות|מספר האפשרויות|אפשרויות שונות','combinatorics.counting','מניית אפשרויות'),
   (r'יוצא.*דופן|מילה.*שייכת|חריג.*קבוצה','argumentation.classification','זיהוי פריט חריג'),
   (r'שליל|לא נכון ש|שקול.*טענ|שקולה.*טענ','deduction.negation','שלילה או שקילות של טענה'),
   (r'בדיוק אחד|בדיוק אחת|או.*אך לא|אחד.*בלבד','deduction.exclusive','בלעדיות או שילוב תנאים'),
   (r'(?<![א-ת])כל |(?<![א-ת])אף |(?<![א-ת])חלק |אין .*ש|יש .*שאינ','deduction.quantifiers','טענות עם כמתים'),
   (r'אם|רק |→|⇒|מחייב|מתחייב|תנאי|בהכרח|מסקנה','deduction.conditional','כללי תנאי והסקה'),
   (r'כמה.*יותר|כמה.*פחות|כמה.*ביום|סכום|קלפים.*[+=]|מה קלף|כדורים.*סה|כמה.*בסך','arithmetic.equations','כמויות ואילוצים חשבוניים'),
  ]
  for pat,cat,ev in lr:
   if hit(pat,t):return cat,.93,'text_rule',ev,cat.replace('.','_')
  return 'unclassified.review',.25,'unresolved','נדרש סיווג לוגי ידני נוסף',None
 return 'unclassified.review',.2,'unresolved','תחום ללא כלל סיווג מספק',None

BASE_CLASSIFY = classify

def classify(q):
 d=q['topic_id'].replace('topic_','');t=q['question_text'].strip();e=q.get('explanation','') or '';pas=q.get('reading_passage') or '';old=q.get('subtopic_id');opts=[o.get('text','').strip() for o in q.get('options',[])]
 if old in KNOWN:return BASE_CLASSIFY(q)
 # Exact answer-format evidence establishes the task but never the answer.
 evidence_judgement = bool(pas.strip()) and sum(x in ['נכון','לא נכון','לא ניתן לדעת','אי אפשר לדעת','לא ניתן לקבוע'] for x in opts)>=3
 if evidence_judgement:
  if d=='verbal':return 'reading.evidence',.99,'reviewed_rule','קטע נלווה והכרעה בין נכון, לא נכון ולא ניתן לדעת; סיווג המיומנות בלבד','three_way_text_evidence'
  if d=='logic':
   if hit(r'גרם|הוביל|הובילה|הגורם|בזכות|תגרום|גורמים|סיבה',t):return 'text_evidence.causality',.97,'reviewed_rule','הערכת טענה סיבתית מול קטע נתון; אין שימוש בידע חיצוני','causal_claim_evidence'
   if hit(r'ללא|תנאי|מספיק|רשאי|רשאית|חייב|מתקבל|יתקבל|התקבל|הכרחי',t+pas):return 'text_evidence.conditions',.96,'reviewed_rule','הערכת תחולת תנאים או סייגים מתוך קטע נלווה','condition_scope_evidence'
   return 'text_evidence.judgement',.99,'reviewed_rule','קטע נלווה והכרעה בין נכון, לא נכון ולא ניתן לדעת','three_way_text_evidence'
 if d=='verbal':
  if hit(r'מילון|אלפביתי',t) and hit(r'בחר|סדר',t):return 'instructions.rules',.99,'reviewed_rule','בחירת מילה לפי סדר אלפביתי מפורש','alphabetical_order'
  if hit(r'זה לא נכון',t) and hit(r'רק מי|כל מי',t):return 'deduction.negation',.99,'reviewed_rule','נדרשת משמעות השלילה של כלל מילולי','negating_conditional_claim'
  if hit(r'על קצה המזלג',t) and hit(r'התכוונה|מתכוונ',t):return 'vocabulary.context',.99,'reviewed_rule','פירוש ביטוי בהקשר של דיבור מצוטט','idiom_in_context'
  if hit(r'האות|אותיות|בחר באות|סדר התווים|המילה הארוכה|המילה הקצרה',t) and hit(r'בחר|מחק|נחליף|מצא|נהפוך|מופיעה',t):return 'instructions.rules',.99,'reviewed_rule','פעולות מפורשות על אותיות או בחירה לפי תנאי','letter_instruction_sequence'
  if is_analogy_text(t):
   return 'analogy.relations',.99,'reviewed_rule','נוסח ישיר של הקבלה או יחס בין צמדי מושגים','analogy_relation'
  if hit(r'המילה הקרובה ביותר|המילה הנרדפת|מילה נרדפת',t):return 'vocabulary.synonyms',.99,'reviewed_rule','בקשה מפורשת למילה נרדפת או קרובה במשמעות','synonym_selection'
  if hit(r'מילה.*ההפוכה|ההפך|הניגוד',t):return 'vocabulary.antonyms',.99,'reviewed_rule','בקשה מפורשת למילה מנוגדת','antonyms'
  if hit(r'אינה קשורה לשאר|אינו קשור לשאר|אינה שייכת|יוצאת דופן',t):return 'vocabulary.classification',.99,'reviewed_rule','מיון מילים לפי שייכות משמעותית','word_classification'
  if hit(r'איזו מילה מציינת|מהו [\'״].*|מה פירוש',t) and len(t)<110:return 'vocabulary.meaning',.97,'reviewed_rule','בחירת מילה לפי הגדרה או פירוש ביטוי','word_definition'
  if hit(r'להחליף.*המילה|משמרת.*משמעות|החלפה.*משמעות|משמעות.*למילה|החליף.*הצירוף|פירוש.*בהקשר|מהי.*בהקשר|איזו פרשנות|משמעות מתאימה ביותר|המונחים',t):return 'vocabulary.context',.97,'reviewed_rule','פירוש מילה או ביטוי בתוך משפט מפורש','contextual_word_meaning'
  if t.rstrip().endswith(('—','–','ש-','ב-','מ-','ל-')) or hit(r'איזו השלמה',t):
   return 'completion.connectors',.97,'reviewed_rule','משפט פתוח במפורש; נדרשת השלמה ששומרת על הקשר הלוגי','open_sentence_completion'
  if t.startswith(('פסקה:','קטע:')):
   stem=t.rsplit('שאלה:',1)[-1] if 'שאלה:' in t else t.split('\n')[-1]
   cat='main_idea' if hit(r'כותרת|רעיון מרכזי|עיקר',stem) else 'purpose' if hit(r'מטרת|תפקיד',stem) else 'causality' if hit(r'מדוע|למה|סיבה',stem) else 'time' if hit(r'מתי|לפני|אחרי',stem) else 'inference' if hit(r'להסיק|להבין|נובע|משתמע',stem) else 'detail'
   return 'reading.'+cat,.97,'reviewed_rule','קטע מוטמע במפורש בתוך גוף השאלה ובקשה המתייחסת אליו','embedded_passage_'+cat
  if hit(r'מה.*נכון|מה.*מתחייב|מה.*נובע|מה.*להסיק|מה.*ייתכן|אפשר לקבוע|מי בהכרח|אפשריות בדיוק|נכון לומר|מה.*קובע|מתי.*נדרש',t) and hit(r'אם |רק מי|כל |אף |בדיוק שניים|לפחות שניים',t):
   cat='exclusive' if hit(r'בדיוק שניים|לפחות שניים|או.*לא',t) else 'quantifiers' if hit(r'כל |אף |חלק ',t) else 'conditional'
   return 'deduction.'+cat,.97,'reviewed_rule','הסקה מתוך כללי תנאי או כמתים מפורשים','formal_'+cat
  if hit(r'הנחת|הנחה|מה נדרש.*המיצוע',t):return 'argumentation.assumptions',.98,'reviewed_rule','זיהוי הנחה הנחוצה לטיעון','argument_assumption'
  if hit(r'מערער|סותר|מקשה ביותר|תמיכה החזקה|ממצא תומך|תיאור מחקר',t):return 'argumentation.strengthening',.97,'reviewed_rule','בדיקת ראיה שמחזקת או מחלישה את הטיעון','argument_evidence_test'
  if hit(r'היגיון.*ידוע|^כל ה.*הם|האם נובע מכך|במדינה מסוימת, כל',t):return 'deduction.quantifiers',.98,'reviewed_rule','הסקה פורמלית על קבוצות והכללות','categorical_deduction'
  if hit(r'מה הערך החסר',t) and hit(r'אחד|שניים|ארבעה|שמונה',t):return 'sequences.numeric',.99,'reviewed_rule','סדרה מספרית המנוסחת במילים','doubling_sequence'
  if t.startswith(('״','המשפט ')) and (hit(r'מה |איזו |משמעות|מעיד',t)):
   return 'argumentation.ambiguity',.93,'reviewed_rule','הבנה מדויקת של משפט מצוטט והבחנות בין פירושים','sentence_scope_interpretation'
 if d=='logic':
  if hit(r'תרשים זרימה|אלגוריתם|כן ->|לא ->|פעלו לפי|הוראות הבאות',t):return 'instructions.rules',.99,'reviewed_rule','תרשים או סדרת הוראות עם הסתעפות מותנית','decision_tree'
  if hit(r'קלפים',t) and hit(r'להפוך|הופכים|לבדוק|לאמת',t):return 'deduction.testing',.99,'reviewed_rule','בחירת בדיקות שיכולות להפריך כלל מותנה','conditional_rule_test'
  if hit(r'כובע',t) and hit(r'אינו יודע|לא יודע|מסיקים|רואה',t):return 'deduction.knowledge',.99,'reviewed_rule','הסקה על סמך מה שמשתתפים יודעים ורואים','knowledge_elimination'
  if hit(r'משקר|שקרנ|דוברי אמת|דובר אמת',t):return 'truth.liars',.98,'reviewed_rule','משימה על מהימנות דוברים ועקביות טענותיהם','truth_liar_constraints'
  if t.rstrip().endswith(('—','–','ש-')):return 'completion.connectors',.98,'reviewed_rule','טיעון פתוח שיש להשלים לפי הקשר הלוגי','open_argument_completion'
  if hit(r'אילו הייתי|מי שאינו|אדם שאינו|כלל: מי|מה נובע|מה ניתן להסיק',t) and not pas:return 'deduction.conditional',.96,'reviewed_rule','כלל מותנה והסקה מהנתונים','conditional_deduction'
  if hit(r'יותר מ|פחות מ|גדול מ|קטן מ|גדולה מ|עבה מ|דק מ|ארוך מ|קצר|כבד מ|קל מ|חמה יותר|קרה יותר|חם יותר|קר יותר|הכי כבד|הכי דק|בסדר יורד',t):return 'ordering.ranking',.98,'reviewed_rule','יחס סדר מפורש בין גדלים או תכונות','comparison_ranking'
  if hit(r'מתחת|מעל|בטור|סמוך|בחדרים עוקבים|לפני|אחרי|סדר אפשרי',t):return 'ordering.linear',.96,'reviewed_rule','יחסי מקום או זמן ליניאריים','linear_constraints'
  if hit(r'אחד גר|גרים בבתים|ארבע משימות|תוויות שגויות|קופסאות.*תוויות',t):return 'ordering.assignment',.97,'reviewed_rule','שיוך פריטים תחת אילוצים','one_to_one_assignment'
  if hit(r'אלגוריתם|כן ->|לא ->',t):return 'instructions.rules',.99,'reviewed_rule','עץ החלטה מפורש','decision_tree'
  if hit(r'כמה.*שונ|מספרים.*שונים.*ליצור',t):return 'combinatorics.counting',.97,'reviewed_rule','מניית אפשרויות בחירה או יצירה','product_counting'
  if hit(r'המשפט שאני אומר.*שקר',t):return 'truth.liars',.99,'reviewed_rule','משפט אמת ושקר בעל התייחסות עצמית','self_reference'
  if hit(r'אחים|אחיה|אחות|מה הקשר בין.*ל',t):return 'relations.kinship',.98,'reviewed_rule','שרשרת יחסי משפחה','kinship_chain'
  if hit(r'כיוונים|כיווני|פונה.*מעלות',t):return 'relations.directions',.98,'reviewed_rule','הרכבת פניות וכיוונים','direction_composition'
  if hit(r'חריג',t):return 'argumentation.classification',.98,'reviewed_rule','יוצא דופן מתוך רשימה לפי כלל','odd_one_out'
  if hit(r'A=1.*B=2|האות החסרה',t):return 'instructions.codes',.99,'reviewed_rule','מיפוי אותיות למספרים','letter_number_code'
  if hit(r'בדיוק שניים נכונים',t):return 'deduction.exclusive',.99,'reviewed_rule','מספר קבוע של טענות נכונות','fixed_truth_count'
  if hit(r'באילו ימים|איזה.*התרחש',t):return 'instructions.retrieval',.98,'reviewed_rule','שליפת פרט מפורש מתיאור קצר','explicit_fact_retrieval'
 if d=='spatial':
  if hit(r'אנלוגיה|אנלוגי',t):return 'patterns.analogy',.99,'reviewed_rule','נוסח מפורש של אנלוגיה חזותית; סיווג המשימה בלבד','visual_analogy'
  if hit(r'רצף',t):return 'patterns.sequence',.99,'reviewed_rule','נוסח מפורש של רצף חזותי','visual_sequence'
  if hit(r'ארבע צלעות|כמה.*פאות|קודקודים|מקצועות|כמה.*צלעות|מה שמה|צלעות שוות',t):return 'discrimination.attributes',.98,'reviewed_rule','הגדרה או מנייה של תכונות צורה','shape_attribute_definition'
  if hit(r'שטח|היקף',t):return 'geometry.measure',.98,'reviewed_rule','מדידה גאומטרית מפורשת','geometric_measure'
  if hit(r'מסלול|מסלולים',t):return 'paths.routes',.98,'reviewed_rule','מסלול מרחבי מפורש','grid_route'
  if hit(r'סימן השאלה|הצורה המשלימה|תא',t) and hit(r'בכל עמודה|כל שורה|המחזור|בכל שורה|משתנה|מתחלף|שלבים',e):return 'patterns.matrix',.95,'reviewed_rule','הנוסח וההסבר מגדירים חוקיות בתאים; אין בכך אישור לאיכות האיור','visual_matrix_rule'
 return BASE_CLASSIFY(q)

OVERRIDES={}
def normalized_template(q):
 t=q['question_text'].lower()
 t=re.sub(r'^(?:הסקה לוגית|סידור נתונים|סדרה לוגית|השלמת משפט|הבנת הנקרא|אנלוגיה)\s*\d+\s*:\s*','',t)
 t=re.sub(r'\d+(?:[.,]\d+)?','{n}',t)
 t=re.sub(r'[״"׳\'`“”]','',t)
 t=re.sub(r'\s+',' ',t).strip()
 return t

def run(source=None):
 source=Path(source) if source else (WORK/'live_questions.json' if (WORK/'live_questions.json').exists() else WORK/'initial_questions.json')
 qs=json.loads(source.read_text())
 if isinstance(qs,dict):qs=qs.get('rows',qs.get('questions',[]))
 result=[];review=[]
 for q in qs:
  d=q['topic_id'].replace('topic_','')
  cat,conf,method,evidence,family=OVERRIDES.get(q['id'],classify(q))
  skill,sub=cat.split('.')
  if skill not in SPEC[d] or sub not in SPEC[d][skill][1]:raise ValueError((q['id'],d,cat))
  prefix=f'{d}_{skill}_{sub}'
  # Families represent solution structures, not different numbers or wording.
  if q.get('subtopic_id') in KNOWN: familykey=q['subtopic_id']
  else: familykey=family or 'unresolved'
  if cat=='deduction.conditional':
   if hit(r'שלילת התוצאה|מודוס טולנס|קונטרה|היפוך ושלילה',q.get('explanation','')):familykey='contrapositive'
   elif q['question_text'].count('אם')>=2:familykey='condition_chain'
   elif hit(r'רק |הכרחי|מספיק',q['question_text']):familykey='necessary_sufficient'
   else:familykey='conditional_inference'
  elif cat=='deduction.quantifiers':familykey='categorical_syllogism'
  elif cat=='analogy.relations':
   exp=q.get('explanation','')
   familykey='part_whole_relation' if hit(r'חלק.*של|חלק.*מ|מרכיב',exp) else 'opposite_relation' if hit(r'הפך|ניגוד|הפוך',exp) else 'tool_function_relation' if hit(r'כלי|משמש|תפקידו',exp) else 'creator_product_relation' if hit(r'יוצר|מייצר|יצירה|מחבר|מלחין',exp) else 'cause_result_relation' if hit(r'גורם|נגרם|תוצאה',exp) else 'absence_relation' if hit(r'חסר|נעדר',exp) else 'semantic_pair_relation'
  elif cat.startswith('completion.') and not q.get('subtopic_id'):
   txt=q['question_text']
   familykey='contrast_completion' if hit(r'למרות|אף על פי|אף ש|אולם|עם זאת|חרף|בניגוד',txt) else 'causal_completion' if hit(r'מפני|משום|שכן|לפיכך|מכאן|לכן|כפועל יוצא',txt) else 'additive_completion' if hit(r'זאת ועוד|יתרה מכך|יתר על כן|לא זו בלבד',txt) else 'purpose_completion' if hit(r'כדי|לשם|במטרה',txt) else familykey
  elif cat=='patterns.matrix':
   exp=q.get('explanation','')
   familykey='matrix_xor' if hit(r'XOR|ללא חפיפ|מופיע.*בדיוק באחד|בשניהם.*נעלם',exp) else 'matrix_union' if hit(r'איחוד|מצרפ|חיבור.*צורות|שילוב.*שני',exp) else 'matrix_cycle' if hit(r'מחזור|מתחלפים|מתחלף',exp) else 'matrix_attribute_rule'
  elif cat=='patterns.analogy':
   exp=q.get('explanation','')
   familykey='visual_size_relation' if hit(r'גודל בלבד|הגדל|סקייל',exp) else 'visual_fill_relation' if hit(r'מילוי|מלא|ריק',exp) else 'visual_analogy_transform'
  familyid=f'{prefix}:{familykey}'
  tx={'version':1,'domainId':q['topic_id'],'skillId':f'{d}_{skill}','subskillId':prefix,'responseFormat':'true_false' if q.get('question_type')=='true_false' and len(q.get('options',[]))==2 else 'single_choice','familyId':familyid,'editorialDifficulty':q['difficulty'],'calibratedDifficulty':None,'classificationStatus':'needs_review' if cat=='unclassified.review' or conf<.8 else ('reviewed' if method=='manual_review' else 'rule_based'),'confidence':conf,'method':method,'evidence':evidence,'classifiedAt':STAMP,'classifiedBy':'assistant:taxonomy-v1','contentRevision':q.get('content_revision',1)}
  external={}
  for external_name in OVERRIDE_FILES:
   external_path=Path(external_name)
   if external_path.exists():external.update({row['id']:row['taxonomy'] for row in json.loads(external_path.read_text())})
  if q['id'] in external: tx=external[q['id']] | {'contentRevision':q.get('content_revision',1)}
  result.append({'id':q['id'],'taxonomy':tx,'previousSubtopicId':q.get('subtopic_id'),'validationStatus':q['validation_status'],'questionType':q['question_type']})
  if tx['classificationStatus']=='needs_review': review.append({'id':q['id'],'topic':q['topic_id'],'status':q['validation_status'],'q':q['question_text'],'explanation':q.get('explanation'),'options':[o['text'] for o in q.get('options',[])],'proposed':tx})
 (WORK/'taxonomy_catalog.json').write_text(json.dumps(CAT,ensure_ascii=False,indent=2))
 (WORK/'taxonomy_mappings.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
 (WORK/'taxonomy_needs_review.json').write_text(json.dumps(review,ensure_ascii=False,indent=2))
 counts=collections.Counter((x['taxonomy']['skillId'],x['validationStatus']) for x in result)
 print('rows',len(result),'status',dict(collections.Counter(x['taxonomy']['classificationStatus'] for x in result)),'unresolved_by_domain',dict(collections.Counter(r['topic'] for r in review)))
 for (skill,status),n in sorted(counts.items()):
  if status=='validated':print(skill,n)
if __name__=='__main__':
 import argparse
 parser=argparse.ArgumentParser(description='Prepare semantic taxonomy mappings without database writes. Keep outputs outside the public repository.')
 parser.add_argument('--input',required=True,type=Path,help='Private JSON export of question rows')
 parser.add_argument('--output-dir',required=True,type=Path,help='Private output directory')
 parser.add_argument('--overrides',action='append',default=[],help='Reviewed per-question JSON overrides; repeat for independent review files')
 args=parser.parse_args()
 WORK=args.output_dir.resolve(); WORK.mkdir(parents=True,exist_ok=True)
 if WORK==REPO or REPO in WORK.parents:parser.error('Use an output directory outside the public repository to protect question content.')
 OVERRIDE_FILES=args.overrides
 run(args.input)
