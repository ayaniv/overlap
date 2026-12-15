import { CLOCK_THEME } from '../theme';

export const CENTER = 500;
export const INNER_RING_RADIUS = 160;
// fixed radial gap between adjacent rings, so existing rings never rescale —
// adding a location grows the whole face outward by one step, removing one
// shrinks it back
export const RING_RADIUS_STEP = 58;
export const LABEL_RADIUS_OFFSET = 16;
export const LABEL_ARC_HALF_SPAN_DEG = 63;
// gap between the outermost ring and the tick bezel, and between the bezel and
// the triangle marker's outer edge — both tracked from the outermost ring so
// they grow/shrink with it
export const BEZEL_MARGIN = 54;
export const BEZEL_TICK_COUNT = 60;
export const BEZEL_MAJOR_TICK_EVERY = 5;
export const DEGREES_PER_HOUR = 15;
export const DEGREES_PER_TICK = 6;
export const MS_PER_HOUR = 3_600_000;
export const TOP_MARKER_TOP_MARGIN = 20;
export const TOP_MARKER_HALF_WIDTH = 12;
// the fast minute-sweep hand rides just outside the tick bezel; margins are
// relative to bezelBaseRadius(totalRings) so it tracks the bezel as the ring
// stack grows/shrinks, instead of floating at a fixed radius
export const SWEEP_HAND_INNER_MARGIN = -8;
export const SWEEP_HAND_OUTER_MARGIN = 14;
export const SWEEP_HAND_DOT_MARGIN = 16;

export type Point = { x: number; y: number };

const toRad = (deg: number) => (deg * Math.PI) / 180;

// angle 0 = straight up (12 o'clock), increasing clockwise
export function pointOnCircle(radius: number, angleDeg: number): Point {
  const a = toRad(angleDeg);
  return { x: CENTER + radius * Math.sin(a), y: CENTER - radius * Math.cos(a) };
}

// ring radii grow outward from the fixed home radius by a constant step: home
// (the last index) always sits at INNER_RING_RADIUS, and each ring further
// from home sits exactly one more step out, regardless of ring count
export function ringRadius(indexFromOuter: number, totalRings: number): number {
  return INNER_RING_RADIUS + (totalRings - 1 - indexFromOuter) * RING_RADIUS_STEP;
}

export function outermostRingRadius(totalRings: number): number {
  return ringRadius(0, totalRings);
}

export function bezelBaseRadius(totalRings: number): number {
  return outermostRingRadius(totalRings) + BEZEL_MARGIN;
}

export function sweepHandInnerRadius(totalRings: number): number {
  return bezelBaseRadius(totalRings) + SWEEP_HAND_INNER_MARGIN;
}

export function sweepHandOuterRadius(totalRings: number): number {
  return bezelBaseRadius(totalRings) + SWEEP_HAND_OUTER_MARGIN;
}

export function sweepHandDotRadius(totalRings: number): number {
  return bezelBaseRadius(totalRings) + SWEEP_HAND_DOT_MARGIN;
}

export function topMarkerOuterRadius(totalRings: number): number {
  return bezelBaseRadius(totalRings) + TOP_MARKER_TOP_MARGIN;
}

// height of an equilateral triangle = base * sqrt(3)/2, so the apex radius is
// derived from the base width rather than picked independently
export function topMarkerInnerRadius(totalRings: number): number {
  return topMarkerOuterRadius(totalRings) - TOP_MARKER_HALF_WIDTH * Math.sqrt(3);
}

// the triangle's apex y — shared so callers (the polygon itself, the fading guide
// line) can't drift apart if the marker geometry changes again
export function topMarkerApexY(totalRings: number): number {
  return CENTER - topMarkerInnerRadius(totalRings);
}

