import type { IQItem } from './iqTests';

// Screen coordinates: zero-based row-major cells; learners see 1-based coordinates.
type Move = (r: number, c: number) => [number, number];
const cw: Move = (r, c) => [c, 2 - r];
const ccw: Move = (r, c) => [2 - c, r];
const half: Move = (r, c) => [2 - r, 2 - c];
const vertical: Move = (r, c) => [r, 2 - c];
const horizontal: Move = (r, c) => [2 - r, c];
const diagonal: Move = (r, c) => [c, r];
const right: Move = (r, c) => [r, (c + 1) % 3];
const rowShift: Move = (r, c) => [r, (c + r) % 3];
const apply = (cells: number[], ...moves: Move[]): number[] => moves.reduce(
  (current, move) => current.map(n => { const [r, c] = move(Math.floor(n / 3), n % 3); return 3 * r + c; }).sort((a, b) => a - b),
  [...cells].sort((a, b) => a - b),
);
const cellName = (n: number) => `(${Math.floor(n / 3) + 1},${n % 3 + 1})`;
function paths(cells: number[], ...moves: Move[]): string {
  return 'בקואורדינטות (שורה, עמודה), בספירה מלמעלה ומשמאל: ' + cells.map(n => {
    const path = [n];
    for (const move of moves) { const [r, c] = move(Math.floor(n / 3), n % 3); n = 3 * r + c; path.push(n); }
    return `מ־${cellName(path[0])} אל ` + path.slice(1).map(cellName).join(' ואז אל ');
  }).join('; ') + '. ';
}

type Diagram = { label: string; cells: number[] };
type Difficulty = 'foundation' | 'intermediate' | 'advanced';
type Content = {
  kind: string; skill: string; difficulty: Difficulty; prompt: string;
  board?: number[]; diagrams?: Diagram[]; explanation: string;
};
const positions = [1, 3, 0, 2, 2, 0, 3, 1, 0, 2, 1, 3, 3, 1, 2, 0, 2, 0, 3, 1, 1, 3, 0, 2];
let itemIndex = 0;
function choices<T>(correct: T, foils: T[], answer: number): T[] {
  const result = [...foils]; result.splice(answer, 0, correct); return result;
}
function picture(content: Content, correct: number[], foils: number[][]): IQItem {
  const answer = positions[itemIndex++];
  return { ...content, options: ['לוח א׳', 'לוח ב׳', 'לוח ג׳', 'לוח ד׳'], answer,
    optionBoards: choices(correct, foils, answer) };
}
function words(content: Content, correct: string, foils: string[]): IQItem {
  const answer = positions[itemIndex++];
  return { ...content, options: choices(correct, foils, answer), answer };
}
const a = [0, 1, 5];
const axis = 'הקו האנכי העובר במרכז הלוח (ימין ושמאל מתחלפים)';
const diag = 'האלכסון מהפינה השמאלית העליונה לימנית התחתונה';

