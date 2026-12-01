import { describe, expect, it } from 'vitest';
import { isValidClockConfig } from './configValidation';
import type { ClockConfig } from './types';

const VALID_CONFIG: ClockConfig = {
  home: { id: 'tel-aviv', label: 'Tel Aviv', timezoneId: 'Asia/Jerusalem', color: '#38BDF8', workStart: 9, workEnd: 18 },
  rings: [{ id: 'san-francisco', label: 'San Francisco', timezoneId: 'America/Los_Angeles', color: '#FB7185', workStart: 9, workEnd: 18 }],
  meetings: [{ id: 'm1', startISO: '2026-01-01T10:00:00.000Z', title: 'Sync' }],
};

describe('isValidClockConfig', () => {
  it('accepts a well-formed config', () => {
    expect(isValidClockConfig(VALID_CONFIG)).toBe(true);
  });

  it('accepts empty rings/meetings arrays', () => {
    expect(isValidClockConfig({ ...VALID_CONFIG, rings: [], meetings: [] })).toBe(true);
  });

  it('rejects null and non-objects', () => {
    expect(isValidClockConfig(null)).toBe(false);
    expect(isValidClockConfig(undefined)).toBe(false);
    expect(isValidClockConfig('a string')).toBe(false);
    expect(isValidClockConfig(42)).toBe(false);
  });

  it('rejects a config missing required top-level fields', () => {
    expect(isValidClockConfig({})).toBe(false);
    expect(isValidClockConfig({ home: VALID_CONFIG.home })).toBe(false);
  });

  it('rejects a home location missing required fields', () => {
    const incompleteHome = { id: 'tel-aviv', label: 'Tel Aviv', timezoneId: 'Asia/Jerusalem', color: '#38BDF8' };
    expect(isValidClockConfig({ ...VALID_CONFIG, home: incompleteHome })).toBe(false);
  });

  it('rejects when rings is not an array', () => {
    expect(isValidClockConfig({ ...VALID_CONFIG, rings: 'not-an-array' })).toBe(false);
  });

  it('rejects when a ring entry has the wrong shape', () => {
    expect(isValidClockConfig({ ...VALID_CONFIG, rings: [{ id: 'incomplete' }] })).toBe(false);
  });

  it('rejects when a meeting entry has the wrong shape', () => {
    expect(isValidClockConfig({ ...VALID_CONFIG, meetings: [{ id: 'm1' }] })).toBe(false);
  });

  it('accepts a meeting with a string googleEventId', () => {
    const meeting = { id: 'm1', startISO: '2026-01-01T10:00:00.000Z', title: 'Sync', googleEventId: 'evt-1' };
    expect(isValidClockConfig({ ...VALID_CONFIG, meetings: [meeting] })).toBe(true);
  });

  it('accepts a meeting with no googleEventId (pre-migration/foreign share links)', () => {
    const meeting = { id: 'm1', startISO: '2026-01-01T10:00:00.000Z', title: 'Sync' };
    expect(isValidClockConfig({ ...VALID_CONFIG, meetings: [meeting] })).toBe(true);
  });

  it('rejects a meeting whose googleEventId is not a string', () => {
    const meeting = { id: 'm1', startISO: '2026-01-01T10:00:00.000Z', title: 'Sync', googleEventId: 42 };
    expect(isValidClockConfig({ ...VALID_CONFIG, meetings: [meeting] })).toBe(false);
  });
});

it('accepts optional ISO country codes and rejects malformed codes', () => {
  expect(isValidClockConfig({ ...VALID_CONFIG, home: { ...VALID_CONFIG.home, countryCode: 'IL' } })).toBe(true);
  expect(isValidClockConfig({ ...VALID_CONFIG, home: { ...VALID_CONFIG.home, countryCode: 123 } })).toBe(false);
  expect(isValidClockConfig({ ...VALID_CONFIG, home: { ...VALID_CONFIG.home, countryCode: 'Israel' } })).toBe(false);
});

it('accepts old configs and validates optional display choices', () => {
  expect(isValidClockConfig(VALID_CONFIG)).toBe(true);
  expect(isValidClockConfig({ ...VALID_CONFIG, timeFormat: '24h', cityLabels: 'full' })).toBe(true);
  expect(isValidClockConfig({ ...VALID_CONFIG, timeFormat: '12h', cityLabels: 'short' })).toBe(true);
  expect(isValidClockConfig({ ...VALID_CONFIG, timeFormat: 'locale' })).toBe(false);
  expect(isValidClockConfig({ ...VALID_CONFIG, cityLabels: true })).toBe(false);
});
