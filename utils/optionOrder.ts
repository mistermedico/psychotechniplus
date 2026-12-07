const ORDINAL_LABEL_RE = /^(אפשרות|צורה)\s*([A-Da-d1-4]|[אבגד]['׳]?)$/;

/**
 * True when every option is labelled only by its position ("צורה א׳", "אפשרות 2"...).
 * Such options must keep their stored order: shuffling them shows "א׳, ג׳, ב׳, ד׳",
 * and the explanation refers to the options by these labels. The correct answer's
 * position is already randomized when these questions are created.
 */
export function hasOrdinalOptionLabels(options: { text?: string | null }[]): boolean {
  return options.length > 0 && options.every(o => ORDINAL_LABEL_RE.test(String(o.text ?? '').trim()));
}

// A reference such as "התשובה היא ג" still points to the authored order even
// when the options themselves contain normal prose rather than ordinal labels.
export function referencesOptionPosition(explanation: string): boolean {
  return /(?:תשובה|אפשרות|חלופה|צורה|מסיח)\s+(?:(?:היא|הינה|מספר)\s+)?[אבגד](?=['׳״".,;:\s)]|$)|(?:תשובה|אפשרות|צורה)\s*[1-4](?:\D|$)|(?:התשובה|האפשרות|החלופה)\s+(?:הראשונה|השנייה|השלישית|הרביעית)|\([אבגד]\)|(?:^|[.;]\s*)[אבגד]['׳]?\s+(?:סותרת|מציגה|מייחסת|קובעת|שוללת|מתארת|מניחה)/u.test(explanation);
}

export function shuffleOptionsSafely<T extends { text?: string | null }>(options: T[], shuffle: (arr: T[]) => T[], explanation = ''): T[] {
  return hasOrdinalOptionLabels(options) || referencesOptionPosition(explanation) ? options : shuffle(options);
}