export const spatialAdvancedItems: IQItem[] = [
  picture({ kind: 'direct-rotation', skill: 'סיבובים ושיקופים', difficulty: 'foundation',
    prompt: 'סובבו את הלוח רבע סיבוב בכיוון השעון. איזה לוח יתקבל?', board: [0, 1, 3],
    explanation: paths([0, 1, 3], cw) + 'השורה העליונה עוברת לצד ימין. סיבוב נגד השעון או חצי סיבוב מעבירים את הפינות למקומות אחרים.' },
  apply([0, 1, 3], cw), [apply([0, 1, 3], half), apply([0, 1, 3], ccw), [0, 1, 3]]),

  picture({ kind: 'direct-reflection', skill: 'סיבובים ושיקופים', difficulty: 'foundation',
    prompt: `שקפו את הלוח ביחס ל${axis}. איזה לוח יתקבל?`, board: [0, 4, 7],
    explanation: paths([0, 4, 7], vertical) + 'המרכז והמשבצת האמצעית בתחתית נמצאים על ציר השיקוף ולכן אינם זזים. שיקוף אופקי היה מחליף למעלה ולמטה.' },
  apply([0, 4, 7], vertical), [apply([0, 4, 7], horizontal), apply([0, 4, 7], cw), [0, 4, 7]]),

  words({ kind: 'infer-transformation', skill: 'זיהוי כללים מרחביים', difficulty: 'foundation',
    prompt: 'הלוח הראשי הוא המצב לפני הפעולה. איזו מהפעולות המוצעות יוצרת את הלוח המסומן ״אחרי״?', board: a,
    diagrams: [{ label: 'אחרי', cells: apply(a, horizontal) }],
    explanation: paths(a, horizontal) + 'מספר העמודה נשמר והשורות העליונה והתחתונה מתחלפות; משבצת בשורה האמצעית נשארת בשורה זו. רבע סיבוב אינו שומר על העמודות.' },
  'שיקוף ביחס לקו האופקי במרכז הלוח', ['רבע סיבוב בכיוון השעון', 'שיקוף ביחס לקו האנכי במרכז הלוח', 'חצי סיבוב']),

  picture({ kind: 'inverse', skill: 'הרכבה ופתרון לאחור', difficulty: 'foundation',
    prompt: 'זהו הלוח אחרי רבע סיבוב בכיוון השעון. מה היה הלוח לפני הסיבוב?', board: [1, 2, 8],
    explanation: paths([1, 2, 8], ccw) + 'כדי לשחזר את המצב הקודם מבצעים את הפעולה ההפוכה: רבע סיבוב נגד השעון. סיבוב נוסף בכיוון השעון ממשיך קדימה במקום לבטל.' },
  apply([1, 2, 8], ccw), [apply([1, 2, 8], cw), [1, 2, 8], apply([1, 2, 8], vertical)]),

  picture({ kind: 'symmetry-selection', skill: 'זיהוי כללים מרחביים', difficulty: 'foundation',
    prompt: 'איזה מהלוחות נשאר בדיוק כפי שהוא לאחר שיקוף ביחס לקו האנכי במרכזו?',
    explanation: 'בלוח המתאים שתי הפינות העליונות מחליפות ביניהן מקום, וכך גם שני קצות השורה האמצעית. המשבצת האמצעית בתחתית נשארת במקומה. למשל (1,1) מתחלפת עם (1,3), ושתיהן מסומנות. בשאר הלוחות יש משבצת מסומנת שבן הזוג שלה בצד האחר אינו מסומן.' },
  [0, 2, 3, 5, 7], [[0, 3, 4, 6], [0, 1, 3, 8], [0, 2, 6]]),

  picture({ kind: 'diagonal-reflection', skill: 'סיבובים ושיקופים', difficulty: 'foundation',
    prompt: `שקפו את הלוח ביחס ל${diag}. איזה לוח יתקבל?`, board: [1, 2, 4, 7],
    explanation: paths([1, 2, 4, 7], diagonal) + 'בשיקוף הזה מחליפים בין מספר השורה למספר העמודה. המרכז נשאר במקומו; סיבוב אינו אותו דבר, משום שהפינה הימנית העליונה עוברת כאן לשמאלית התחתונה.' },
  apply([1, 2, 4, 7], diagonal), [apply([1, 2, 4, 7], cw), apply([1, 2, 4, 7], vertical), apply([1, 2, 4, 7], horizontal)]),

  picture({ kind: 'fixed-point', skill: 'זיהוי כללים מרחביים', difficulty: 'foundation',
    prompt: 'בכל אפשרות מסומנת משבצת אחת. איזו משבצת נשארת במקומה אחרי רבע סיבוב של הלוח בכיוון השעון?',
    explanation: 'רק המרכז, (2,2), נשאר (2,2). האמצע העליון (1,2) עובר לאמצע הימני (2,3), והפינה השמאלית העליונה (1,1) עוברת לפינה הימנית העליונה (1,3). אין משבצת קצה קבועה ברבע סיבוב.' },
  [4], [[1], [0], [5]]),

  words({ kind: 'infer-wrap-shift', skill: 'זיהוי כללים מרחביים', difficulty: 'foundation',
    prompt: 'איזה כלל יחיד, מבין האפשרויות, מעביר את הלוח הראשי ללוח ״אחרי״? בהזזה מחזורית, משבצת שיוצאת מקצה חוזרת בקצה הנגדי של אותה שורה או עמודה.',
    board: [0, 3, 7], diagrams: [{ label: 'אחרי', cells: apply([0, 3, 7], right) }],
    explanation: paths([0, 3, 7], right) + 'כל הסימונים זזים עמודה אחת ימינה, בלי להחליף שורה. סיבוב משנה גם שורות, והזזה מטה אינה משנה עמודות.' },
  'הזזה מחזורית של כל סימון משבצת אחת ימינה', ['רבע סיבוב בכיוון השעון', 'הזזה מחזורית של כל סימון משבצת אחת מטה', 'שיקוף ביחס לקו האנכי במרכז הלוח']),

  picture({ kind: 'composition', skill: 'הרכבה ופתרון לאחור', difficulty: 'intermediate',
    prompt: `תחילה סובבו רבע סיבוב בכיוון השעון, ואז שקפו ביחס ל${axis}. איזה לוח יתקבל?`, board: [0, 1, 5, 7],
    explanation: paths([0, 1, 5, 7], cw, vertical) + 'השיקוף פועל על הלוח שכבר סובב. החלפת סדר הפעולות או עצירה אחרי הסיבוב נותנות לוחות שונים.' },
  apply([0, 1, 5, 7], cw, vertical), [apply([0, 1, 5, 7], cw), apply([0, 1, 5, 7], vertical), apply([0, 1, 5, 7], vertical, cw)]),

  picture({ kind: 'missing-intermediate', skill: 'הרכבה ופתרון לאחור', difficulty: 'intermediate',
    prompt: 'מהלוח הראשי מבצעים רבע סיבוב בכיוון השעון, ואחריו שיקוף ביחס לקו האופקי במרכז. הלוח ״סוף״ מציג את התוצאה. מה היה הלוח בין שתי הפעולות?', board: [2, 3, 4, 6],
    diagrams: [{ label: 'סוף', cells: apply([2, 3, 4, 6], cw, horizontal) }],
    explanation: paths([2, 3, 4, 6], cw) + 'זהו מצב הביניים: עדיין לא משקפים אותו. אפשר לאמת אותו גם באמצעות שיקוף אופקי של לוח הסוף, משום ששיקוף פעמיים מבטל את עצמו.' },
  apply([2, 3, 4, 6], cw), [[2, 3, 4, 6], apply([2, 3, 4, 6], cw, horizontal), [0, 3, 4, 5]]),

  words({ kind: 'universal-equivalence', skill: 'הרכבה ופתרון לאחור', difficulty: 'intermediate',
    prompt: 'איזו פעולה יחידה שקולה לשני רבעי סיבוב רצופים בכיוון השעון, בכל לוח אפשרי?', board: a,
    explanation: paths(a, cw, cw) + 'סך הכול מסובבים 180 מעלות. למשל (1,1) מגיעה דרך (1,3) אל (3,3). אין חזרה למצב המקורי בכל לוח; לשם כך דרושים ארבעה רבעי סיבוב.' },
  'חצי סיבוב', ['השארת הלוח ללא שינוי', 'שיקוף ביחס לקו האנכי במרכז הלוח', 'רבע סיבוב נגד כיוון השעון']),

  picture({ kind: 'transformation-analogy', skill: 'זיהוי כללים מרחביים', difficulty: 'intermediate',
    prompt: 'בדוגמה בוצעה פעולה אחת: סיבוב ברבעי סיבוב או שיקוף ביחס לציר של הריבוע. גלו את הפעולה לפי ״דוגמה לפני״ ו״דוגמה אחרי״, והפעילו אותה על הלוח הראשי.', board: [1, 2, 6],
    diagrams: [{ label: 'דוגמה לפני', cells: a }, { label: 'דוגמה אחרי', cells: apply(a, diagonal) }],
    explanation: 'בדוגמה (1,2) עוברת ל־(2,1), ו־(2,3) ל־(3,2): זהו שיקוף באלכסון מהשמאלית העליונה לימנית התחתונה. ' + paths([1, 2, 6], diagonal) + 'השיקוף אינו סיבוב: הפינות שעל האלכסון נשארות קבועות.' },
  apply([1, 2, 6], diagonal), [apply([1, 2, 6], cw), apply([1, 2, 6], vertical), apply([1, 2, 6], horizontal)]),

  picture({ kind: 'orbit-invariant', skill: 'זיהוי כללים מרחביים', difficulty: 'intermediate',
    prompt: 'איזה לוח אי אפשר לקבל מהלוח הראשי באמצעות שום שילוב של סיבובים ברבעי סיבוב ושיקופים ביחס לצירי הריבוע?', board: [0, 1, 4, 8],
    explanation: 'בלוח המקורי שתי פינות, אמצע קצה אחד והמרכז. סיבובים ושיקופים אינם הופכים אמצע קצה לפינה. בלוח החריג יש שלוש פינות והמרכז: (1,1), (1,3), (3,3), (2,2). מספר הסימונים הכולל אמנם נשמר, אך סוגי המיקומים אינם נשמרים.' },
  [0, 2, 4, 8], [apply([0, 1, 4, 8], cw), apply([0, 1, 4, 8], vertical), apply([0, 1, 4, 8], horizontal)]),

  picture({ kind: 'inverse-composition', skill: 'הרכבה ופתרון לאחור', difficulty: 'intermediate',
    prompt: 'הלוח המוצג התקבל לאחר שיקוף ביחס לקו האנכי במרכז, ואחריו רבע סיבוב בכיוון השעון. איזה לוח היה בתחילת התהליך?', board: [0, 3, 4, 8],
    explanation: paths([0, 3, 4, 8], ccw, vertical) + 'בפתרון לאחור הופכים גם את כיוון הסיבוב וגם את סדר הפעולות: קודם מבטלים את הסיבוב האחרון, ורק אחר כך את השיקוף הראשון.' },
  apply([0, 3, 4, 8], ccw, vertical), [[0, 1, 4, 8], [0, 1, 4, 6], [2, 3, 4, 6]]),

  picture({ kind: 'alternating-axis-pattern', skill: 'זיהוי כללים מרחביים', difficulty: 'intermediate',
    prompt: 'הפעולות מתחלפות: שיקוף אנכי במרכז, שיקוף אופקי במרכז, שיקוף אנכי, וכן הלאה. מוצגים הלוח הראשוני ושני המצבים שאחריו. מה יהיה הלוח אחרי הפעולה השלישית?', board: a,
    diagrams: [{ label: 'אחרי פעולה 1', cells: apply(a, vertical) }, { label: 'אחרי פעולה 2', cells: apply(a, vertical, horizontal) }],
    explanation: paths(a, vertical, horizontal, vertical) + 'שני השיקופים האנכיים מבטלים זה את זה, ולכן התוצאה הכוללת זהה לשיקוף אופקי של הלוח המקורי. אין לחזור על הפעולה השנייה: בתור הבא נדרש ציר אנכי.' },
  apply(a, vertical, horizontal, vertical), [apply(a, vertical), a, [2, 3, 5]]),

  words({ kind: 'identify-symmetry-axis', skill: 'סיבובים ושיקופים', difficulty: 'intermediate',
    prompt: 'איזו מהפעולות המוצעות משאירה את הלוח המסוים הזה ללא שינוי?', board: [0, 2, 4, 7],
    explanation: 'שיקוף אנכי מחליף בין (1,1) ל־(1,3), ושתיהן מסומנות; (2,2) ו־(3,2) נמצאות על הציר ונשארות. שיקוף אופקי היה מעביר את (3,2) ל־(1,2), שאינה מסומנת, ולכן אינו מתאים.' },
  'שיקוף ביחס לקו האנכי במרכז הלוח', ['שיקוף ביחס לקו האופקי במרכז הלוח', `שיקוף ביחס ל${diag}`, 'חצי סיבוב']),

  words({ kind: 'compare-order', skill: 'הרכבה ופתרון לאחור', difficulty: 'advanced',
    prompt: 'שני מסלולים מתחילים בלוח המוצג. במסלול א׳: רבע סיבוב בכיוון השעון ואז שיקוף אנכי במרכז. במסלול ב׳: שיקוף אנכי במרכז ואז רבע סיבוב בכיוון השעון. מה הקשר בין התוצאות?', board: a,
    explanation: 'תוצאת א׳ מסמנת (1,1), (2,1), (3,2). תוצאת ב׳ מסמנת (1,2), (2,3), (3,3). חצי סיבוב של תוצאת א׳ מעביר את שלושת התאים בדיוק לתוצאת ב׳. שיקוף אנכי בלבד אינו עושה זאת; סדר הפעולות כאן משנה את התוצאה.' },
  'תוצאת ב׳ היא חצי סיבוב של תוצאת א׳', ['התוצאות זהות', 'תוצאת ב׳ היא שיקוף אנכי של תוצאת א׳', 'בתוצאת ב׳ יש יותר משבצות מסומנות']),

  words({ kind: 'missing-operation', skill: 'הרכבה ופתרון לאחור', difficulty: 'advanced',
    prompt: `תחילה משקפים ביחס ל${diag}, אחר כך מבצעים פעולה חסרה, ולבסוף משקפים ביחס לקו האנכי במרכז. לוח הסוף זהה ללוח ההתחלה המוצג. איזו פעולה חסרה, מבין האפשרויות?`, board: a,
    explanation: paths(a, diagonal, cw, vertical) + 'רבע סיבוב בכיוון השעון באמצע מחזיר כל סימון למקומו לאחר השיקוף האחרון. למשל (1,2) עוברת דרך (2,1) ו־(1,2), וחוזרת ל־(1,2). סיבוב בכיוון ההפוך אינו מבטל את שני השיקופים האלה.' },
  'רבע סיבוב בכיוון השעון', ['רבע סיבוב נגד כיוון השעון', 'חצי סיבוב', 'שיקוף ביחס לקו האופקי במרכז הלוח']),

  picture({ kind: 'constrained-intermediate', skill: 'הרכבה ופתרון לאחור', difficulty: 'advanced',
    prompt: `בשלב הראשון בוחרים בין רבע סיבוב בכיוון השעון לבין שיקוף אנכי במרכז. בשלב השני בוחרים בין רבע סיבוב בכיוון השעון לבין שיקוף ביחס ל${diag}. איזה מצב ביניים מאפשר לעבור מהלוח הראשי ללוח ״סוף״?`, board: a,
    diagrams: [{ label: 'סוף', cells: apply(a, cw, diagonal) }],
    explanation: paths(a, cw, diagonal) + 'נדרשים תחילה סיבוב בכיוון השעון ואחריו שיקוף באלכסון. אם מתחילים בשיקוף אנכי, אף אחת משתי הפעולות המותרות בשלב השני אינה נותנת את לוח הסוף. חשוב לבדוק את שני השלבים, ולא רק דמיון ללוח ההתחלה.' },
  apply(a, cw), [apply(a, vertical), a, apply(a, cw, diagonal)]),

  picture({ kind: 'coordinate-rule', skill: 'זיהוי כללים מרחביים', difficulty: 'advanced',
    prompt: 'השורות נספרות מלמעלה. בשורה הראשונה אין הזזה; בשנייה מזיזים כל סימון עמודה אחת ימינה; בשלישית מזיזים כל סימון שתי עמודות ימינה. ההזזה מחזורית בתוך אותה שורה: אחרי העמודה הימנית חוזרים לשמאלית. מה התוצאה?', board: [0, 3, 6],
    explanation: paths([0, 3, 6], rowShift) + 'הכלל תלוי במספר השורה. לכן הטור השמאלי הופך לאלכסון מהשמאלית העליונה לימנית התחתונה. הזזה אחידה של כל הטור אינה מקיימת את ההוראה לכל שורה.' },
  apply([0, 3, 6], rowShift), [[2, 4, 6], [1, 4, 7], [0, 5, 7]]),

  picture({ kind: 'wrap-rotation-composition', skill: 'הרכבה ופתרון לאחור', difficulty: 'advanced',
    prompt: 'תחילה מזיזים כל סימון עמודה אחת ימינה באותה שורה, כשסימון בעמודה הימנית חוזר לשמאלית. לאחר מכן מסובבים את הלוח רבע סיבוב בכיוון השעון. מה התוצאה?', board: [0, 5, 7],
    explanation: paths([0, 5, 7], right, cw) + 'הסימון (2,3) חוזר קודם ל־(2,1), ורק אז מגיע ל־(1,2). אם מסובבים לפני ההזזה מתקבלת תוצאה אחרת; אין להזיז את כל הלוח באלכסון.' },
  apply([0, 5, 7], right, cw), [apply([0, 5, 7], cw, right), apply([0, 5, 7], right), apply([0, 5, 7], cw)]),

  words({ kind: 'minimal-symmetry-completion', skill: 'זיהוי כללים מרחביים', difficulty: 'advanced',
    prompt: 'מותר להוסיף סימונים, אך לא למחוק קיימים. כמה משבצות צריך לסמן בנוסף, לכל הפחות, כדי שהלוח יישאר זהה לאחר רבע סיבוב בכיוון השעון?', board: [0, 1, 4, 8],
    explanation: 'הפינות חייבות להופיע בקבוצה של ארבע: חסרות (1,3) ו־(3,1). גם אמצעי הקצוות חייבים להופיע בארבעה: חסרים (2,1), (2,3), (3,2). המרכז כבר מסומן ואינו דורש השלמה. לכן מוסיפים שתי פינות ועוד שלושה אמצעי קצה, בסך הכול 5; השלמת הפינות בלבד לא מספיקה.' },
  '5 משבצות', ['3 משבצות', '2 משבצות', '4 משבצות']),

  picture({ kind: 'rotation-versus-reflection', skill: 'סיבובים ושיקופים', difficulty: 'advanced',
    prompt: 'איזה לוח אפשר לקבל מהלוח הראשי בעזרת סיבובים בלבד, בלי שום שיקוף? מותר לסובב ברבעי סיבוב לכל כיוון.', board: a,
    explanation: paths(a, half) + 'חצי סיבוב נותן את הלוח המתאים. שלוש האפשרויות האחרות הן תמונות מראה של התבנית: בדיקת ארבע הזוויות האפשריות — ללא סיבוב, רבע, חצי ושלושה רבעים — אינה מפיקה אף אחת מהן.' },
  apply(a, half), [apply(a, vertical), apply(a, horizontal), apply(a, diagonal)]),

  words({ kind: 'infer-from-two-examples', skill: 'זיהוי כללים מרחביים', difficulty: 'advanced',
    prompt: 'אותה פעולה יחידה בוצעה בשתי הדוגמאות. בדוגמה 1 הלוח נשאר ללא שינוי; בדוגמה 2 התקבל הלוח ״אחרי 2״. איזו מהפעולות המוצעות מתאימה לשתי הדוגמאות יחד?',
    diagrams: [{ label: 'לפני ואחרי 1', cells: [0, 4, 8] }, { label: 'לפני 2', cells: [0, 1] }, { label: 'אחרי 2', cells: apply([0, 1], half) }],
    explanation: 'הדוגמה הראשונה לבדה אינה מכריעה: לכל ארבע הפעולות יש אותה תוצאה בה. בדוגמה השנייה חצי סיבוב מעביר (1,1) ל־(3,3) ואת (1,2) ל־(3,2). שיקוף באלכסון הראשי היה מעביר את (1,2) ל־(2,1), ובאלכסון הנגדי ל־(2,3), ולכן שניהם נפסלים.' },
  'חצי סיבוב', ['השארת הלוח ללא שינוי', `שיקוף ביחס ל${diag}`, 'שיקוף ביחס לאלכסון מהפינה הימנית העליונה לשמאלית התחתונה']),
];
