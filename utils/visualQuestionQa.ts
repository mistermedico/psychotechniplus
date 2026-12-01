import type { Question } from '../data/types';

// Increment when the review procedure or the shared renderer changes in a way
// that makes an earlier human review insufficient. This is not a WCAG certificate.
export const VISUAL_QA_VERSION = 1;
export const VISUAL_QA_WIDTHS = [320, 360, 390, 430] as const;
export const VISUAL_QA_CHECKS = [
  { id: 'bounds', label: 'האיור וכל החלופות שלמים: אין חיתוך, עיוות או הסתרת פרטים.' },
  { id: 'legibility', label: 'הפרטים וההבדלים קריאים בכל ארבע התצוגות, גם עם טקסט מוגדל.' },
  { id: 'rtl', label: 'העברית וכותרות האפשרויות מסודרות נכון; האיורים, החצים והסיבובים לא שוקפו.' },
  { id: 'zoom', label: 'בדקתי הגדלה, הזזה, איפוס וסגירה לכל איור; פתיחת ההגדלה אינה בוחרת תשובה.' },
  { id: 'distinct', label: 'לכל חלופה משמעות חזותית שונה וברורה; ההבחנה אינה נשענת רק על צבע.' },
  { id: 'accessibility', label: 'בדקתי את שמות הפקדים ואת סדר המיקוד. התיאורים אינם חושפים את הפתרון, וכל מידע שאינו מיומנות חזותית עצמה זמין גם בטקסט.' },
] as const;
export type VisualQaCheck = typeof VISUAL_QA_CHECKS[number]['id'];
export type VisualQaQuestion = Pick<Question, 'questionText' | 'questionType' | 'topicId' | 'mediaUrl' | 'mediaType' | 'options'> & Partial<Question>;
export interface VisualQaRecord {
  version: number;
  questionId: string;
  fingerprint: string;
  status: 'passed' | 'needs_review';
  reviewedAt: string;
  reviewerId: string;
  platform: string;
  widths: number[];
  /** Widths whose 200% text preview was rendered and loaded before attestation.
   * Absent on historical records: absence must not be presented as evidence. */
  largeTextWidths?: number[];
  checks: Record<VisualQaCheck, boolean>;
  assetDigests: VisualQaAssetDigest[];
}
export interface VisualQaAssetDigest { key: string; sourceHash: string; sha256: string; bytes: number; mime: string }

export function visualImageSources(q: VisualQaQuestion): Array<{ key: string; uri: string }> {
  return [
    ...(q.mediaUrl && q.mediaType === 'image' ? [{ key: 'question', uri: q.mediaUrl }] : []),
    ...q.options.filter(o => o.imageUrl).map(o => ({ key: `option:${o.id}`, uri: o.imageUrl! })),
    ...(q.explanationImageUrl ? [{ key: 'explanation', uri: q.explanationImageUrl }] : []),
  ];
}
export function remoteVisualImageSources(q: VisualQaQuestion): Array<{ key: string; uri: string }> {
  return visualImageSources(q).filter(source => !/^data:image\//i.test(source.uri));
}

export function emptyVisualQaChecks(): Record<VisualQaCheck, boolean> {
  return { bounds: false, legibility: false, rtl: false, zoom: false, distinct: false, accessibility: false };
}

export function hasLargeTextReviewWidths(widths: readonly number[] | undefined): boolean {
  return Array.isArray(widths) && VISUAL_QA_WIDTHS.every(width => widths.includes(width));
}

export function requiresVisualQa(q: VisualQaQuestion): boolean {
  return q.questionType === 'shapes' || q.topicId === 'topic_spatial'
    || (!!q.mediaUrl && q.mediaType === 'image') || !!q.explanationImageUrl || q.options.some(o => !!o.imageUrl);
}

export function needsVisualQaForUpdate(previous: Question, next: Question): boolean {
  return next.validationStatus === 'validated' && requiresVisualQa(next)
    && (previous.validationStatus !== 'validated' || visualQuestionFingerprint(previous) !== visualQuestionFingerprint(next));
}

// Portable SHA-256: synchronous on native and web, without a Node crypto or
// browser-only WebCrypto dependency. Review hashes are not authorization tokens.
export function visualQaSha256(value: string): string {
  const bytes: number[] = [];
  for (const character of value) {
    const raw = character.codePointAt(0)!;
    const cp = raw >= 0xd800 && raw <= 0xdfff ? 0xfffd : raw;
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return visualQaHashBytes(bytes);
}

export function visualQaHashBytes(value: Uint8Array | number[]): string {
  const bytes = Array.from(value);
  const bitLength = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const high = Math.floor(bitLength / 0x100000000);
  const low = bitLength >>> 0;
  for (let shift = 24; shift >= 0; shift -= 8) bytes.push((high >>> shift) & 255);
  for (let shift = 24; shift >= 0; shift -= 8) bytes.push((low >>> shift) & 255);
  const hash = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const constants = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const rotate = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < bytes.length; offset += 64) {
    const w = new Array<number>(64);
    for (let i = 0; i < 16; i += 1) w[i] = ((bytes[offset + i * 4] << 24) | (bytes[offset + i * 4 + 1] << 16) | (bytes[offset + i * 4 + 2] << 8) | bytes[offset + i * 4 + 3]) >>> 0;
    for (let i = 16; i < 64; i += 1) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = (w[i - 16] + (rotate(a, 7) ^ rotate(a, 18) ^ (a >>> 3)) + w[i - 7] + (rotate(b, 17) ^ rotate(b, 19) ^ (b >>> 10))) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i += 1) {
      const t1 = (h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + constants[i] + w[i]) >>> 0;
      const t2 = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { hash[i] = (hash[i] + v) >>> 0; });
  }
  return hash.map(v => v.toString(16).padStart(8, '0')).join('');
}

