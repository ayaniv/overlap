import { CENTER, NEO_MARK_CENTER, NEO_MARK_OUTLINE, pointOnCircle } from './geometry';
import type { Point } from './geometry';

export const NEO_HOME_SCALE = 18;
export const NEO_ORBIT_SCALE = 45.4;
export const NEO_LABEL_OFFSET = 16 / 9.33;
// the logo star behind the time: a soft fill, quiet enough to keep the time and date readable over it
export const NEO_STAR_FILL_OPACITY = 0.06;

// samples a Neo mark subpath (22-unit space) to a polygon centered on the mark's center
export function sampleNeoPath(path: string): Point[] {
  const tokens = path.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const points: Point[] = [];
  let index = 0;
  let command = '';
  let current = { x: 0, y: 0 };
  const next = () => Number(tokens[index++]);
  while (index < tokens.length) {
    if (/[A-Za-z]/.test(tokens[index])) command = tokens[index++];
    if (command === 'Z') break;
    if (command === 'M' || command === 'L') {
      current = { x: next(), y: next() };
      points.push(current);
    } else if (command === 'H') {
      current = { x: next(), y: current.y };
      points.push(current);
    } else if (command === 'V') {
      current = { x: current.x, y: next() };
      points.push(current);
    } else if (command === 'C') {
      const start = current;
      const first = { x: next(), y: next() };
      const second = { x: next(), y: next() };
      const end = { x: next(), y: next() };
      for (let sample = 1; sample <= 12; sample++) {
        const t = sample / 12, u = 1 - t;
        points.push({
          x: u ** 3 * start.x + 3 * u ** 2 * t * first.x + 3 * u * t ** 2 * second.x + t ** 3 * end.x,
          y: u ** 3 * start.y + 3 * u ** 2 * t * first.y + 3 * u * t ** 2 * second.y + t ** 3 * end.y,
        });
      }
      current = end;
    } else throw new Error(`overlap: unsupported Neo outline command ${command}`);
  }
  return points.filter((point, index) => {
    const next = points[(index + 1) % points.length];
    return Math.hypot(point.x - next.x, point.y - next.y) > 1e-6;
  }).map(point => ({ x: point.x - NEO_MARK_CENTER, y: point.y - NEO_MARK_CENTER }));
}

const polygon = sampleNeoPath(NEO_MARK_OUTLINE);

export function usesNeoRings(shape: 'circle' | 'neo', count: number): boolean {
  return shape === 'neo' && count <= 7;
}

export function neoRingScale(index: number, count: number): number {
  return NEO_HOME_SCALE + (count - 1 - index) * (NEO_ORBIT_SCALE - NEO_HOME_SCALE) / count;
}

export function neoTransform(scale: number): string {
  return `translate(${CENTER} ${CENTER}) scale(${scale}) translate(-11 -11)`;
}

export function neoRay(angle: number): { distance: number; hits: number } {
  const a = angle * Math.PI / 180, ux = Math.sin(a), uy = -Math.cos(a);
  let distance = 0, hits = 0;
  for (let k = 0; k < polygon.length; k++) {
    const p = polygon[k], q = polygon[(k + 1) % polygon.length];
    const ex = q.x - p.x, ey = q.y - p.y;
    const den = ux * ey - uy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = (p.x * ey - p.y * ex) / den;
    const s = (p.x * uy - p.y * ux) / den;
    if (t > 0 && s >= 0 && s < 1) { hits++; distance = Math.max(distance, t); }
  }
  return { distance, hits };
}

const radial = Float64Array.from({ length: 1441 }, (_, k) => neoRay(k / 4).distance);
export function neoPoint(scale: number, angle: number): Point {
  const t = ((angle % 360 + 360) % 360) * 4;
  const k = Math.floor(t), f = t - k;
  return pointOnCircle(scale * (radial[k] * (1 - f) + radial[k + 1] * f), angle);
}

function arcPoints(scale: number, from: number, to: number, step = 0.25): Point[] {
  const count = Math.max(2, Math.ceil(Math.abs(to - from) / step));
  return Array.from({ length: count + 1 }, (_, k) => neoPoint(scale, from + (to - from) * k / count));
}
function pathOf(points: Point[]): string {
  return `M${points.map(p => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' L')}`;
}
export function neoArc(scale: number, from: number, to: number): string {
  return pathOf(arcPoints(scale, from, to));
}
export const NEO_LABEL_CODE_WIDTH = 34;
export const NEO_LABEL_GAP = 14;
export const NEO_LABEL_TIME_WIDTH = 76;
export const NEO_LABEL_HEIGHT = 20;

// Full names use two rows to stay within the straight arm at seven rings.
export function neoLabelLayout(scale: number, fullNames = false) {
  const width = NEO_LABEL_CODE_WIDTH + NEO_LABEL_GAP + NEO_LABEL_TIME_WIDTH;
  // Offset from the arm midpoint to clear the home meeting dots and the next corner.
  const outward = fullNames ? 18.5 : 17, along = fullNames ? 12 : 8;
  return {
    x: CENTER - 4.4 * scale + (along - outward) / Math.SQRT2,
    y: CENTER - 8.8 * scale - (along + outward) / Math.SQRT2,
    code: fullNames ? { x: -55, y: -13, width: 110, height: 12 } : { x: -width / 2, y: -NEO_LABEL_HEIGHT / 2, width: NEO_LABEL_CODE_WIDTH, height: NEO_LABEL_HEIGHT },
    time: fullNames ? { x: -38, y: 1, width: 76, height: 12 } : { x: -width / 2 + NEO_LABEL_CODE_WIDTH + NEO_LABEL_GAP, y: -NEO_LABEL_HEIGHT / 2, width: NEO_LABEL_TIME_WIDTH, height: NEO_LABEL_HEIGHT },
  };
}
function lengths(points: Point[]): number[] {
  const result = [0];
  for (let k = 1; k < points.length; k++) result.push(result[k - 1] + Math.hypot(points[k].x - points[k - 1].x, points[k].y - points[k - 1].y));
  return result;
}
const orbitPoints = arcPoints(NEO_ORBIT_SCALE, 0, 360, 0.1);
const orbitLengths = lengths(orbitPoints);
export const NEO_ORBIT_LENGTH = orbitLengths[orbitLengths.length - 1];
function orbitAt(length: number): { index: number; point: Point } {
  length = (length % NEO_ORBIT_LENGTH + NEO_ORBIT_LENGTH) % NEO_ORBIT_LENGTH;
  let lo = 0, hi = orbitLengths.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (orbitLengths[mid] < length) lo = mid; else hi = mid;
  }
  const t = (length - orbitLengths[lo]) / (orbitLengths[hi] - orbitLengths[lo]);
  return { index: hi, point: { x: orbitPoints[lo].x + (orbitPoints[hi].x - orbitPoints[lo].x) * t, y: orbitPoints[lo].y + (orbitPoints[hi].y - orbitPoints[lo].y) * t } };
}
export function neoOrbitPath(seconds: number): string {
  const head = seconds % 60 / 60 * NEO_ORBIT_LENGTH;
  const a = orbitAt(head - NEO_ORBIT_LENGTH * 28 / 360), b = orbitAt(head);
  const points = [a.point];
  for (let k = a.index; k !== b.index; k = (k + 1) % orbitPoints.length) points.push(orbitPoints[k]);
  points.push(b.point);
  return pathOf(points);
}
