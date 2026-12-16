import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

// jsdom has no layout engine, so the one-line guarantee is checked on the stylesheet itself
// (read from disk: Vitest stubs CSS imports, `?raw` included).
const legendCss = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'ClockLegend.module.css'), 'utf8');
const DESKTOP_SWATCH_WIDTH_PX = 36;
const MIN_FONT_SIZE_PX = 10;
const NARROW_PHONE_MAX_WIDTH_PX = 400;

// one `@media (max-width: Npx) { ... }` block, tolerant of spacing; its rules hold no nested braces
const MAX_WIDTH_MEDIA_QUERY = /@media\s*\(\s*max-width\s*:\s*(\d+)px\s*\)\s*\{((?:[^{}]*\{[^}]*\})*)\s*\}/g;
const mediaQueries = [...legendCss.matchAll(MAX_WIDTH_MEDIA_QUERY)].map(([, maxWidthPx, body]) => ({ maxWidthPx: Number(maxWidthPx), body }));
const outsideMediaQueries = legendCss.replace(MAX_WIDTH_MEDIA_QUERY, '');

const declarationsFor = (css: string, selector: string) =>
  [...css.matchAll(new RegExp(`${selector.replaceAll('.', '\\.')}\\s*\\{([^}]*)\\}`, 'g'))].map(([, body]) => body).join('\n');
const pxValuesOf = (css: string, property: string) =>
  [...css.matchAll(new RegExp(`(?:^|[\\s;{])${property}\\s*:\\s*(\\d+(?:\\.\\d+)?)px`, 'g'))].map(([, px]) => Number(px));

it('lays the three legend items out on one line on wide screens', () => {
  const rule = declarationsFor(outsideMediaQueries, '.legend');
  expect(rule).toMatch(/display:\s*flex;/);
  expect(rule).toMatch(/flex-wrap:\s*nowrap;/);
  expect(rule).not.toMatch(/grid-template-columns/);
});

it('never lets the legend wrap, at any screen width', () => {
  expect(legendCss).not.toMatch(/flex-wrap\s*:\s*wrap/);
});

it(`shrinks the swatches on phones up to ${NARROW_PHONE_MAX_WIDTH_PX}px wide so one line still fits`, () => {
  const narrowSwatchWidths = mediaQueries
    .filter(({ maxWidthPx }) => maxWidthPx <= NARROW_PHONE_MAX_WIDTH_PX)
    .flatMap(({ body }) => pxValuesOf(declarationsFor(body, '.legend svg'), 'width'));
  expect(narrowSwatchWidths.length).toBeGreaterThan(0);
  for (const width of narrowSwatchWidths) expect(width).toBeLessThan(DESKTOP_SWATCH_WIDTH_PX);
});

it(`never shrinks the legend text below ${MIN_FONT_SIZE_PX}px`, () => {
  const fontSizes = pxValuesOf(legendCss, 'font-size');
  expect(fontSizes.length).toBeGreaterThan(0);
  for (const size of fontSizes) expect(size).toBeGreaterThanOrEqual(MIN_FONT_SIZE_PX);
});
