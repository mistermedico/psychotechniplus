import type { IQForm } from './iqTests';
import { logicAdvancedItems } from './iqLogicAdvanced';
import { sequencesAdvancedItems } from './iqSequencesAdvanced';
import { spatialAdvancedItems } from './iqSpatialAdvanced';

export const advancedIQForms: IQForm[] = [
  {
    id: 'logic', edition: 2, title: 'היגיון והיסק', minutes: 16,
    description: 'הסיקו מה מתחייב מכמה נתונים, מצאו דוגמה שמפריכה טענה ופתרו חידות שיבוץ שבהן כמה תנאים פועלים יחד.',
    example: {
      prompt: 'כל מי שנכנס לארכיון קיבל תג. תמר קיבלה תג. האם מוכרח שתמר נכנסה לארכיון?',
      solution: 'ייתכן שגם מבקרים בספרייה קיבלו תגים. הנתון קובע מה קיבל מי שנכנס לארכיון, ומשאיר פתוחה את האפשרות שאנשים נוספים קיבלו תג.',
    },
    items: logicAdvancedItems,
  },
  {
    id: 'sequences', edition: 2, title: 'דפוסים וסדרות', minutes: 15,
    description: 'עקבו אחרי שני רצפים שזורים, שחזרו פעולות מהסוף להתחלה ובחרו נתון שמבחין בין שני כללים אפשריים.',
    example: {
      prompt: 'במקומות האי־זוגיים מוסיפים 4 ובמקומות הזוגיים מחסרים 3. הסדרה מתחילה במספרים 2, 15, 6, 12. איזה מספר יופיע במקום השישי?',
      solution: 'המקום השישי שייך למסלול הזוגי. קוראים את המקום השני והרביעי ומקבלים 15 ואחריו 12. חיסור נוסף של 3 נותן 9 במקום השישי.',
    },
    items: sequencesAdvancedItems,
  },
  {
    id: 'spatial', edition: 2, title: 'סיבובים ושיקופים', minutes: 18,
    description: 'עקבו אחר תאים מסומנים, זהו צירי שיקוף ושחזרו מצב ביניים בין שתי פעולות. הכיוונים נקבעים ביחס ללוח כפי שהוא מוצג.',
    example: {
      prompt: 'בלוח ריבועי מסומנת הפינה השמאלית העליונה. משקפים את הלוח על פני קו אנכי במרכזו ואז מסובבים אותו רבע סיבוב בכיוון השעון. לאן יגיע הסימון?',
      solution: 'השיקוף מחליף בין ימין לשמאל ומביא את הסימון לפינה הימנית העליונה. משם רבע סיבוב בכיוון השעון מביא אותו לפינה הימנית התחתונה.',
    },
    items: spatialAdvancedItems,
  },
];
