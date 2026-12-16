import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postcss, { type AtRule, type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';

// jsdom doesn't lay out or apply CSS module styles, so wall mode's sizing contract is checked
// on the stylesheet itself: which custom properties exist, and that the rules read them
const CSS = readFileSync(resolve(__dirname, 'WorldClock.module.css'), 'utf8');
const ROOT = postcss.parse(CSS);

const WALL_STAGE = '.stage[data-wall]';
const WALL_CLOCK = '.stage[data-wall] .clockContainer';
const CENTER_TEXT_SELECTORS = ['.centerLocalLabel', '.centerTime', '.centerDate', '.plainHoliday'];

function rulesFor(selector: string): Rule[] {
  const rules: Rule[] = [];
  ROOT.walkRules((rule) => {
    if (rule.selectors.includes(selector)) rules.push(rule);
  });
  return rules;
}

function mediaOf(rule: Rule): string | undefined {
  return rule.parent?.type === 'atrule' ? (rule.parent as AtRule).params : undefined;
}

// the last declaration wins, as in the cascade; `media` picks the rules inside that one
// @media query instead of the top-level ones
function declaration(selector: string, prop: string, media?: string): string | undefined {
  const values: string[] = [];
  for (const rule of rulesFor(selector)) {
    if (mediaOf(rule) !== media) continue;
    rule.walkDecls(prop, (decl) => {
      values.push(decl.value.replace(/\s+/g, ' '));
    });
  }
  return values.at(-1);
}

describe('wall mode layout (WorldClock.module.css)', () => {
  it('sizes the whole clock, outer ring extent included, to a named share of the shorter viewport side', () => {
    expect(declaration(WALL_STAGE, '--wall-clock-share')).toBe('0.94');
    expect(declaration(WALL_STAGE, '--wall-clock-size')).toBe('calc(min(100vw, 100dvh) * var(--wall-clock-share))');
    expect(declaration(WALL_CLOCK, 'width')).toBe('calc(var(--wall-clock-size) / var(--clock-extent))');
  });

  it('centres the clock in the full viewport, dropping the legend band', () => {
    expect(declaration(WALL_STAGE, 'padding')).toBe('0');
  });

  it('scales the centre text with the clock through one unit derived from the base sizes', () => {
    expect(declaration('.stage', '--center-text-unit')).toBe('1px');
    expect(declaration(WALL_CLOCK, 'container-type')).toBe('inline-size');
    expect(declaration(WALL_CLOCK, '--center-text-unit')).toBe('calc(100cqw / var(--center-text-reference-size))');
    expect(declaration(WALL_STAGE, '--center-text-reference-size')).toMatch(/^\d+$/);
  });

  it.each(CENTER_TEXT_SELECTORS)('sizes %s in multiples of --center-text-unit, never fixed px', (selector) => {
    const fontSize = declaration(selector, 'font-size');
    expect(fontSize).toMatch(/^calc\([\d.]+ \* var\(--center-text-unit\)\)$/);
  });

  it('moves the touch-revealed status line into the bottom-left corner in landscape, clear of the rings and above the legend', () => {
    const landscape = '(orientation: landscape)';
    expect(declaration(`${WALL_STAGE} .statusRow`, 'left', landscape)).toBe('var(--wall-corner-inset)');
    expect(declaration(`${WALL_STAGE} .statusRow`, 'bottom', landscape)).toBe('var(--wall-corner-inset)');
    expect(declaration(`${WALL_STAGE} .statusRow`, 'transform', landscape)).toBe('none');
    expect(declaration(`${WALL_STAGE}[data-legend] .statusRow`, 'bottom', landscape)).toBe('var(--wall-legend-clearance)');
    expect(declaration(WALL_STAGE, '--wall-legend-clearance')).toMatch(/^\d+px$/);
  });

  it('never sets centre text sizes separately for wall mode, so the base sizes stay the one source', () => {
    for (const selector of CENTER_TEXT_SELECTORS) {
      expect(rulesFor(`${WALL_STAGE} ${selector}`)).toEqual([]);
    }
  });
});
