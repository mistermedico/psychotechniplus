import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isSvgDataUri, svgXmlFromUri, svgIntrinsicSize, withoutEmbeddedSvgAccessibility,
  containedVisualSize, imageFrameHeight, clampPan, zoomAroundCenter, normalizeSvgViewport,
} from '../utils/visualMedia.ts';
import { shuffleOptionsSafely } from '../utils/optionOrder.ts';
import { visualOptionLayout, visualPreviewTextStyle } from '../utils/visualPreview.ts';

test('visual options never become smaller when moving from 360 to 390px; two columns need usable width', () => {
  let previousWidth = 0;
  for (const viewport of [320, 360, 390, 430]) {
    const layout = visualOptionLayout(viewport - 32, viewport < 390);
    assert.equal(layout.singleColumn, true);
    assert.ok(layout.cellWidth > previousWidth);
    previousWidth = layout.cellWidth;
  }
  assert.equal(visualOptionLayout(607, false).singleColumn, true);
  const wide = visualOptionLayout(608, false);
  assert.equal(wide.singleColumn, false);
  assert.equal(wide.cellWidth, 300);
});

test('text preview scales type and line spacing together while leaving ordinary rendering intact', () => {
  assert.equal(visualPreviewTextStyle(17, 28, 1), undefined);
  assert.deepEqual(visualPreviewTextStyle(17, 28, 1.5), { fontSize: 25.5, lineHeight: 42 });
  assert.deepEqual(visualPreviewTextStyle(17, 28, 2), { fontSize: 34, lineHeight: 56 });
});

test('Hebrew SVGs retain their visible content with percent and base64 encodings', () => {
  const svg = '<svg viewBox="0 0 600 240"><text>איזה איור משלים את התבנית?</text></svg>';
  for (const uri of [
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
  ]) {
    assert.ok(isSvgDataUri(uri));
    assert.equal(svgXmlFromUri(uri), svg);
    assert.deepEqual(svgIntrinsicSize(svgXmlFromUri(uri)), { width: 600, height: 240 });
  }
  assert.equal(svgXmlFromUri('data:image/svg+xml,%bad'), null);
  assert.equal(svgXmlFromUri('data:image/svg+xml;base64,!bad!'), null);
  assert.equal(svgXmlFromUri('data:image/svg+xml,<svg>'), null);
  assert.equal(svgXmlFromUri('https://example.test/picture.png'), null);
  const raw = '<svg width="100%" height="100%" viewBox="0 0 100 100"><text>50%</text></svg>';
  assert.equal(svgXmlFromUri('data:image/svg+xml;utf8,' + raw), raw);
  assert.equal(svgXmlFromUri('data:image/svg+xml,%3Csvg%bad'), null);
});

test('viewBox controls geometry; percentages and invalid dimensions cannot become sizes', () => {
  assert.deepEqual(svgIntrinsicSize('<svg width="100%" height="100%" viewBox="10,20,500,250"></svg>'), { width: 500, height: 250 });
  assert.deepEqual(svgIntrinsicSize("<svg width='320px' height='180'></svg>"), { width: 320, height: 180 });
  assert.equal(svgIntrinsicSize('<svg width="100%" height="100%"></svg>'), null);
  assert.equal(svgIntrinsicSize('<svg viewBox="0 0 -50 0"></svg>'), null);
});

test('all four corners fit the mobile frame at 320/360/390/430 with tall and wide diagrams', () => {
  for (const screenWidth of [320, 360, 390, 430]) {
    const width = screenWidth - 64;
    for (const source of [{ width: 1200, height: 180 }, { width: 160, height: 1200 }, { width: 400, height: 400 }]) {
      const height = imageFrameHeight(width, source, 'question');
      const fitted = containedVisualSize(source, { width, height });
      assert.ok(fitted.width <= width + 1e-8 && fitted.height <= height + 1e-8);
      assert.ok(fitted.width > 0 && fitted.height > 0);
      assert.ok(Math.abs(fitted.width / fitted.height - source.width / source.height) < 1e-8);
    }
    assert.equal(imageFrameHeight(width, { width: 50, height: 400 }, 'option'), imageFrameHeight(width, { width: 400, height: 50 }, 'option'));
  }
});

test('width/height-only SVGs scale their whole coordinate space instead of cropping it', () => {
  const source = '<svg width="1000" height="200" style="width:1000px;height:200px;fill:#123"><rect x="980" y="180" width="20" height="20"/></svg>';
  const rendered = normalizeSvgViewport(source);
  assert.match(rendered, /viewBox="0 0 1000 200"/);
  assert.match(rendered, /style="fill:#123"/);
  assert.match(rendered, /x="980" y="180"/);
  assert.doesNotMatch(rendered, /width:|height:/);
  const existing = '<svg viewBox="10 20 100 200" width="100%" height="100%"><path d="M10 20"/></svg>';
  assert.equal(normalizeSvgViewport(existing), existing);
});

test('embedded solution metadata is never an image name, visible diagram text remains', () => {
  const svg = '<svg aria-label="correct option B" role="img"><title>Answer B</title><desc>Choose the blue triangle</desc><text x="1">השוו בין הצורות</text><g aria-describedby="solution"><path d="M0 0 L10 10"/></g></svg>';
  const rendered = withoutEmbeddedSvgAccessibility(svg);
  assert.doesNotMatch(rendered, /Answer B|correct option|blue triangle|aria-|role=/);
  assert.match(rendered, /השוו בין הצורות/);
  assert.match(rendered, /M0 0 L10 10/);
});

test('zooming preserves the viewed center and panning reaches both extremes', () => {
  assert.equal(zoomAroundCenter(0, 300, 600, 300), 150);
  assert.equal(zoomAroundCenter(150, 600, 900, 300), 300);
  assert.equal(zoomAroundCenter(300, 900, 300, 300), 0);
  assert.equal(clampPan(-20, 900, 300), 0);
  assert.equal(clampPan(2000, 900, 300), 600);
  assert.equal(clampPan(42, 100, 300), 0);
  assert.equal(clampPan(NaN, 900, 300), 0);
});

test('position-labelled visual answers stay tied to their explanation and correct IDs', () => {
  const options = ['א', 'ב', 'ג', 'ד'].map((letter, i) => ({ id: String(i), text: `צורה ${letter}`, isCorrect: i === 2 }));
  const shown = shuffleOptionsSafely(options, array => [...array].reverse());
  assert.deepEqual(shown.map(item => item.id), ['0', '1', '2', '3']);
  assert.equal(shown.find(item => item.isCorrect).id, '2');
  const freeLabels = [{ id: 'a', text: 'עיגול' }, { id: 'b', text: 'משולש' }];
  assert.deepEqual(shuffleOptionsSafely(freeLabels, array => [...array].reverse()).map(item => item.id), ['b', 'a']);
});