// arc from workStart to workEnd, rotated so the city's current time sits at the top axis
export function workingHoursArcPath(radius: number, currentFrac: number, workStart: number, workEnd: number): string {
  const startAngle = (currentFrac - workStart) * DEGREES_PER_HOUR;
  const start = pointOnCircle(radius, startAngle);
  const spanDeg = (workEnd - workStart) * DEGREES_PER_HOUR;
  // a full (or "find time"-stretched beyond full) day has start and end land on
  // the exact same point, which a single SVG arc command can't express — it
  // collapses to a zero-length path that renders as a dot instead of a ring.
  // Split it into two half-circle arcs through the antipodal point instead.
  if (spanDeg >= 360) {
    const antipode = pointOnCircle(radius, startAngle + 180);
    return (
      `M${start.x.toFixed(2)},${start.y.toFixed(2)} A${radius},${radius} 0 1 0 ${antipode.x.toFixed(2)},${antipode.y.toFixed(2)}` +
      ` A${radius},${radius} 0 1 0 ${start.x.toFixed(2)},${start.y.toFixed(2)}`
    );
  }
  const endAngle = (currentFrac - workEnd) * DEGREES_PER_HOUR;
  const end = pointOnCircle(radius, endAngle);
  // the two endpoints alone are ambiguous between two same-radius circles (this
  // ring's true center and its mirror across the start/end chord); a hardcoded
  // large-arc-flag of 0 only happens to resolve to the true center for spans
  // <=180°, so spans >180° must flip it to stay on the correct circle instead of
  // bulging onto the mirrored one (sweep-flag stays 0 — same rotation direction
  // throughout, only which of the two candidate circles is used changes)
  const largeArcFlag = spanDeg > 180 ? 1 : 0;
  return `M${start.x.toFixed(2)},${start.y.toFixed(2)} A${radius},${radius} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)},${end.y.toFixed(2)}`;
}

// invisible arc a curved <textPath> label rides along
export function labelArcPath(radius: number): string {
  const start = pointOnCircle(radius, -LABEL_ARC_HALF_SPAN_DEG);
  const end = pointOnCircle(radius, LABEL_ARC_HALF_SPAN_DEG);
  return `M${start.x.toFixed(2)},${start.y.toFixed(2)} A${radius},${radius} 0 0 1 ${end.x.toFixed(2)},${end.y.toFixed(2)}`;
}

// arc length from the start of labelArcPath(radius) to its center (angle 0, where the
// ring's dot sits) — lets callers place text a fixed pixel distance from the dot via an
// absolute textPath startOffset, instead of a percentage (which is a different pixel
// distance on every ring, since arc length scales with radius)
export function labelArcHalfLength(radius: number): number {
  return (radius * LABEL_ARC_HALF_SPAN_DEG * Math.PI) / 180;
}

export type BezelTick = { x1: number; y1: number; x2: number; y2: number; stroke: string; width: number };

// bezel ticks ring the clock at `baseRadius` (from bezelBaseRadius), so they
// grow/shrink outward together with the ring stack
export function bezelTicks(baseRadius: number): BezelTick[] {
  const ticks: BezelTick[] = [];
  for (let k = 0; k < BEZEL_TICK_COUNT; k++) {
    const angle = k * DEGREES_PER_TICK;
    const isMajor = k % BEZEL_MAJOR_TICK_EVERY === 0;
    const length = isMajor ? 12 : 6;
    const inner = pointOnCircle(baseRadius, angle);
    const outer = pointOnCircle(baseRadius + length, angle);
    ticks.push({
      x1: inner.x,
      y1: inner.y,
      x2: outer.x,
      y2: outer.y,
      stroke: isMajor ? CLOCK_THEME.tickMajor : CLOCK_THEME.tickMinor,
      width: isMajor ? 2.4 : 1.6,
    });
  }
  return ticks;
}

// filled triangle at 12 o'clock, apex pointing into the dial; the sole "now" marker,
// replacing bezel tick #0 (fixed at angle 0, so no need for pointOnCircle); grows/
// shrinks with the ring stack via topMarkerOuterRadius(totalRings)
export function topMarkerPoints(totalRings: number): string {
  const baseY = (CENTER - topMarkerOuterRadius(totalRings)).toFixed(2);
  const apexY = topMarkerApexY(totalRings).toFixed(2);
  return `${CENTER - TOP_MARKER_HALF_WIDTH},${baseY} ${CENTER + TOP_MARKER_HALF_WIDTH},${baseY} ${CENTER},${apexY}`;
}

