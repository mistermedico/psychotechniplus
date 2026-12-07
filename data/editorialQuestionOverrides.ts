// Reviewed against the live content snapshot on 2026-12-07.
// Only exact original content matches are edited; access and eligibility are preserved.
import type { Question } from './types';

export const EDITORIAL_QUESTION_OVERRIDES = [
  {
    "id": "q_logic_028",
    "before": {
      "questionText": "סדרה: 2, 3, 5, 8, 13, 21, ___, 55",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "29",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "33",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "34",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "38",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "פיבונאצ׳י: כל איבר = סכום שניים שלפניו. 13+21=34. 21+34=55. ✓",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "כל איבר מתקבל מחיבור שני האיברים שלפניו. אחרי 13 ו־21 בא 34, וחיבור 21 ו־34 נותן 55, בהתאם לאיבר שמופיע אחרי המקום החסר."
    }
  },
  {
    "id": "q_logic_031",
    "before": {
      "questionText": "מצא החריג: 16, 25, 36, 42, 49, 64",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "25",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "36",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "42",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "64",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "16=4², 25=5², 36=6², 49=7², 64=8². 42 לא ריבוע של מספר שלם — החריג.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "איזה מספר יוצא דופן בסדרה? 16, 25, 36, 42, 49, 64"
    }
  },
  {
    "id": "q_logic_033",
    "before": {
      "questionText": "בחנות יש 5 מוכרים. כל מוכר מוכר ל-3 לקוחות ביום. אחד המוכרים חלה. כמה לקוחות פחות ישורתו ביום?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "3",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "4",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "5",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "15",
          "isCorrect": false
        }
      ],
      "correctAnswer": "a",
      "explanation": "מוכר אחד חלה → 3 לקוחות לא ישורתו. התשובה: 3.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "בחנות חמישה מוכרים. כל מוכר משרת שלושה לקוחות ביום. אחד המוכרים נעדר, ושאר המוכרים ממשיכים בקצב הרגיל. כמה לקוחות פחות יקבלו שירות באותו יום?",
      "explanation": "היעדרותו של מוכר אחד מפחיתה את מספר הלקוחות שיקבלו שירות במספר הלקוחות שהוא משרת ביום, כלומר בשלושה."
    }
  },
  {
    "id": "q_logic_052",
    "before": {
      "questionText": "מה הערך של האות החסרה: A=1, B=2, C=3, ..., Z=26. מה הערך של G+O+D?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "26",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "34",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "36",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "40",
          "isCorrect": false
        }
      ],
      "correctAnswer": "a",
      "explanation": "לפי A=1 עד Z=26 מתקבל G=7, O=15, D=4. מחברים 7+15+4=26, ולכן הערך של G+O+D הוא 26 בלבד.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "אם ערכה של כל אות באנגלית הוא מקומה באלפבית, מה הסכום G + O + D?",
      "explanation": "לפי A=1 עד Z=26 מתקבל G=7, O=15, D=4. מחברים 7+15+4=26, ולכן סכום הערכים הוא 26."
    }
  },
  {
    "id": "q_logic_053",
    "before": {
      "questionText": "אם \"כל מה שנוצץ הוא זהב\" ו\"טבעת זו נוצצת\", מה ניתן להסיק?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "הטבעת עשויה זהב",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "לא ניתן להסיק — ייתכן שגם לא-זהב נוצץ",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "הטבעת יקרה",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "הטבעת אמיתית",
          "isCorrect": false
        }
      ],
      "correctAnswer": "a",
      "explanation": "על פי ההנחה \"כל מה שנוצץ הוא זהב\" (גם אם שגויה בחיים האמיתיים, הגיונית לוגית) + \"הטבעת נוצצת\" → הטבעת עשויה זהב. ב-logic formal: P→Q, P ⊢ Q.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "לפי הנחת השאלה, כל דבר נוצץ עשוי זהב. הטבעת נוצצת ולכן הכלל חל גם עליה. מן ההנחות אין מידע על מחיר הטבעת."
    }
  },
  {
    "id": "q_logic_056",
    "before": {
      "questionText": "סדרה: 2, 3, 5, 8, 13, 21, ___, 55",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "29",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "33",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "34",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "38",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "פיבונאצ׳י: כל איבר = סכום שניים שלפניו. 13+21=34. 21+34=55. ✓",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "כל איבר מתקבל מחיבור שני האיברים שלפניו. אחרי 13 ו־21 בא 34, וחיבור 21 ו־34 נותן 55, בהתאם לאיבר שמופיע אחרי המקום החסר."
    }
  },
  {
    "id": "q_logic_059",
    "before": {
      "questionText": "מצא החריג: 16, 25, 36, 42, 49, 64",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "25",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "36",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "42",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "64",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "16=4², 25=5², 36=6², 49=7², 64=8². 42 לא ריבוע של מספר שלם — החריג.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "איזה מספר יוצא דופן בסדרה? 16, 25, 36, 42, 49, 64"
    }
  },
  {
    "id": "q_logic_061",
    "before": {
      "questionText": "בחנות יש 5 מוכרים. כל מוכר מוכר ל-3 לקוחות ביום. אחד המוכרים חלה. כמה לקוחות פחות ישורתו ביום?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "3",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "4",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "5",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "15",
          "isCorrect": false
        }
      ],
      "correctAnswer": "a",
      "explanation": "מוכר אחד חלה → 3 לקוחות לא ישורתו. התשובה: 3.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "בחנות חמישה מוכרים. כל מוכר משרת שלושה לקוחות ביום. אחד המוכרים נעדר, ושאר המוכרים ממשיכים בקצב הרגיל. כמה לקוחות פחות יקבלו שירות באותו יום?",
      "explanation": "היעדרותו של מוכר אחד מפחיתה את מספר הלקוחות שיקבלו שירות במספר הלקוחות שהוא משרת ביום, כלומר בשלושה."
    }
  },
  {
    "id": "q_quant_001",
    "before": {
      "questionText": "אם 3 פועלים בונים קיר ב-6 שעות, כמה שעות ייקח ל-9 פועלים לבנות את אותו הקיר?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "2 שעות",
          "isCorrect": true,
          "analysisTag": "יחס הפוך"
        },
        {
          "id": "b",
          "text": "3 שעות",
          "isCorrect": false,
          "analysisTag": "טעות חישוב"
        },
        {
          "id": "c",
          "text": "18 שעות",
          "isCorrect": false,
          "analysisTag": "בלבול יחס ישר/הפוך"
        },
        {
          "id": "d",
          "text": "4 שעות",
          "isCorrect": false,
          "analysisTag": "טעות אריתמטית"
        }
      ],
      "correctAnswer": "a",
      "explanation": "3 פועלים × 6 שעות = 18 \"שעות-פועל\" לסיום העבודה. עם 9 פועלים: 18 ÷ 9 = 2 שעות. זהו יחס הפוך — פי 3 פועלים = שליש הזמן.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "שלושה פועלים בונים קיר בשש שעות. כמה שעות יידרשו לתשעה פועלים לבנות קיר זהה, אם כולם עובדים בקצב קבוע ושווה?"
    }
  },
  {
    "id": "q_quant_002",
    "before": {
      "questionText": "מה ה-% של 24 מתוך 160?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "15%",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "12%",
          "isCorrect": false,
          "analysisTag": "טעות חישוב"
        },
        {
          "id": "c",
          "text": "18%",
          "isCorrect": false,
          "analysisTag": "טעות עיגול"
        },
        {
          "id": "d",
          "text": "24%",
          "isCorrect": false,
          "analysisTag": "השוואת מספר לאחוז"
        }
      ],
      "correctAnswer": "a",
      "explanation": "(24 ÷ 160) × 100 = 0.15 × 100 = 15%. טיפ מהיר: 24/160 = 3/20 = 15/100 = 15%",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "כמה אחוזים הם 24 מתוך 160?",
      "explanation": "מחלקים את החלק בשלם. השבר 24/160 מצטמצם ל־3/20. כדי לעבור לאחוזים מרחיבים למכנה 100 ומקבלים 15%."
    }
  },
  {
    "id": "q_quant_015",
    "before": {
      "questionText": "בשקית יש 5 כדורים אדומים ו-3 כדורים כחולים. מה ההסתברות לשלוף כדור אדום?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "3/8",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "5/8",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "1/2",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "2/3",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "סה\"כ כדורים: 5+3=8. כדורים אדומים: 5. הסתברות = מספר המקרים הרצויים ÷ סה\"כ מקרים אפשריים = 5÷8 = 5/8.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "בשקית חמישה כדורים אדומים ושלושה כחולים. שולפים כדור אחד באקראי, ולכל כדור אותו סיכוי להישלף. מה ההסתברות שהכדור אדום?"
    }
  },
  {
    "id": "q_quant_017",
    "before": {
      "questionText": "בבחינה יש שני חלקים. בחלק א׳ (משקל 60%) ציון 80, ובחלק ב׳ (משקל 40%) ציון 70. מה הציון הממוצע המשוקלל?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "75",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "76",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "78",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "74",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "ממוצע משוקלל = (ציון×משקל) + (ציון×משקל) = (80×0.6) + (70×0.4) = 48 + 28 = 76.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "בבחינה שני חלקים. משקלו של חלק א׳ הוא 60% והציון בו 80. משקלו של חלק ב׳ הוא 40% והציון בו 70. מה הציון המשוקלל בבחינה?"
    }
  },
  {
    "id": "q_quant_018",
    "before": {
      "questionText": "מה גדול יותר: 2⁸ או 256? (ללא מחשבון)",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "2⁸ גדול יותר",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "הם שווים",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "256 גדול יותר",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "אין מספיק מידע",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "2⁸ = 2×2×2×2×2×2×2×2. חישוב שלב אחר שלב: 2¹=2, 2²=4, 2³=8, 2⁴=16, 2⁵=32, 2⁶=64, 2⁷=128, 2⁸=256. לכן 2⁸=256, הם שווים.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "איזה יחס מתקיים בין 2⁸ לבין 256?"
    }
  },
  {
    "id": "q_quant_020",
    "before": {
      "questionText": "א׳ מסיים עבודה תוך 8 שעות, ב׳ מסיים אותה תוך 12 שעות. כמה שעות ייקח להם לסיים את העבודה יחד?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "4 שעות",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "5 שעות",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "4.8 שעות",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "6 שעות",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "קצב עבודה: א׳ עושה 1/8 עבודה לשעה, ב׳ עושה 1/12 עבודה לשעה. יחד: 1/8+1/12 = 3/24+2/24 = 5/24 עבודה לשעה. זמן = 1÷(5/24) = 24/5 = 4.8 שעות.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "עובד א׳ משלים עבודה לבדו בשמונה שעות ועובד ב׳ משלים אותה לבדו ב־12 שעות. כמה זמן יידרש לשניהם יחד, אם קצבו של כל עובד קבוע?"
    }
  },
  {
    "id": "q_quant_022",
    "before": {
      "questionText": "פתור: 3x - 7 = 2x + 5",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "x = 10",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "x = 12",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "x = 8",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "x = 2",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "3x - 7 = 2x + 5. מעבירים x לצד שמאל: 3x - 2x = 5 + 7. לכן x = 12. בדיקה: 3(12)-7 = 36-7 = 29 ו-2(12)+5 = 24+5 = 29. ✓",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "3x - 7 = 2x + 5. מעבירים x לצד שמאל: 3x - 2x = 5 + 7. לכן x = 12. בדיקה: 3(12)-7 = 36-7 = 29 ו-2(12)+5 = 24+5 = 29."
    }
  },
  {
    "id": "q_quant_027",
    "before": {
      "questionText": "כמה קודים בני 3 ספרות ניתן לבנות מ-4 ספרות שונות, כאשר כל ספרה מופיעה לכל היותר פעם אחת?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "12",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "24",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "64",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "36",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "זו שאלת תמורות. P(4,3) = 4!/(4-3)! = 4!/1! = 4×3×2 = 24. פירוש: 4 אפשרויות לספרה הראשונה, 3 לשנייה, 2 לשלישית: 4×3×2=24.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "לספרה הראשונה יש ארבע אפשרויות. אחרי הבחירה נשארות שלוש אפשרויות לספרה השנייה ושתיים לשלישית. סדר הספרות משנה, ולכן מכפילים ומקבלים 24 קודים."
    }
  },
  {
    "id": "q_quant_028",
    "before": {
      "questionText": "בכמה דרכים ניתן לבחור ועדה של 3 אנשים מתוך קבוצה של 7?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "21",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "35",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "42",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "210",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "זו שאלת צירופים (combination). C(7,3) = 7!/(3!×4!) = (7×6×5)/(3×2×1) = 210/6 = 35. הסדר אינו משנה (ועדה, לא תפקידים שונים).",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "אם בוחרים שלושה אנשים בזה אחר זה, יש 7 × 6 × 5 אפשרויות. כל ועדה נספרה שש פעמים, אחת לכל סדר בחירה של חבריה. מחלקים 210 ב־6 ומקבלים 35 ועדות."
    }
  },
  {
    "id": "q_quant_035",
    "before": {
      "questionText": "מה המספר הראשוני הגדול ביותר הקטן מ-30?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "27",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "28",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "29",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "26",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "מספר ראשוני מתחלק רק ב-1 ובעצמו. 29 אינו מתחלק ב-2,3,5 (√29≈5.4). בדיקה: 29÷2=14.5, 29÷3≈9.67, 29÷5=5.8. לכן 29 ראשוני. 28=4×7, 27=3×9, 26=2×13 — כולם מורכבים.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "כדי לבדוק את 29 די לנסות מחלקים ראשוניים עד השורש שלו, כלומר 2, 3 ו־5. אף אחד מהם אינו מחלק אותו. לכן 29 ראשוני, והוא המספר השלם האחרון לפני 30."
    }
  },
  {
    "id": "q_quant_039",
    "before": {
      "questionText": "מה שארית החלוקה של 137 ב-9?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "2",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "3",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "4",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "5",
          "isCorrect": false
        }
      ],
      "correctAnswer": "a",
      "explanation": "137 = 9x15 + 2, כי 9x15=135 ו-137-135=2. לכן שארית החלוקה של 137 ב-9 היא 2 בלבד.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "137 = 9×15 + 2, כי 9×15=135 ו-137-135=2. לכן שארית החלוקה של 137 ב־9 היא 2."
    }
  },
  {
    "id": "q_quant_046",
    "before": {
      "questionText": "מה הוא המספר שאם מוסיפים לו 40% ממנו עצמו מקבלים 84?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "56",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "60",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "64",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "70",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "x + 40%×x = x(1+0.4) = 1.4x = 84. לכן x = 84÷1.4 = 60.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "מוסיפים למספר 40% מערכו ומקבלים 84. מה היה המספר?"
    }
  },
  {
    "id": "q_quant_049",
    "before": {
      "questionText": "מה הוא מספר דו-ספרתי שסכום ספרותיו הוא 9 וכשמחסירים 27 מהמספר מקבלים את המספר עם ספרותיו ההפוכות?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "36",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "45",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "63",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "72",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "נסמן את המספר 10a+b. a+b=9 ו-10a+b-27=10b+a. משוואה ב: 9a-9b=27 → a-b=3. פתרון: a=6, b=3. המספר: 63. בדיקה: 6+3=9✓, 63-27=36=הפוך✓.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "סכום הספרות של מספר דו־ספרתי הוא 9. כשמחסרים ממנו 27 מתקבל המספר הכתוב בסדר הספרות ההפוך. מהו המספר המקורי?"
    }
  },
  {
    "id": "q_quant_063",
    "before": {
      "questionText": "מה הוא המספר שהוא 60% של מספר אחד וגם 40% של מספר אחר, כאשר סכום שני המספרים הוא 100?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "20",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "24",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "28",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "30",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "נסמן המספר המבוקש N. N=0.6×a ו-N=0.4×b. a+b=100. a=N/0.6, b=N/0.4. N/0.6+N/0.4=100. N(5/3+5/2)=100. N×25/6=100. N=24.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "מהו המספר שהוא 60% של מספר אחד וגם 40% של מספר אחר, כאשר סכום שני המספרים הוא 100?"
    }
  },
  {
    "id": "q_quant_067",
    "before": {
      "questionText": "מה שארית החלוקה של 137 ב-9?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "2",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "3",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "4",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "5",
          "isCorrect": false
        }
      ],
      "correctAnswer": "a",
      "explanation": "137 = 9x15 + 2, כי 9x15=135 ו-137-135=2. לכן שארית החלוקה של 137 ב-9 היא 2 בלבד.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "137 = 9×15 + 2, כי 9×15=135 ו-137-135=2. לכן שארית החלוקה של 137 ב־9 היא 2."
    }
  },
  {
    "id": "q_quant_074",
    "before": {
      "questionText": "מה הוא המספר שאם מוסיפים לו 40% ממנו עצמו מקבלים 84?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "56",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "60",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "64",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "70",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "x + 40%×x = x(1+0.4) = 1.4x = 84. לכן x = 84÷1.4 = 60.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "מוסיפים למספר 40% מערכו ומקבלים 84. מה היה המספר?"
    }
  },
  {
    "id": "q_quant_077",
    "before": {
      "questionText": "מה הוא מספר דו-ספרתי שסכום ספרותיו הוא 9 וכשמחסירים 27 מהמספר מקבלים את המספר עם ספרותיו ההפוכות?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "36",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "45",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "63",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "72",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "נסמן את המספר 10a+b. a+b=9 ו-10a+b-27=10b+a. משוואה ב: 9a-9b=27 → a-b=3. פתרון: a=6, b=3. המספר: 63. בדיקה: 6+3=9✓, 63-27=36=הפוך✓.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "סכום הספרות של מספר דו־ספרתי הוא 9. כשמחסרים ממנו 27 מתקבל המספר הכתוב בסדר הספרות ההפוך. מהו המספר המקורי?"
    }
  },
  {
    "id": "q_quant_090",
    "before": {
      "questionText": "כדור נזרק למעלה בגובה h(t) = 20t - 5t² מטרים. מה הגובה המקסימלי?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "15 מטר",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "20 מטר",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "25 מטר",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "40 מטר",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "נגזרת: h'(t) = 20 - 10t = 0 → t=2. גובה מקסימלי: h(2)=20(2)-5(4)=40-20=20 מטר.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "כדור נזרק כלפי מעלה. גובהו במטרים כעבור t שניות נתון בנוסחה h(t) = 20t − 5t². מהו הגובה המרבי שאליו יגיע?"
    }
  },
  {
    "id": "q_quant_091",
    "before": {
      "questionText": "מה הוא המספר שהוא 60% של מספר אחד וגם 40% של מספר אחר, כאשר סכום שני המספרים הוא 100?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "20",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "24",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "28",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "30",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "נסמן המספר המבוקש N. N=0.6×a ו-N=0.4×b. a+b=100. a=N/0.6, b=N/0.4. N/0.6+N/0.4=100. N(5/3+5/2)=100. N×25/6=100. N=24.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "מהו המספר שהוא 60% של מספר אחד וגם 40% של מספר אחר, כאשר סכום שני המספרים הוא 100?"
    }
  },
  {
    "id": "q_verbal_007",
    "before": {
      "questionText": "מה ההפך של המילה \"נדיב\"?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "עשיר",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "קמצן",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "עני",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "שמח",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "\"נדיב\" = נותן בנדיבות. ההפך הוא \"קמצן\" — אדם שאינו נותן.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "אדם נדיב נותן לאחרים ברצון. אדם קמצן נרתע מלתת גם כשיש באפשרותו לעשות זאת. ההבדל הוא ביחס לנתינה, ולא בכמות הכסף שיש לאדם."
    }
  },
  {
    "id": "q_verbal_011",
    "before": {
      "questionText": "המילה החריגה: כלב, חתול, נשר, פרה, סוס",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "כלב",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "נשר",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "פרה",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "סוס",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "כלב, חתול, פרה וסוס — כולם יונקים. נשר הוא ציפור — החריג.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "איזו מילה יוצאת דופן בקבוצה? כלב, חתול, נשר, פרה, סוס"
    }
  },
  {
    "id": "q_verbal_017",
    "before": {
      "questionText": "מה ההפך של המילה \"מופשט\"?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "מלאכותי",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "מוחשי",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "מורכב",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "בסיסי",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "\"מופשט\" = abstract — לא ניתן לחוש בחושים. ההפך \"מוחשי\" = concrete — ניתן לחוש ולמשש.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "מושג מופשט, כגון שוויון, אפשר להבין בשכל. חפץ מוחשי, כגון אבן, אפשר לתפוס בחושים."
    }
  },
  {
    "id": "q_verbal_019",
    "before": {
      "questionText": "מה מילה נרדפת ל\"ברור\"?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "חשוך",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "צלול",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "ממוצע",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "שלם",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "\"ברור\" = ניתן להבנה, שקוף. מילה נרדפת: \"צלול\" — בהיר, ברור לחלוטין.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "במשפט ״קולו היה ברור גם בשורה האחרונה״, איזו מילה יכולה להחליף את ״ברור״?",
      "explanation": "כאשר מתארים קול, ״צלול״ פירושו ברור ונקי מרעשים. זוהי המשמעות המתאימה למשפט."
    }
  },
  {
    "id": "q_verbal_026",
    "before": {
      "questionText": "המילה החריגה: שמחה, עצב, כעס, רהיט, אהבה",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "שמחה",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "עצב",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "רהיט",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "אהבה",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "שמחה, עצב, כעס ואהבה הם רגשות. \"רהיט\" הוא חפץ — הוא החריג.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "איזו מילה יוצאת דופן בקבוצה? שמחה, עצב, כעס, רהיט, אהבה"
    }
  },
  {
    "id": "q_verbal_028",
    "before": {
      "questionText": "מה מילה נרדפת ל\"חריף\"?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "קהה",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "עדין",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "חד",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "רחב",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "\"חריף\" = שנון, חד, עוקצני. מילה נרדפת: \"חד\" — בעל ניסוח ממוקד וחדשני.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "בצירוף ״טיעון חריף״, איזו מילה קרובה ביותר במשמעותה ל״חריף״?",
      "explanation": "כשמתארים טיעון, ״חריף״ פירושו חד ושנון. בהקשרים אחרים, למשל בתיאור מאכל, יש למילה משמעות אחרת."
    }
  },
  {
    "id": "q_verbal_035",
    "before": {
      "questionText": "אנלוגיה: קור : פרווה = חום : ___",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "גשם",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "מאוורר",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "שמש",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "מים",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "פרווה מגינה מקור (הפתרון לקור). מאוורר מגן מחום (הפתרון לחום). הקשר: בעיה ← פתרונה.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "פרווה עבה יכולה להקל על בעל חיים בתנאי קור. איזה מן הפריטים הבאים משמש אדם ליצירת זרם אוויר ביום חם?",
      "explanation": "מאוורר יוצר תנועת אוויר המסייעת לאדם להתקרר. הפרווה והמאוורר פועלים בדרכים שונות, אך שניהם עשויים לסייע בהתמודדות עם תנאי הטמפרטורה שבשאלה."
    }
  },
  {
    "id": "q_verbal_036",
    "before": {
      "questionText": "מה מילה נרדפת ל\"מהיר\"?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "מאיץ",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "זריז",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "נמרץ",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "תזזיתי",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "\"מהיר\" = moving fast. המילה הנרדפת הישירה ביותר: \"זריז\" — בעל מהירות תגובה.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "במשפט ״השליח היה מהיר בביצוע המשימה״, איזו מילה מתאימה במקום ״מהיר״?",
      "explanation": "״זריז״ מתאר מי שמבצע פעולה במהירות. ״נמרץ״ מעיד על אנרגיה ו״תזזיתי״ על ריבוי תנועה, אך אף אחת מהן אינה מבטיחה ביצוע מהיר."
    }
  },
  {
    "id": "q_verbal_038",
    "before": {
      "questionText": "אנלוגיה: ספקנות : אמונה = אנרכיה : ___",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "חוסר סדר",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "שלטון",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "חוק",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "פשע",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "ספקנות היא ניגוד לאמונה. אנרכיה (היעדר שלטון) היא ניגוד לשלטון. הקשר: ניגוד ← ניגוד.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "השלימו את היחס: אלחוש מציין הפחתה או היעדר של תחושה. אנרכיה במובנה המדיני מציינת היעדר של ___.",
      "explanation": "במובנה המדיני של המילה, אנרכיה היא מצב של היעדר שלטון מרכזי. חוסר סדר עשוי להיות תוצאה אפשרית, אך אינו בהכרח ההגדרה."
    }
  },
  {
    "id": "q_verbal_039",
    "before": {
      "questionText": "מה מילה נרדפת ל\"חרד\"?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "שמח",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "עצוב",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "מפוחד",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "כועס",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "\"חרד\" = מלא חרדה ופחד. מילה נרדפת: \"מפוחד\" — שרוי בפחד.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "איזו מילה נרדפת ל\"חרד\"?"
    }
  },
  {
    "id": "q_verbal_041",
    "before": {
      "questionText": "המילה החריגה: מעגל, ריבוע, מלבן, טרפז, כדור",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "מעגל",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "ריבוע",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "טרפז",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "כדור",
          "isCorrect": true
        }
      ],
      "correctAnswer": "d",
      "explanation": "מעגל, ריבוע, מלבן וטרפז — כולן צורות דו-ממדיות. כדור הוא גוף תלת-ממדי — החריג.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "איזו מילה יוצאת דופן בקבוצה? מעגל, ריבוע, מלבן, טרפז, כדור"
    }
  },
  {
    "id": "q_exp_logic_series_002",
    "before": {
      "questionText": "מהו האיבר הבא בסדרה? 2, 4, 8, 16, ___",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "34",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "29",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "38",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "32",
          "isCorrect": true
        }
      ],
      "correctAnswer": "d",
      "explanation": "בכל צעד מכפילים את ההפרש פי 2.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "כל איבר גדול פי שניים מקודמו. מכפילים את האיבר האחרון, 16, ב־2 ומקבלים 32."
    }
  },
  {
    "id": "q_logic_001",
    "before": {
      "questionText": "כל המנהלים הם בעלי תואר. דן הוא בעל תואר. האם ניתן להסיק שדן הוא מנהל?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "כן, בהכרח",
          "isCorrect": false,
          "analysisTag": "היפוך לא תקף"
        },
        {
          "id": "b",
          "text": "לא ניתן להסיק",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "כן, ברוב המקרים",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "לא, דן בטח אינו מנהל",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "הטענה \"כל המנהלים בעלי תואר\" לא אומרת שכל בעלי התואר הם מנהלים. יכולים להיות בעלי תואר שאינם מנהלים. השגיאה הלוגית הזו נקראת \"היפוך לא תקף\" (Fallacy of the Converse).",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "הכלל קובע שלכל מנהל יש תואר. ייתכן שגם לאדם שאינו מנהל יש תואר. לכן ידיעת התואר של דן אינה מספיקה כדי לקבוע אם הוא מנהל."
    }
  },
  {
    "id": "q_logic_016",
    "before": {
      "questionText": "יש 4 קלפים: מצד אחד מספר, מצד שני אות. הקלפים מראים: 3, 8, A, D. הטענה: \"אם קלף מראה מספר זוגי, הצד האחר מראה תנועה.\" אילו קלפים חייבים להפוך לאמת/שקר?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "רק 8",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "8 ו-A",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "8 ו-D",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "כל הקלפים",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "הטענה: זוגי → תנועה. לבדוק: 8 (זוגי) — חייבים לראות אם מאחור תנועה. D (עיצור) — אם מאחור זוגי, הטענה מופרכת. 3 (אי-זוגי): לא רלוונטי. A (תנועה): לא צריך — הטענה לא אומרת תנועה→זוגי.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "על ארבעה קלפים מופיע מספר בצד אחד ואות באנגלית בצד השני. הצדדים הגלויים הם 3, 8, A ו־D. לפי הכלל, אם על קלף מופיע מספר זוגי, בצדו האחר מופיעה אות תנועה. אילו קלפים מוכרחים להפוך כדי לבדוק אם הכלל מתקיים בכל הארבעה?",
      "explanation": "הופכים את 8 כדי לבדוק שמאחוריו אות תנועה, ואת D כדי לבדוק שמאחוריו מספר אי־זוגי. כל הפרה של הכלל מחייבת מספר זוגי מול עיצור. לכן 3 ו־A אינם יכולים לחשוף הפרה."
    }
  },
  {
    "id": "q_logic_024",
    "before": {
      "questionText": "מה הערך של האות החסרה: A=1, B=2, C=3, ..., Z=26. מה הערך של G+O+D?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "26",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "34",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "36",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "40",
          "isCorrect": false
        }
      ],
      "correctAnswer": "a",
      "explanation": "לפי A=1 עד Z=26 מתקבל G=7, O=15, D=4. מחברים 7+15+4=26, ולכן הערך של G+O+D הוא 26 בלבד.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "ערכה של כל אות באנגלית הוא מקומה באלפבית, כך שערכה של A הוא 1 ושל Z הוא 26. מה סכום הערכים של האותיות G, O ו־D?",
      "explanation": "לפי A=1 עד Z=26 מתקבל G=7, O=15, D=4. לכן 7+15+4=26."
    }
  },
  {
    "id": "q_logic_025",
    "before": {
      "questionText": "אם \"כל מה שנוצץ הוא זהב\" ו\"טבעת זו נוצצת\", מה ניתן להסיק?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "הטבעת עשויה זהב",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "לא ניתן להסיק — ייתכן שגם לא-זהב נוצץ",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "הטבעת יקרה",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "הטבעת אמיתית",
          "isCorrect": false
        }
      ],
      "correctAnswer": "a",
      "explanation": "על פי ההנחה \"כל מה שנוצץ הוא זהב\" (גם אם שגויה בחיים האמיתיים, הגיונית לוגית) + \"הטבעת נוצצת\" → הטבעת עשויה זהב. ב-logic formal: P→Q, P ⊢ Q.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "לפי הנחת השאלה, כל דבר נוצץ עשוי זהב. הטבעת נוצצת ולכן הכלל חל גם עליה. מן ההנחות אין מידע על מחיר הטבעת."
    }
  },
  {
    "id": "q_logic_027",
    "before": {
      "questionText": "בחדר יש 3 מגירות. בכל מגירה 2 קופסאות. הקופסאות: מגירה 1 = (כסף, כסף), מגירה 2 = (זהב, זהב), מגירה 3 = (כסף, זהב). בחרת מגירה אקראית ושלפת כסף. מה ההסתברות שהמגירה השנייה היא גם כסף?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "1/2",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "1/3",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "2/3",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "3/4",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "בעיית ברטראנד. 3 מגירות, שלפת כסף. אפשרויות: מגירה 1 קופסא 1 (כסף), מגירה 1 קופסא 2 (כסף), מגירה 3 קופסא 1 (כסף). P(שניה גם כסף) = 2/3 (שתי האפשרויות ממגירה 1 מובילות לכסף שנייה).",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "בחדר יש 3 מגירות, ובכל מגירה שתי קופסאות. במגירה 1 שתי קופסאות כסף; במגירה 2 שתי קופסאות זהב; במגירה 3 קופסת כסף וקופסת זהב. בוחרים מגירה בהסתברות שווה, ואז קופסה בהסתברות שווה מתוך המגירה. הקופסה שנבחרה היא כסף. מה ההסתברות שגם הקופסה האחרת באותה מגירה היא כסף?",
      "explanation": "הקופסה שנבחרה עשויה כסף. יש שלוש קופסאות כסף שסביר באותה מידה שנבחרו. שתיים מהן במגירה שבה שתי קופסאות כסף ורק אחת במגירה המעורבת. לכן ההסתברות שגם הקופסה האחרת באותה מגירה עשויה כסף היא 2/3."
    }
  },
  {
    "id": "q_logic_032",
    "before": {
      "questionText": "4 קלפים עם פנים 1-6. קלפי A+B = 7. קלפי C+D = 7. קלף A=3, קלף C=5. מה קלף B?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "2",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "3",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "4",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "5",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "A+B=7. A=3. B=7-3=4.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "על ארבעה קלפים המסומנים A, B, C ו־D כתובים מספרים. סכום המספרים על A ו־B הוא 7, וגם סכום המספרים על C ו־D הוא 7. על A כתוב 3 ועל C כתוב 5. איזה מספר כתוב על B?",
      "explanation": "סכום המספרים על A ו־B הוא 7. מחסרים 3 מ־7 ומקבלים 4. זה המספר שעל B."
    }
  },
  {
    "id": "q_logic_044",
    "before": {
      "questionText": "יש 4 קלפים: מצד אחד מספר, מצד שני אות. הקלפים מראים: 3, 8, A, D. הטענה: \"אם קלף מראה מספר זוגי, הצד האחר מראה תנועה.\" אילו קלפים חייבים להפוך לאמת/שקר?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "רק 8",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "8 ו-A",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "8 ו-D",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "כל הקלפים",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "הטענה: זוגי → תנועה. לבדוק: 8 (זוגי) — חייבים לראות אם מאחור תנועה. D (עיצור) — אם מאחור זוגי, הטענה מופרכת. 3 (אי-זוגי): לא רלוונטי. A (תנועה): לא צריך — הטענה לא אומרת תנועה→זוגי.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "על ארבעה קלפים מופיע מספר בצד אחד ואות באנגלית בצד השני. הצדדים הגלויים הם 3, 8, A ו־D. לפי הכלל, אם על קלף מופיע מספר זוגי, בצדו האחר מופיעה אות תנועה. אילו קלפים מוכרחים להפוך כדי לבדוק אם הכלל מתקיים בכל הארבעה?",
      "explanation": "הופכים את 8 כדי לבדוק שמאחוריו אות תנועה, ואת D כדי לבדוק שמאחוריו מספר אי־זוגי. כל הפרה של הכלל מחייבת מספר זוגי מול עיצור. לכן 3 ו־A אינם יכולים לחשוף הפרה."
    }
  },
  {
    "id": "q_logic_055",
    "before": {
      "questionText": "בחדר יש 3 מגירות. בכל מגירה 2 קופסאות. הקופסאות: מגירה 1 = (כסף, כסף), מגירה 2 = (זהב, זהב), מגירה 3 = (כסף, זהב). בחרת מגירה אקראית ושלפת כסף. מה ההסתברות שהמגירה השנייה היא גם כסף?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "1/2",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "1/3",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "2/3",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "3/4",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "בעיית ברטראנד. 3 מגירות, שלפת כסף. אפשרויות: מגירה 1 קופסא 1 (כסף), מגירה 1 קופסא 2 (כסף), מגירה 3 קופסא 1 (כסף). P(שניה גם כסף) = 2/3 (שתי האפשרויות ממגירה 1 מובילות לכסף שנייה).",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "בחדר יש 3 מגירות, ובכל מגירה שתי קופסאות. במגירה 1 שתי קופסאות כסף; במגירה 2 שתי קופסאות זהב; במגירה 3 קופסת כסף וקופסת זהב. בוחרים מגירה בהסתברות שווה, ואז קופסה בהסתברות שווה מתוך המגירה. הקופסה שנבחרה היא כסף. מה ההסתברות שגם הקופסה האחרת באותה מגירה היא כסף?",
      "explanation": "הקופסה שנבחרה עשויה כסף. יש שלוש קופסאות כסף שסביר באותה מידה שנבחרו. שתיים מהן במגירה שבה שתי קופסאות כסף ורק אחת במגירה המעורבת. לכן ההסתברות שגם הקופסה האחרת באותה מגירה עשויה כסף היא 2/3."
    }
  },
  {
    "id": "q_logic_060",
    "before": {
      "questionText": "4 קלפים עם פנים 1-6. קלפי A+B = 7. קלפי C+D = 7. קלף A=3, קלף C=5. מה קלף B?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "2",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "3",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "4",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "5",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "A+B=7. A=3. B=7-3=4.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "logic",
      "topicId": "topic_logic",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "על ארבעה קלפים המסומנים A, B, C ו־D כתובים מספרים. סכום המספרים על A ו־B הוא 7, וגם סכום המספרים על C ו־D הוא 7. על A כתוב 3 ועל C כתוב 5. איזה מספר כתוב על B?",
      "explanation": "סכום המספרים על A ו־B הוא 7. מחסרים 3 מ־7 ומקבלים 4. זה המספר שעל B."
    }
  },
  {
    "id": "q_quant_003",
    "before": {
      "questionText": "בצינור A מתמלא בריכה ב-4 שעות, בצינור B ב-6 שעות. אם שניהם פתוחים יחד, כמה זמן ייקח?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "2 שעות ו-24 דקות",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "5 שעות",
          "isCorrect": false,
          "analysisTag": "חיבור פשוט"
        },
        {
          "id": "c",
          "text": "2 שעות",
          "isCorrect": false,
          "analysisTag": "טעות חישוב"
        },
        {
          "id": "d",
          "text": "3 שעות",
          "isCorrect": false,
          "analysisTag": "ממוצע"
        }
      ],
      "correctAnswer": "a",
      "explanation": "A ממלא 1/4 בשעה, B ממלא 1/6. יחד: 1/4 + 1/6 = 3/12 + 2/12 = 5/12 בשעה. זמן = 12/5 = 2.4 שעות = 2ש׳ 24 דקות.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "צינור A ממלא בריכה ריקה ב-4 שעות, וצינור B ממלא אותה ב-6 שעות. אם שניהם פתוחים יחד ופועלים בקצב קבוע, כמה זמן יידרש למילוי הבריכה?",
      "explanation": "בשעה אחת ממלא צינור א׳ רבע בריכה וצינור ב׳ שישית בריכה. יחד הם ממלאים 5/12 בריכה בשעה. מילוי הבריכה כולה יימשך 12/5 שעות, כלומר שעתיים ו־24 דקות."
    }
  },
  {
    "id": "q_quant_005",
    "before": {
      "questionText": "ריבוע שצלעו 6 ס\"מ. כמה % גדולה שטח ריבוע שצלעו 9 ס\"מ מהריבוע המקורי?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "125%",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "50%",
          "isCorrect": false,
          "analysisTag": "שכחת לרבע"
        },
        {
          "id": "c",
          "text": "225%",
          "isCorrect": false,
          "analysisTag": "חישוב שגוי"
        },
        {
          "id": "d",
          "text": "100%",
          "isCorrect": false,
          "analysisTag": "הכפלת צלע"
        }
      ],
      "correctAnswer": "a",
      "explanation": "שטח ראשון: 6²=36. שטח שני: 9²=81. גידול: (81-36)/36 × 100 = 45/36 × 100 = 125%. ריבוע פי 1.5 בצלע = פי 2.25 בשטח.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "אורך צלעו של ריבוע אחד הוא 6 ס״מ ושל ריבוע שני 9 ס״מ. בכמה אחוזים שטח הריבוע השני גדול משטח הראשון?"
    }
  },
  {
    "id": "q_quant_009",
    "before": {
      "questionText": "שני רכבות יוצאות לקראת זו את זו ממרחק של 300 ק\"מ. רכבת א׳ נוסעת במהירות 80 קמ\"ש ורכבת ב׳ במהירות 70 קמ\"ש. כעבור כמה שעות ייפגשו?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "2 שעות",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "2.5 שעות",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "3 שעות",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "1.5 שעות",
          "isCorrect": false
        }
      ],
      "correctAnswer": "a",
      "explanation": "כשהרכבות נעות לקראת זו את זו, מהירות ההתקרבות היא סכום המהירויות: 80+70=150 קמ\"ש. זמן מפגש = מרחק ÷ מהירות התקרבות = 300÷150 = 2 שעות.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "שתי רכבות יוצאות באותו רגע זו לקראת זו משתי תחנות שהמרחק ביניהן 300 ק״מ. מהירויותיהן הקבועות הן 80 קמ״ש ו־70 קמ״ש. כעבור כמה שעות ייפגשו?",
      "explanation": "כשהרכבות נעות זו לקראת זו, מהירות ההתקרבות היא סכום המהירויות: 80+70=150 קמ\"ש. זמן מפגש = מרחק ÷ מהירות התקרבות = 300÷150 = 2 שעות."
    }
  },
  {
    "id": "q_quant_021",
    "before": {
      "questionText": "יש לערבב תמיסה של 10% מלח עם תמיסה של 30% מלח כדי לקבל 20 ליטר של תמיסה 20% מלח. כמה ליטר מכל תמיסה נדרשים?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "5 ליטר מ-10% ו-15 ליטר מ-30%",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "10 ליטר מכל אחת",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "15 ליטר מ-10% ו-5 ליטר מ-30%",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "8 ליטר מ-10% ו-12 ליטר מ-30%",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "נסמן x ליטר מתמיסת 10%. אז (20-x) ליטר מתמיסת 30%. משוואת מלח: 0.1x + 0.3(20-x) = 0.2×20. פתרון: 0.1x + 6 - 0.3x = 4, כלומר -0.2x = -2, x=10. לכן 10 ליטר מכל תמיסה.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "מערבבים תמיסה שריכוז המלח בה 10% עם תמיסה שריכוז המלח בה 30%. רוצים לקבל 20 ליטר בריכוז של 20%. כמה ליטרים מכל תמיסה יש לערבב?",
      "explanation": "ריכוז היעד, 20%, נמצא בדיוק באמצע בין 10% ל־30%. מערבבים נפחים שווים כדי לקבל את הממוצע הזה. מחלקים 20 ליטר לשני חלקים שווים ומקבלים 10 ליטרים מכל תמיסה."
    }
  },
  {
    "id": "q_quant_033",
    "before": {
      "questionText": "מה גדול יותר: √2 + √3 או √5?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "√5 גדול יותר",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "√2 + √3 גדול יותר",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "הם שווים",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "תלוי בהקשר",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "נרבע את שני הצדדים (שניהם חיוביים): (√2+√3)² = 2+2√6+3 = 5+2√6. ו-(√5)² = 5. מכיוון ש-2√6 > 0, ברור ש-5+2√6 > 5. לכן √2+√3 > √5.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "שני הביטויים חיוביים, ולכן אפשר להשוות את ריבועיהם. ריבועו של סכום השורשים הוא 5 + 2√6, ואילו הריבוע של √5 הוא 5. התוספת חיובית, ולכן סכום השורשים גדול יותר."
    }
  },
  {
    "id": "q_quant_037",
    "before": {
      "questionText": "גיל אמא הוא פי 3 מגיל בתה. בעוד 10 שנים גיל אמא יהיה פי 2 מגיל הבת. כמה שנים הבת כיום?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "5",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "8",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "10",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "12",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "נסמן גיל הבת = x, גיל אמא = 3x. בעוד 10 שנים: 3x+10 = 2(x+10). פתרון: 3x+10=2x+20, x=10.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "גיל האם הוא פי 3 מגיל בתה. בעוד 10 שנים גיל האם יהיה פי 2 מגיל הבת. בת כמה הבת כיום?",
      "explanation": "נסמן גיל הבת = x, גיל האם = 3x. בעוד 10 שנים: 3x+10 = 2(x+10). פתרון: 3x+10=2x+20, x=10."
    }
  },
  {
    "id": "q_quant_054",
    "before": {
      "questionText": "מה הוא המספר הגדול ביותר ש-12, 18 ו-24 מתחלקים בו?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "3",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "4",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "6",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "12",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "המחלק המשותף הגדול (מ\"מ) של 12, 18, 24. פירוק: 12=2²×3, 18=2×3², 24=2³×3. מ\"מ: 2×3=6.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "מהו המספר הגדול ביותר ש-12, 18 ו-24 מתחלקים בו?",
      "explanation": "המספר 6 מחלק את 12, את 18 ואת 24 ללא שארית. כל מחלק משותף של 12 ו־18 מחלק גם את ההפרש ביניהם, שהוא 6. לכן לא ייתכן מחלק משותף גדול מ־6."
    }
  },
  {
    "id": "q_quant_062",
    "before": {
      "questionText": "כדור נזרק למעלה בגובה h(t) = 20t - 5t² מטרים. מה הגובה המקסימלי?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "15 מטר",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "20 מטר",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "25 מטר",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "40 מטר",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "נגזרת: h'(t) = 20 - 10t = 0 → t=2. גובה מקסימלי: h(2)=20(2)-5(4)=40-20=20 מטר.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "כדור נזרק כלפי מעלה. גובהו במטרים כעבור t שניות נתון בנוסחה h(t) = 20t − 5t². מהו הגובה המרבי שאליו יגיע?",
      "explanation": "אפשר לפתור בלי נגזרת: משלימים ריבוע ומקבלים h(t) = 20 − 5(t − 2)². הריבוע תמיד גדול או שווה לאפס, לכן הגובה לא יכול לעבור 20 מטר. כאשר t = 2, הריבוע מתאפס והגובה מגיע ל־20 מטר."
    }
  },
  {
    "id": "q_quant_065",
    "before": {
      "questionText": "גיל אמא הוא פי 3 מגיל בתה. בעוד 10 שנים גיל אמא יהיה פי 2 מגיל הבת. כמה שנים הבת כיום?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "5",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "8",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "10",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "12",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "נסמן גיל הבת = x, גיל אמא = 3x. בעוד 10 שנים: 3x+10 = 2(x+10). פתרון: 3x+10=2x+20, x=10.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "גיל האם הוא פי 3 מגיל בתה. בעוד 10 שנים גיל האם יהיה פי 2 מגיל הבת. בת כמה הבת כיום?",
      "explanation": "נסמן גיל הבת = x, גיל האם = 3x. בעוד 10 שנים: 3x+10 = 2(x+10). פתרון: 3x+10=2x+20, x=10."
    }
  },
  {
    "id": "q_quant_076",
    "before": {
      "questionText": "שלושה צינורות ממלאים בריכה. A ב-3 שעות, B ב-4 שעות, C (ניקוז) ב-6 שעות. כמה זמן ייקח לשלושתם יחד?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "2 שעות ו-24 דקות",
          "isCorrect": true
        },
        {
          "id": "b",
          "text": "שעה ו-12 דקות",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "3 שעות",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "4 שעות",
          "isCorrect": false
        }
      ],
      "correctAnswer": "a",
      "explanation": "1/3+1/4-1/6 = 4/12+3/12-2/12 = 5/12 לשעה. זמן = 12/5 = 2.4 שעות = 2 שעות 24 דקות.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "צינור A ממלא בריכה ריקה ב-3 שעות וצינור B ממלא אותה ב-4 שעות. צינור C מרוקן בריכה מלאה ב-6 שעות. שלושתם פועלים יחד בקצבים קבועים. תוך כמה זמן תתמלא בריכה ריקה?"
    }
  },
  {
    "id": "q_quant_082",
    "before": {
      "questionText": "מה הוא המספר הגדול ביותר ש-12, 18 ו-24 מתחלקים בו?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "3",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "4",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "6",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "12",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "המחלק המשותף הגדול (מ\"מ) של 12, 18, 24. פירוק: 12=2²×3, 18=2×3², 24=2³×3. מ\"מ: 2×3=6.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "מהו המספר הגדול ביותר ש-12, 18 ו-24 מתחלקים בו?",
      "explanation": "המספר 6 מחלק את 12, את 18 ואת 24 ללא שארית. כל מחלק משותף של 12 ו־18 מחלק גם את ההפרש ביניהם, שהוא 6. לכן לא ייתכן מחלק משותף גדול מ־6."
    }
  },
  {
    "id": "q_quant_087",
    "before": {
      "questionText": "כמה הם 2/5 מ-3/4?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "5/9",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "3/10",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "2/9",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "8/15",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "(2/5)×(3/4) = 6/20 = 3/10.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "multiple_choice",
      "topicId": "topic_quantitative",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "כמה הם שתי חמישיות משלושה רבעים?",
      "explanation": "כדי למצוא חלק מתוך כמות מכפילים את השברים. מכפילים את המונים ומקבלים 6, ואת המכנים ומקבלים 20. מצמצמים את השבר 6/20 ומקבלים 3/10."
    }
  },
  {
    "id": "q_verbal_021",
    "before": {
      "questionText": "מה ניתן להסיק מהקטע על מקום האדם בעולם?",
      "readingPassage": "מדענים מעריכים כי הקוסמוס מכיל יותר מ-2 טריליון גלקסיות, כל אחת עם מאות מיליארדי כוכבים. השמש שלנו היא כוכב ממוצע בגלקסייה הכלה כ-400 מיליארד כוכבים אחרים. כדור הארץ מקיף את השמש מאז כ-4.5 מיליארד שנה, והחיים עליו החלו לפני כ-3.5 מיליארד שנה. בסולם הקוסמי, האדם הוא תופעה צעירה ביקום עצום.",
      "options": [
        {
          "id": "a",
          "text": "האדם הוא מרכז היקום",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "האדם קיים זמן קצר ביחס ליקום",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "הגלקסיות כוכבים בודדים",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "כדור הארץ הוא כוכב ממוצע",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "הקטע מדגיש שהאדם הוא \"תופעה צעירה ביקום עצום\" — קיים זמן קצר ביחס לגיל היקום.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "reading_comprehension",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "readingPassage": "היקום כולל גלקסיות רבות, השונות זו מזו בגודלן ובמספר הכוכבים שבהן. השמש שלנו היא כוכב בגלקסיית שביל החלב, וכדור הארץ מקיף אותה. כדור הארץ והחיים עליו קדמו לאדם במשך זמן רב מאוד. בסולם הקוסמי, האדם הוא תופעה צעירה ביקום עצום.",
      "options": [
        {
          "id": "a",
          "text": "האדם הופיע לפני היווצרות כדור הארץ",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "האדם קיים זמן קצר ביחס לגיל היקום",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "האדם הופיע עם הכוכבים הראשונים",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "האדם קיים מאז היווצרות השמש",
          "isCorrect": false
        }
      ]
    }
  },
  {
    "id": "q_verbal_022",
    "before": {
      "questionText": "מה המשמעות של המילה \"פרגמטי\"?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "עיוני ופילוסופי",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "מעשי ומתמקד בתוצאות",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "נחרץ וחד משמעי",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "עדין ורגיש",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "\"פרגמטי\" (מן המושג פרגמטיזם) = מעשי, ממוקד בתוצאות ולא בעקרונות תאורטיים.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "explanation": "אדם פרגמטי שוקל מה אפשר לבצע בפועל ובאיזו דרך יגיע לתוצאה הרצויה. למשל, הוא עשוי לבחור פתרון פשוט שאפשר ליישם מיד."
    }
  },
  {
    "id": "q_verbal_025",
    "before": {
      "questionText": "מה המשמעות של הביטוי \"לגעת בנקודה הרגישה\"?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "לכאוב פיזית",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "לפגוע בנושא שמציק לאדם",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "לגעת בנשיא",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "לשים אצבע על הבעיה הטכנית",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "\"לגעת בנקודה הרגישה\" = להזכיר או לאמר משהו שפוגע ישירות בחולשה או בכאב של אדם.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "options": [
        {
          "id": "a",
          "text": "לכאוב פיזית",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "להעלות נושא כאוב לאדם",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "להחמיא לאדם",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "לשים אצבע על הבעיה הטכנית",
          "isCorrect": false
        }
      ],
      "explanation": "נקודה רגישה היא נושא שמעורר אצל אדם קושי או כאב רגשי. לגעת בנקודה זו פירושו להעלות את הנושא בשיחה."
    }
  },
  {
    "id": "q_verbal_033",
    "before": {
      "questionText": "מה מסקנת הכותב בקטע?",
      "readingPassage": "הטלוויזיה, שנחשבה בעשורים הראשונים למהפכה תרבותית, הפכה עם השנים לאמצעי לפנאי פסיבי. מחקרים מראים שצפייה ממוצעת של 4 שעות ביום מפחיתה את יכולת הריכוז ואת פעילות המוח היצירתי. עם זאת, תכנים איכותיים כדוקומנטרים ולימודי שפות יכולים להפוך את הצפייה לפעילות מועילה. המפתח הוא בחירה מודעת.",
      "options": [
        {
          "id": "a",
          "text": "יש להימנע מטלוויזיה",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "כל צפייה מזיקה לאינטליגנציה",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "בחירה מושכלת של תכנים הופכת את הצפייה לחיובית",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "טלוויזיה הייתה מהפכה תרבותית",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "הקטע מסיים: \"המפתח הוא בחירה מודעת\" — הכותב לא מתנגד לטלוויזיה אלא לצפייה לא מודעת.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "reading_comprehension",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "readingPassage": "הטלוויזיה, שנחשבה בעשורים הראשונים למהפכה תרבותית, משמשת גם לפנאי פסיבי. צפייה ממושכת ללא בחירה בתכנים עלולה לבוא על חשבון פעילויות אחרות. עם זאת, תכנים איכותיים, כגון סרטים תיעודיים ותוכניות ללימוד שפות, יכולים להפוך את הצפייה לפעילות מועילה. המפתח הוא בחירה מודעת."
    }
  },
  {
    "id": "q_verbal_037",
    "before": {
      "questionText": "מה המשמעות של הפועל \"להתחמק\"?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "להתחבא במקום",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "להתמחות בתחום",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "להימנע מהתחייבות בתחכום",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "לברוח בפחד",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "\"להתחמק\" = לסרב לשאלה, בקשה או חובה בדרך עקיפה ומתוחכמת, לא ישירה.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "כאשר אדם מתחמק ממתן תשובה לשאלה ישירה, מה הוא עושה?",
      "options": [
        {
          "id": "a",
          "text": "משיב מיד ובפירוט",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "מבקש דוגמה כדי להבין את השאלה",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "נמנע מלהשיב ישירות",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "מודה בגלוי שאין לו תשובה",
          "isCorrect": false
        }
      ],
      "explanation": "אדם שמתחמק עשוי להשיב על נושא אחר או לדחות את המענה. במקרה הזה הוא נמנע מלהשיב ישירות למה שנשאל."
    }
  },
  {
    "id": "q_verbal_040",
    "before": {
      "questionText": "מה ההפך של המילה \"נגיש\"?",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "אסיר",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "מקובל",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "בלתי נגיש",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "ידוע",
          "isCorrect": false
        }
      ],
      "correctAnswer": "c",
      "explanation": "\"נגיש\" = accessible — ניתן לגשת אליו. ההפך \"בלתי נגיש\" — לא ניתן להגיע.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "verbal",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "מהו הניגוד ל״נגיש״ במשפט ״המעיין נגיש למטיילים בזכות השביל המוביל אליו״?",
      "options": [
        {
          "id": "a",
          "text": "זמין",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "מקובל",
          "isCorrect": false
        },
        {
          "id": "c",
          "text": "בלתי נגיש",
          "isCorrect": true
        },
        {
          "id": "d",
          "text": "ידוע",
          "isCorrect": false
        }
      ],
      "explanation": "מעיין נגיש הוא מעיין שאפשר להגיע אליו. כשהדרך חסומה וההגעה אינה אפשרית, הוא בלתי נגיש. אין לכך קשר למידת פרסומו של המקום."
    }
  },
  {
    "id": "q_verbal_083",
    "before": {
      "questionText": "השלימו: למרות שהמשימה נראתה _____, לאחר פירוק לשלבים היא הפכה ל_____.",
      "readingPassage": null,
      "options": [
        {
          "id": "a",
          "text": "פשוטה / מסובכת",
          "isCorrect": false
        },
        {
          "id": "b",
          "text": "מאיימת / אפשרית",
          "isCorrect": true
        },
        {
          "id": "c",
          "text": "מהירה / ארוכה",
          "isCorrect": false
        },
        {
          "id": "d",
          "text": "מיותרת / חשובה",
          "isCorrect": false
        }
      ],
      "correctAnswer": "b",
      "explanation": "המילה \"למרות\" יוצרת ניגוד: המשימה נראתה קשה או מאיימת, אך אחרי פירוק לשלבים נעשתה אפשרית.",
      "mediaUrl": null,
      "mediaType": null,
      "questionType": "fill_in_the_blank",
      "topicId": "topic_verbal",
      "explanationImageUrl": null
    },
    "after": {
      "questionText": "לפני תחילת העבודה חששה נועה שהמשימה גדולה מכפי יכולתה. השלימו בהתאם להקשר. בתחילה נראתה לה המשימה _____, ואחרי שחילקה אותה לצעדים קטנים הבינה שהשלמתה _____.",
      "explanation": "החשש של נועה מסביר מדוע המשימה נראתה לה מאיימת. חלוקתה לצעדים קטנים שינתה את הערכתה, וכעת השלמתה נראית אפשרית."
    }
  }
];

function canonical(value: unknown): unknown {
  if (value == null) return null;
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  return Object.fromEntries(Object.keys(record).sort().filter(key => record[key] != null).map(key => [key, canonical(record[key])]));
}

export function applyEditorialQuestionOverride(question: Question): Question {
  const edit = EDITORIAL_QUESTION_OVERRIDES.find(item => item.id === question.id);
  if (!edit) return question;
  const current = question as unknown as Record<string, unknown>;
  if (!Object.entries(edit.before).every(([key, value]) => JSON.stringify(canonical(current[key])) === JSON.stringify(canonical(value)))) return question;
  return { ...question, ...edit.after } as Question;
}
