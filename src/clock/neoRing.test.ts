import { describe, expect, it } from 'vitest';
import { neoRay, neoPoint, neoArc, neoRingScale, usesNeoRings, neoOrbitPath, neoLabelLayout, NEO_LABEL_GAP, NEO_HOME_SCALE, NEO_STAR_FILL_OPACITY, sampleNeoPath } from './neoRing';
import { angleFromCenterOffset, NEO_MARK_STAR } from './geometry';
import { CLOCK_THEMES } from '../theme';
import { MEETING_DOT_RADIUS } from './WorldClock';

describe('Neo rings', () => {
  it('has one crossing at every quarter degree', () => {
    for (let angle = 0; angle < 360; angle += 0.25) {
      expect(neoRay(angle).hits).toBe(1);
      const point = neoPoint(18, angle);
      expect(Math.hypot(point.x - 500, point.y - 500)).toBeCloseTo(18 * neoRay(angle).distance, 6);
    }
  });
  it('keeps the home scale and uses circles from eight rings', () => {
    expect(neoRingScale(5, 6)).toBe(18);
    expect(usesNeoRings('neo', 7)).toBe(true);
    expect(usesNeoRings('neo', 8)).toBe(false);
    expect(usesNeoRings('circle', 6)).toBe(false);
  });
  it('preserves arcs beyond one turn and wraps the minute orbit', () => {
    expect(neoArc(18, 0, 540).split('L')).toHaveLength(2161);
    expect(neoOrbitPath(0)).toBe(neoOrbitPath(60));
    expect(neoOrbitPath(15)).not.toBe(neoOrbitPath(0));
  });
});

it('keeps the orbit trail length constant through corners and the seam', () => {
  const length = (path: string) => {
    const numbers = path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    let total = 0;
    for (let i = 2; i < numbers.length; i += 2) total += Math.hypot(numbers[i] - numbers[i - 2], numbers[i + 1] - numbers[i - 1]);
    return total;
  };
  const reference = length(neoOrbitPath(0));
  for (let second = 0; second < 60; second++) expect(length(neoOrbitPath(second))).toBeCloseTo(reference, 1);
});

// Check the full outline: a working arc can occupy any part of it as time changes.
it.each([1, 2, 3, 4, 5, 6, 7].flatMap(count => [false, true].map(full => [count, full] as const)))('keeps worst-case label boxes clear at %i rings, full names %s', (count, full) => {
  const layouts = Array.from({ length: count }, (_, i) => neoLabelLayout(neoRingScale(i, count), full));
  for (const [index, layout] of layouts.entries()) {
    if (full) expect(layout.time.y - layout.code.y - layout.code.height).toBe(2);
    else expect(layout.time.x - layout.code.x - layout.code.width).toBe(NEO_LABEL_GAP);
    for (const box of [layout.code, layout.time]) {
      for (let ring = 0; ring <= count; ring++) {
        const scale = ring === count ? 45.4 : neoRingScale(ring, count);
        const points = Array.from({ length: 1440 }, (_, angle) => neoPoint(scale, angle / 4));
        points.push(neoPoint(scale + 16 / 9.33, 0));
        for (const point of points) {
          const dx = point.x - layout.x, dy = point.y - layout.y;
          const x = (dx - dy) / Math.SQRT2, y = (dx + dy) / Math.SQRT2;
          const distance = Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height));
          expect(distance, `label ${index}, ring ${ring}`).toBeGreaterThan(point === points.at(-1) ? 6 : 4);
        }
      }
    }
    for (const other of layouts.slice(index + 1)) {
      expect(Math.abs(other.x + other.y - layout.x - layout.y) / Math.SQRT2).toBeGreaterThan(layout.code.height);
    }
  }
});

describe('Neo star', () => {
  const star = sampleNeoPath(NEO_MARK_STAR);

  it('is the logo star: the same shape after every quarter turn about the mark center', () => {
    for (const point of star) {
      const turned = { x: -point.y, y: point.x };
      const nearest = Math.min(...star.map(other => Math.hypot(other.x - turned.x, other.y - turned.y)));
      expect(nearest).toBeLessThan(0.05);
    }
  });

  it('stays inside the home ring, clear of its stroke and meeting dots', () => {
    const ringHalfWidth = CLOCK_THEMES.neo.ringWidth / 2;
    for (const point of star) {
      const ringDistance = neoRay(angleFromCenterOffset(point.x, point.y)).distance * NEO_HOME_SCALE;
      expect(Math.hypot(point.x, point.y) * NEO_HOME_SCALE).toBeLessThan(ringDistance - MEETING_DOT_RADIUS - ringHalfWidth);
    }
  });

  // WCAG 2 relative luminance and contrast ratio
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = ([r, g, b]: number[]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const contrast = (a: number[], b: number[]) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };
  const over = (top: number[], alpha: number, under: number[]) => top.map((value, i) => value * alpha + under[i] * (1 - alpha));
  const hex = (value: string) => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16));
  // the face under the time runs from --color-bg to --color-panel-rgb (index.css's Neo block,
  // the clock disc's gradient); CSS isn't importable here
  const NEO_BACKDROPS = [[10, 11, 13], [28, 32, 36]];

  // the centre text: the time at full opacity, the city label and date at 0.6 (WorldClock's Neo text group)
  it.each(NEO_BACKDROPS.flatMap(backdrop => [['time', 1, backdrop], ['city label and date', 0.6, backdrop]] as const))('keeps the %s nearly as readable over the star, on rgb %j', (_, opacity, backdrop) => {
    const blue = hex(CLOCK_THEMES.neo.hand);
    const underStar = over(blue, NEO_STAR_FILL_OPACITY, backdrop);
    const bare = contrast(over(blue, opacity, backdrop), backdrop);
    const onStar = contrast(over(blue, opacity, underStar), underStar);
    expect(onStar / bare).toBeGreaterThan(0.9);
    if (opacity === 1) expect(onStar).toBeGreaterThanOrEqual(4.5);
  });
});

it('rejects outline commands it cannot sample', () => {
  expect(() => sampleNeoPath('M0 0A1 1 0 0 1 2 2Z')).toThrow(/unsupported Neo outline command A/);
});