// the Neo orbit arc (operator coreui NeoOverviewHub ORBIT_SPAN_DEG): it trails
// the current second, so its leading end is where the sweep hand would be
export const ORBIT_SPAN_DEG = 28;

export function orbitArcPath(radius: number, spanDeg: number): string {
  const start = pointOnCircle(radius, -spanDeg);
  const end = pointOnCircle(radius, 0);
  return `M${start.x.toFixed(2)},${start.y.toFixed(2)} A${radius},${radius} 0 0 1 ${end.x.toFixed(2)},${end.y.toFixed(2)}`;
}

// the orbit arc's distance outside the outermost ring
export const ORBIT_RING_GAP = 40;

export function orbitRadius(totalRings: number): number {
  return outermostRingRadius(totalRings) + ORBIT_RING_GAP;
}

// the ripple leaves a core inside the home ring (the Hub's core-to-ring
// ratio, 1/1.5) and grows to the orbit arc, the edge of the Neo clock
export const RIPPLE_CORE_RATIO = 1 / 1.5;

// the dots drawn on the rings: each ring's own dot, and the home ring's meeting dots
export const HOME_DOT_RADIUS = 5.5;
export const WORLD_DOT_RADIUS = 5;
export const MEETING_DOT_RADIUS = 6;

// the outer outline of the Neo mark (operator coreui brandAssets NEO_MARK,
// the first subpath only: the inner hole would cross the clock), 22 units
export const NEO_MARK_OUTLINE =
  'M21.3539 8.15447L18.2444 5.04496C17.831 4.63154 17.2717 4.39957 16.6875 4.39957H14.0796C13.5929 4.39957 13.1994 4.00608 13.1994 3.51937V0.880199C13.1994 0.393492 12.8059 0 12.3192 0H9.71137C9.12718 0 8.56718 0.231968 8.15447 0.645385L5.04496 3.7549C4.63154 4.16832 4.39957 4.7276 4.39957 5.31179V7.91966C4.39957 8.40637 4.00608 8.79986 3.51937 8.79986H0.880199C0.393492 8.79986 0 9.19335 0 9.68006V12.2879C0 12.8721 0.231968 13.4321 0.645385 13.8448L3.7549 16.9543C4.16832 17.3677 4.7276 17.5997 5.31179 17.5997H7.91966C8.40637 17.5997 8.79986 17.9932 8.79986 18.4799V21.1198C8.79986 21.6065 9.19335 22 9.68006 22H12.2879C12.8721 22 13.4321 21.768 13.8448 21.3546L16.9543 18.2451C17.3677 17.8317 17.5997 17.2724 17.5997 16.6882V14.0803C17.5997 13.5936 17.9932 13.2001 18.4799 13.2001H21.1198C21.6065 13.2001 22 12.8067 22 12.3199V9.71208C22 9.12789 21.768 8.56789 21.3546 8.15519L21.3539 8.15447Z';
// the four-pointed star cut out of the Neo mark's center, traced from the logo
// in the same 22-unit frame as NEO_MARK_OUTLINE: the 8.8-13.2 square with
// four spikes to (13.2,4.4), (17.6,13.2), (8.8,17.6) and (4.4,8.8), on the
// mark's 4.4-unit grid, with tips rounded r=0.63 and inner corners r=0.79
export const NEO_MARK_STAR =
  'M12.1245 5.4755C12.5214 5.0786 13.2 5.3597 13.2 5.921L13.2 8.4728C13.2 8.6823 13.2832 8.8832 13.4314 9.0314L16.5245 12.1245C16.9214 12.5214 16.6403 13.2 16.079 13.2L13.5272 13.2C13.3177 13.2 13.1168 13.2832 12.9686 13.4314L9.8755 16.5245C9.4786 16.9214 8.8 16.6403 8.8 16.079L8.8 13.5272C8.8 13.3177 8.7168 13.1168 8.5686 12.9686L5.4755 9.8755C5.0786 9.4786 5.3597 8.8 5.921 8.8L8.4728 8.8C8.6823 8.8 8.8832 8.7168 9.0314 8.5686Z';