// The caller passes the effective question produced by ensureSpatialVisualAssets.
// Status and pool flags are excluded: completing QA does not approve publication.
export function visualQuestionFingerprint(q: VisualQaQuestion): string {
  return visualQaSha256(JSON.stringify([
    VISUAL_QA_VERSION, q.questionText.trim(), q.questionType, q.topicId,
    q.subtopicId ?? '', q.targetIds ?? [], q.readingPassage?.trim() ?? '',
    q.mediaUrl ?? '', q.mediaType ?? '', q.explanationImageUrl ?? '',
    q.options.map(o => [o.id, o.text ?? '', o.imageUrl ?? '', o.isCorrect]),
    q.correctAnswer ?? '', q.explanation?.trim() ?? '', q.difficulty,
  ]));
}

export function auditVisualQuestion(q: VisualQaQuestion): string[] {
  if (!requiresVisualQa(q)) return [];
  const issues: string[] = [];
  const spatial = q.questionType === 'shapes' || q.topicId === 'topic_spatial';
  if (spatial && (!q.mediaUrl || q.mediaType !== 'image')) issues.push('חסר איור מרכזי תקין לשאלה החזותית.');
  if (spatial && q.options.some(o => !o.imageUrl)) issues.push('חסר איור באחת מחלופות התשובה.');
  const optionUris = q.options.filter(o => o.imageUrl).map(o => o.imageUrl!.trim());
  if (new Set(optionUris).size !== optionUris.length) issues.push('לשתי חלופות לפחות יש אותו קובץ איור.');
  const uris = [q.mediaUrl, q.explanationImageUrl, ...optionUris].filter(Boolean) as string[];
  if (uris.some(uri => !/^(https?:\/\/|data:image\/|\/)/i.test(uri.trim()))) issues.push('אחד מקישורי האיורים אינו כתובת תמונה נתמכת.');
  return issues;
}

export function isVisualQaCurrent(q: VisualQaQuestion, record: VisualQaRecord | null | undefined): boolean {
  return !!record && record.version === VISUAL_QA_VERSION && record.status === 'passed'
    && record.questionId === q.id && record.fingerprint === visualQuestionFingerprint(q)
    && typeof record.reviewerId === 'string' && !!record.reviewerId
    && typeof record.reviewedAt === 'string' && Number.isFinite(Date.parse(record.reviewedAt))
    && Array.isArray(record.widths) && VISUAL_QA_WIDTHS.every(width => record.widths.includes(width))
    && (record.largeTextWidths === undefined || hasLargeTextReviewWidths(record.largeTextWidths))
    && VISUAL_QA_CHECKS.every(check => record.checks?.[check.id] === true)
    && hasVisualAssetDigests(q, record.assetDigests)
    && auditVisualQuestion(q).length === 0;
}

export function hasVisualAssetDigests(q: VisualQaQuestion, digests: VisualQaAssetDigest[] | undefined): boolean {
  const sources = remoteVisualImageSources(q);
  return Array.isArray(digests) && digests.length === sources.length && sources.every(source => {
    const digest = digests.find(item => item?.key === source.key);
    return !!digest && digest.sourceHash === visualQaSha256(source.uri)
      && /^[a-f0-9]{64}$/.test(digest.sha256) && Number.isInteger(digest.bytes) && digest.bytes > 0
      && typeof digest.mime === 'string' && /^image\//.test(digest.mime);
  });
}

export function visualAssetDigestsMatch(expected: VisualQaAssetDigest[], actual: VisualQaAssetDigest[]): boolean {
  return expected.length === actual.length && expected.every(a => actual.some(b => (
    a.key === b.key && a.sourceHash === b.sourceHash && a.sha256 === b.sha256 && a.bytes === b.bytes && a.mime === b.mime
  )));
}

export function visualApprovalIssues(q: VisualQaQuestion, record?: VisualQaRecord | null): string[] {
  if (!requiresVisualQa(q)) return [];
  const issues = auditVisualQuestion(q);
  if (!isVisualQaCurrent(q, record)) issues.push('נדרשת בקרת איורים לגרסה הנוכחית. פתח את התצוגה המקדימה, בדוק את ארבעת רוחבי המובייל ושמור את הבדיקה.');
  return issues;
}
