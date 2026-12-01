/** Preview controls are local to the administrator; they never write settings. */
export const VISUAL_PREVIEW_TEXT_SCALES = [1, 1.5, 2] as const;
export type VisualPreviewTextScale = typeof VISUAL_PREVIEW_TEXT_SCALES[number];

export function visualPreviewTextStyle(fontSize: number, lineHeight: number, scale: VisualPreviewTextScale) {
  // Leave the production renderer's original typography unchanged at 100%.
  return scale === 1 ? undefined : { fontSize: fontSize * scale, lineHeight: lineHeight * scale };
}

export function visualOptionLayout(cardWidth: number, compact: boolean): { singleColumn: boolean; cellWidth: number } {
  const width = Number.isFinite(cardWidth) && cardWidth > 0 ? cardWidth : 288;
  const twoColumnWidth = (width - 8) / 2;
  // This is the outer card width: padding and borders leave about 280px for
  // an illustration. At 390px, two 175px cards made paired views unreadable.
  const singleColumn = compact || twoColumnWidth < 300;
  return { singleColumn, cellWidth: singleColumn ? width : twoColumnWidth };
}