export const NEO_MARK_CENTER = 11;
// the outline's nearest point to its center (the inner corners of its arms
// are 7.28 units out); a little less, so the clock never touches the outline
const NEO_MARK_INNER_RADIUS = 7.2;
// distance from the bezel base (where the ticks start in the original
// theme) to the mark's inner corners
const NEO_MARK_GAP = 36;

// scales and centers the mark so the whole clock fits inside it
export function neoMarkScale(totalRings: number): number {
  return (bezelBaseRadius(totalRings) + NEO_MARK_GAP) / NEO_MARK_INNER_RADIUS;
}

export function neoMarkTransform(totalRings: number): string {
  const scale = neoMarkScale(totalRings);
  return `translate(${CENTER} ${CENTER}) scale(${scale.toFixed(3)}) translate(${-NEO_MARK_CENTER} ${-NEO_MARK_CENTER})`;
}

// one full clockwise turn per minute
export function handAngle(now: Date): number {
  return ((now.getTime() % 60000) / 60000) * 360;
}

export function hexToRgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// direction chevrons: a radial column at 9 o'clock, one per gap between rings,
// all pointing clockwise to emphasize the sweep direction
export const CHEVRON_ANGLE = 270;

export type Chevron = { angle: number; points: string; opacity: number };

// one chevron at the midpoint of every gap between adjacent rings, so the
// count always matches the actual number of rings — visible only in between
// rings, never floating past the outermost or inside home; `ringRadii` must
// be sorted outer -> inner
export function directionChevrons(ringRadii: number[]): Chevron[] {
  const gapRadii: number[] = [];
  for (let i = 0; i < ringRadii.length - 1; i++) {
    gapRadii.push((ringRadii[i] + ringRadii[i + 1]) / 2);
  }
  return gapRadii.map((radius) => {
    const y = CENTER - radius;
    // right-pointing ">" (apex at x=505) becomes clockwise once the group is rotated to 270°
    return { angle: CHEVRON_ANGLE, opacity: 0.6, points: `493,${y - 8} 505,${y} 493,${y + 8}` };
  });
}

// angle of a meeting marker relative to the top (NOW) axis, in the same
// (currentFrac - eventFrac) convention as workingHoursArcPath: a future meeting is
// negative (counterclockwise, hasn't swept up to NOW yet) and sweeps clockwise
// toward 0 as real time passes, landing exactly on the NOW axis when the meeting
// arrives, then continuing clockwise into positive (past) territory — sticky to the
// ring's own rotation, not an independent "distance from now" marker. Elapsed hours
// between now and the meeting instant is timezone-independent, so the same angle
// applies to every ring.
export function meetingAngle(meetingInstant: Date, now: Date): number {
  const hoursDelta = (now.getTime() - meetingInstant.getTime()) / MS_PER_HOUR;
  return hoursDelta * DEGREES_PER_HOUR;
}

// a Meeting.startISO of unknown provenance (share link, localStorage) may not be
// a valid ISO string; returns null instead of an Invalid Date so callers can skip
// and log rather than silently rendering a NaN-positioned dot
export function parseMeetingInstant(startISO: string): Date | null {
  const instant = new Date(startISO);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

// angle (same convention as pointOnCircle: 0 = up, clockwise positive, in [0,360)) of a
// point expressed as a pixel offset from a center — scale-invariant, so a drag handler
// can pass raw pointer-to-center deltas without converting to viewBox units
export function angleFromCenterOffset(dx: number, dy: number): number {
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return deg < 0 ? deg + 360 : deg;
}

// shortest signed delta from one angle to another, in (-180, 180], so a drag that
// crosses the 0/360 seam doesn't jump to the long way around
export function angleDelta(fromDeg: number, toDeg: number): number {
  let delta = (toDeg - fromDeg) % 360;
  if (delta > 180) delta -= 360;
  if (delta <= -180) delta += 360;
  return delta;
}

// converts a rotation (degrees, at DEGREES_PER_HOUR) into a time offset in milliseconds
export function offsetMsFromAngle(deltaDeg: number): number {
  return (deltaDeg / DEGREES_PER_HOUR) * MS_PER_HOUR;
}
