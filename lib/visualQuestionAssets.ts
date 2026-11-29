import type { Question } from '../data/types';
import { remoteVisualImageSources, visualQaHashBytes, visualQaSha256 } from '../utils/visualQuestionQa';
import type { VisualQaAssetDigest } from '../utils/visualQuestionQa';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_QUESTION_BYTES = 12 * 1024 * 1024;
const MAX_IMAGE_COUNT = 8;
const FETCH_TIMEOUT_MS = 10000;
type Asset = { dataUri: string; bytes: number; mime: string; sha256: string };

function base64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const chunks: string[] = [];
  let chunk = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    chunk += alphabet[a >> 2] + alphabet[((a & 3) << 4) | ((b ?? 0) >> 4)]
      + (i + 1 < bytes.length ? alphabet[((b & 15) << 2) | ((c ?? 0) >> 6)] : '=')
      + (i + 2 < bytes.length ? alphabet[c & 63] : '=');
    if (chunk.length >= 8192) { chunks.push(chunk); chunk = ''; }
  }
  chunks.push(chunk);
  return chunks.join('');
}

async function fetchAsset(uri: string): Promise<Asset> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error('טעינת איור לבקרה ארכה זמן רב מדי. נסה שוב או העלה את הקובץ מחדש.')); }, FETCH_TIMEOUT_MS);
  });
  const work = async (): Promise<Asset> => {
    const response = await fetch(uri, { signal: controller.signal, credentials: 'omit', cache: 'no-store', headers: { Accept: 'image/*' } });
    if (!response.ok) throw new Error(`לא ניתן לקרוא את קובץ האיור לצורך בקרה (${response.status}). העלה אותו מחדש דרך עורך השאלה.`);
    const mime = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!/^image\/[a-z0-9.+-]+$/.test(mime)) throw new Error('הקישור אינו מחזיר קובץ תמונה מזוהה. העלה את האיור מחדש דרך עורך השאלה.');
    const length = Number(response.headers.get('content-length'));
    if (length > MAX_IMAGE_BYTES) throw new Error('האיור גדול מ־4MB. יש להעלות קובץ קטן יותר לצורך בקרה במובייל.');
    let bytes: Uint8Array;
    const reader = response.body?.getReader?.();
    if (reader) {
      const parts: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        total += part.value.byteLength;
        if (total > MAX_IMAGE_BYTES) { await reader.cancel(); throw new Error('האיור גדול מ־4MB. יש להעלות קובץ קטן יותר.'); }
        parts.push(part.value);
      }
      bytes = new Uint8Array(total);
      let offset = 0;
      for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
    } else {
      // Native fetch may not expose a streaming reader. A declared upper bound
      // is required before allocating a non-streaming response.
      if (!(length > 0)) throw new Error('לא ניתן לבדוק בבטחה את גודל האיור. העלה אותו מחדש דרך עורך השאלה.');
      bytes = new Uint8Array(await response.arrayBuffer());
    }
    if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) throw new Error('קובץ האיור ריק או גדול מדי.');
    const sha256 = visualQaHashBytes(bytes);
    return { dataUri: `data:${mime};base64,${base64(bytes)}`, bytes: bytes.length, mime, sha256 };
  };
  try { return await Promise.race([work(), timeout]); }
  catch (error: any) {
    controller.abort();
    throw new Error(error?.message ?? 'לא ניתן לקרוא את קובץ האיור. ייתכן שהשרת אינו מאפשר בקרה ממקור זה; העלה אותו מחדש דרך עורך השאלה.');
  } finally { if (timer) clearTimeout(timer); }
}

/** The preview renders these exact bytes, preventing a browser cache from
 * showing an older file while the reviewer attests to a newer fetched digest. */
export async function captureVisualQuestionAssets(question: Question): Promise<{ question: Question; digests: VisualQaAssetDigest[] }> {
  const sources = remoteVisualImageSources(question);
  if (sources.length > MAX_IMAGE_COUNT) throw new Error('לשאלה יש יותר משמונה איורים. יש לצמצם את מספר האיורים לפני הבקרה.');
  const byUri = new Map<string, Asset>();
  const uniqueUris = [...new Set(sources.map(source => source.uri))];
  let total = 0;
  // At most two downloads run together, including in the admin mobile app.
  for (let i = 0; i < uniqueUris.length; i += 2) {
    const loaded = await Promise.all(uniqueUris.slice(i, i + 2).map(fetchAsset));
    loaded.forEach((asset, index) => { byUri.set(uniqueUris[i + index], asset); total += asset.bytes; });
    if (total > MAX_QUESTION_BYTES) throw new Error('סך האיורים גדול מ־12MB. יש להקטין את הקבצים לצורך בקרה במובייל.');
  }
  const resolve = (uri: string | undefined) => uri ? byUri.get(uri)?.dataUri ?? uri : undefined;
  return {
    question: {
      ...question,
      mediaUrl: question.mediaType === 'image' ? resolve(question.mediaUrl) : question.mediaUrl,
      explanationImageUrl: resolve(question.explanationImageUrl),
      options: question.options.map(option => ({ ...option, imageUrl: resolve(option.imageUrl) })),
    },
    digests: sources.map(source => {
      const asset = byUri.get(source.uri)!;
      return { key: source.key, sourceHash: visualQaSha256(source.uri), sha256: asset.sha256, bytes: asset.bytes, mime: asset.mime };
    }),
  };
}
