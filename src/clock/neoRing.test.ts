import { describe, expect, it } from 'vitest';
import { neoRay, neoPoint, neoArc, neoRingScale, usesNeoRings, neoOrbitPath } from './neoRing';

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
