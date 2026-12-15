import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

// jsdom has no layout engine, so the one-line guarantee is checked on the stylesheet itself
// (read from disk: Vitest stubs CSS imports, `?raw` included).
const legendCss = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'ClockLegend.module.css'), 'utf8');
const [baseRules, narrowRules = ''] = legendCss.split('@media (max-width: 700px)');
const legendRule = (css: string) => css.match(/\.legend\s*\{([^}]*)\}/)?.[1] ?? '';

it('lays the three legend items out on one line on wide screens', () => {
  const rule = legendRule(baseRules);
  expect(rule).toMatch(/display:\s*flex;/);
  expect(rule).toMatch(/flex-wrap:\s*nowrap;/);
  expect(rule).not.toMatch(/grid-template-columns/);
});

it('lets the legend wrap only on narrow phones, where one line cannot fit', () => {
  expect(legendRule(narrowRules)).toMatch(/flex-wrap:\s*wrap;/);
});
