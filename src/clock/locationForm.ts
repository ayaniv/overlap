import type { CityEntry } from './cityCatalog';
import { PALETTE } from './defaultCities';
import type { Location } from './types';

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

// shared with AddLocationForm's hour inputs so the widget and the validator
// can never disagree on the valid range
export const MIN_WORK_START = 0;
export const MAX_WORK_START = 23;
export const MIN_WORK_END = 1;
export const MAX_WORK_END = 24;

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_PATTERN.test(value.trim());
}

// shared shape behind clampWorkStart/clampWorkEnd: non-finite fallback ->
// round-and-bound to [min, max] -> directional constrain against the paired
// hour. Only the paired-hour direction (min vs max) differs between the two,
// via `constrainToPaired`
function clampPairedHour(
  rawValue: number,
  invalidFallback: number,
  min: number,
  max: number,
  pairedBoundary: number,
  constrainToPaired: (bounded: number, pairedBoundary: number) => number,
): number {
  if (!Number.isFinite(rawValue)) return invalidFallback;
  const bounded = Math.min(max, Math.max(min, Math.round(rawValue)));
  return constrainToPaired(bounded, pairedBoundary);
}

// keeps a live-typed Start-hour input within [MIN_WORK_START, MAX_WORK_START] and
// strictly below the paired End hour. Unlike AddLocationForm (which buffers input
// and gates it behind validateNewLocation at submit time), ManageLocationsList's
// row editor applies every keystroke straight to the location with no submit step
// and no error-message affordance, so out-of-range or inverted values must be
// clamped here instead of merely reported
export function clampWorkStart(rawValue: number, workEnd: number): number {
  return clampPairedHour(rawValue, MIN_WORK_START, MIN_WORK_START, MAX_WORK_START, workEnd - 1, Math.min);
}

// same as clampWorkStart, mirrored for the End hour
export function clampWorkEnd(rawValue: number, workStart: number): number {
  return clampPairedHour(rawValue, MAX_WORK_END, MIN_WORK_END, MAX_WORK_END, workStart + 1, Math.max);
}

// suggests a palette swatch not already used by an existing location, so
// newly added rings default to visually distinct colors; falls back to any
// palette color once every swatch is already taken
export function pickAvailableColor(usedColors: string[]): string {
  const unused = PALETTE.filter((color) => !usedColors.includes(color));
  const pool = unused.length > 0 ? unused : PALETTE;
  return pool[Math.floor(Math.random() * pool.length)];
}

// kebab-case id derived from the label, disambiguated against existing ids so
// two locations sharing a name (or a repeat add) never collide
export function buildLocationId(label: string, existingIds: string[]): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'location';
  if (!existingIds.includes(base)) return base;

  let suffix = 2;
  while (existingIds.includes(`${base}-${suffix}`)) suffix++;
  return `${base}-${suffix}`;
}

export type NewLocationInput = {
  city: CityEntry | null;
  label: string;
  color: string;
  workStart: number;
  workEnd: number;
};

// validates form input before it becomes a Location; returns a user-facing
// error message, or null when the input is ready to submit
export function validateNewLocation(input: NewLocationInput): string | null {
  if (!input.city) return 'Pick a city from the list.';
  if (!input.label.trim()) return 'Label is required.';
  if (!isValidHexColor(input.color)) return 'Color must be a hex value like #38BDF8.';
  if (!Number.isInteger(input.workStart) || input.workStart < MIN_WORK_START || input.workStart > MAX_WORK_START) {
    return `Start hour must be between ${MIN_WORK_START} and ${MAX_WORK_START}.`;
  }
  if (!Number.isInteger(input.workEnd) || input.workEnd < MIN_WORK_END || input.workEnd > MAX_WORK_END) {
    return `End hour must be between ${MIN_WORK_END} and ${MAX_WORK_END}.`;
  }
  if (input.workStart >= input.workEnd) return 'Start hour must be before end hour.';
  return null;
}

// callers must run validateNewLocation first; throws on misuse (no city
// selected) rather than silently producing a broken Location
export function buildNewLocation(input: NewLocationInput, existingIds: string[]): Location {
  if (!input.city) throw new Error('overlap: cannot build a location without a selected city');
  return {
    id: buildLocationId(input.label || input.city.label, existingIds),
    label: input.label.trim() || input.city.label,
    timezoneId: input.city.timezoneId,
    countryCode: input.city.countryCode,
    color: input.color,
    workStart: input.workStart,
    workEnd: input.workEnd,
  };
}
