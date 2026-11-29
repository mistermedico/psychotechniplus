export interface VisualSize { width: number; height: number }
export type VisualLoadStatus = 'loading' | 'loaded' | 'error';

export function isSvgDataUri(uri?: string | null): boolean {
  return !!uri && /^data:image\/svg\+xml(?:;|,)/i.test(uri);
}

/** Decode only the data, never derive a screen-reader label from SVG contents. */
export function svgXmlFromUri(uri?: string | null): string | null {
  if (!isSvgDataUri(uri)) return null;
  const separator = uri!.indexOf(',');
  const payload = uri!.slice(separator + 1);
  if (!payload) return null;
  try {
    let xml: string;
    if (/;base64/i.test(uri!.slice(0, separator))) {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
      let bytes = '';
      let buffer = 0;
      let bits = 0;
      for (const char of payload.replace(/\s/g, '')) {
        if (char === '=') break;
        const value = alphabet.indexOf(char);
        if (value < 0) return null;
        buffer = (buffer << 6) | value;
        bits += 6;
        if (bits >= 8) {
          bits -= 8;
          bytes += `%${((buffer >> bits) & 255).toString(16).padStart(2, '0')}`;
        }
      }
      xml = decodeURIComponent(bytes);
    } else {
      try {
        xml = decodeURIComponent(payload);
      } catch {
        // Existing imports sometimes use literal SVG markup with percentages.
        // Accept that complete raw markup, but never turn broken encoded data
        // (such as "%3Csvg%bad") into a seemingly loaded image.
        if (!/^\s*(?:<\?xml[^>]*>\s*)?<svg\b/i.test(payload) || !/<\/svg\s*>\s*$/i.test(payload)) return null;
        xml = payload;
      }
    }
    return /<svg(?:\s|>)/i.test(xml) && /<\/svg\s*>/i.test(xml) ? xml : null;
  } catch {
    return null;
  }
}

export function validVisualSize(size?: VisualSize | null): size is VisualSize {
  return !!size && Number.isFinite(size.width) && Number.isFinite(size.height)
    && size.width > 0 && size.height > 0;
}

export function svgIntrinsicSize(xml?: string | null): VisualSize | null {
  const root = xml?.match(/<svg\b[^>]*>/i)?.[0];
  if (!root) return null;
  const viewBox = root.match(/\bviewBox\s*=\s*["']([^"']+)["']/i)?.[1]
    .trim().split(/[\s,]+/).map(Number);
  if (viewBox?.length === 4 && viewBox.every(Number.isFinite)) {
    const size = { width: viewBox[2], height: viewBox[3] };
    if (validVisualSize(size)) return size;
  }
  const attribute = (name: string) => {
    const value = root.match(new RegExp(`\\b${name}\\s*=\\s*["']([0-9.]+)(?:px)?["']`, 'i'))?.[1];
    return value ? Number(value) : NaN;
  };
  const size = { width: attribute('width'), height: attribute('height') };
  return validVisualSize(size) ? size : null;
}

/** The explicit label on the enclosing image is the sole accessible image name. */
export function withoutEmbeddedSvgAccessibility(xml: string): string {
  return xml
    .replace(/<(title|desc)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/\s(?:aria-[\w-]+|role|tabindex)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
}

/** A width/height-only SVG needs a viewBox before its viewport can be resized.
 * Otherwise changing width to 100% crops coordinates instead of scaling them. */
export function normalizeSvgViewport(xml: string): string {
  const size = svgIntrinsicSize(xml);
  return xml.replace(/<svg\b[^>]*>/i, root => {
    let normalized = root;
    const box = root.match(/\bviewBox\s*=\s*["']([^"']+)["']/i)?.[1].trim().split(/[\s,]+/).map(Number);
    const validBox = box?.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0;
    if (!validBox && size) {
      normalized = normalized.replace(/\sviewBox\s*=\s*(?:"[^"]*"|'[^']*')/i, '');
      normalized = normalized.replace(/\s*\/?\s*>$/, ` viewBox="0 0 ${size.width} ${size.height}">`);
    }
    // Root CSS dimensions can override the SVG width/height props on web.
    // Keep styles that affect the drawing itself (e.g. fill and stroke).
    return normalized.replace(/\sstyle\s*=\s*(["'])(.*?)\1/i, (_attribute, quote: string, style: string) => {
      const drawingStyles = style.split(';').filter(declaration => !/^\s*(?:width|height|min-width|max-width|min-height|max-height)\s*:/i.test(declaration)).join(';');
      return drawingStyles.trim() ? ` style=${quote}${drawingStyles}${quote}` : '';
    });
  });
}

export function containedVisualSize(image: VisualSize, viewport: VisualSize): VisualSize {
  if (!validVisualSize(image) || !validVisualSize(viewport)) return { width: 1, height: 1 };
  const scale = Math.min(viewport.width / image.width, viewport.height / image.height);
  return { width: image.width * scale, height: image.height * scale };
}

export function imageFrameHeight(width: number, intrinsic: VisualSize | null, variant: 'question' | 'option' | 'explanation'): number {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 280;
  // Option frames have equal dimensions: the correct choice must not gain a size cue.
  if (variant === 'option') return Math.min(240, Math.max(132, safeWidth * 0.8));
  const ratio = validVisualSize(intrinsic) ? intrinsic.width / intrinsic.height : 1.4;
  return Math.min(520, Math.max(160, safeWidth / ratio));
}

export function clampPan(value: number, content: number, viewport: number): number {
  return Math.max(0, Math.min(Number.isFinite(value) ? value : 0, Math.max(0, content - viewport)));
}

export function zoomAroundCenter(offset: number, oldContent: number, newContent: number, viewport: number): number {
  const ratio = oldContent > 0 ? (offset + viewport / 2) / oldContent : 0.5;
  return clampPan(ratio * newContent - viewport / 2, newContent, viewport);
}
