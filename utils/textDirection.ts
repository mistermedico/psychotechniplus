// A Hebrew sentence remains RTL even when its formula has more Latin letters.
// Numerals and punctuation alone must keep their mathematical LTR order.
const HEBREW_RE = /[\u05D0-\u05EA\u05EF-\u05F2\uFB1D-\uFB4F]/;
const LTR_RUN_RE = /[-+−√([{]*[A-Za-z0-9][A-Za-z0-9²³⁰¹⁴⁵⁶⁷⁸⁹₀-₉ \t.,:+\-−×÷*/=<>≤≥%()[\]{}|^_?√→←↔]*/g;

export function detectDir(text: string): 'rtl' | 'ltr' {
  if (!text.trim()) return 'rtl';
  return HEBREW_RE.test(text) ? 'rtl' : 'ltr';
}

export function questionTextStyle(text: string): { textAlign: 'right' | 'left'; writingDirection: 'rtl' | 'ltr' } {
  return { textAlign: textAlign(text), writingDirection: detectDir(text) };
}

/** Display-only: keep Latin/formula/sequence runs in Hebrew prose in source order.
 * Do not apply this to stored content or editable TextInput values. Unicode
 * isolates work in both native Text and web, including noncommutative equations.
 */
export function formatQuestionText(text: string): string {
  if (!HEBREW_RE.test(text) || /[\u2066-\u2069]/.test(text)) return text;
  return text.replace(LTR_RUN_RE, (run, offset: number) => {
    // In מ-350 the hyphen attaches the Hebrew prefix. In מ- -350 the
    // second hyphen is the sign. Sentence punctuation belongs to the RTL run.
    const joiner = run.startsWith('-') && offset > 0 && HEBREW_RE.test(text[offset - 1]) ? '-' : '';
    let content = run.slice(joiner.length).replace(/[\s.,:;]+$/, '');
    // Keep formula placeholders such as "= ?" and "1, 2, ?" in the formula.
    if (content.endsWith('?') && !/[=,+×÷\/:−\-]\s*\?$/.test(content)) {
      content = content.slice(0, -1).trimEnd();
    }
    return `${joiner}\u2066${content}\u2069${run.slice(joiner.length + content.length)}`;
  });
}

/** An answer embedded after a Hebrew label gets its own direction boundary. */
export function isolateInlineText(text: string): string {
  return `${detectDir(text) === 'rtl' ? '\u2067' : '\u2066'}${formatQuestionText(text)}\u2069`;
}

export function textAlign(text: string): 'right' | 'left' {
  return detectDir(text) === 'rtl' ? 'right' : 'left';
}
