import { describe, expect, it } from 'vitest';
import { neoRay, neoPoint, neoArc, neoRingScale, usesNeoRings, neoOrbitPath, neoLabelLayout, NEO_LABEL_GAP } from './neoRing';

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
