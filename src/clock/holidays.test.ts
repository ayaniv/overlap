import { describe, expect, it } from 'vitest';
import { getHolidays, holidayState } from './holidays';
import { HOLIDAY_COVERAGE_END } from './holidayTable';
const il = { timezoneId: 'Asia/Jerusalem', countryCode: 'IL' };
const us = { timezoneId: 'America/New_York', countryCode: 'US' };
describe('holiday local boundaries', () => {
  it('changes Hanukkah nights at 18:00 and ends night eight at 18:00', () => {
    expect(getHolidays(new Date('2026-12-04T15:59:59Z'), il)).toEqual([]);
    for (const [date, night] of [['04', 1], ['08', 5], ['11', 8]] as const) {
      expect(getHolidays(new Date(`2026-12-${date}T16:00:00Z`), il)[0].night).toBe(night);
    }
    expect(getHolidays(new Date('2026-12-12T15:59:59Z'), il)[0].night).toBe(8);
    expect(getHolidays(new Date('2026-12-12T16:00:00Z'), il)).toEqual([]);
  });
  it('announces the eve but closes only the whole local day', () => {
    expect(getHolidays(new Date('2026-09-20T15:00:00Z'), il)[0].closed).toBe(false);
    expect(getHolidays(new Date('2026-09-20T21:00:00Z'), il)[0].closed).toBe(true);
    expect(getHolidays(new Date('2026-09-21T20:59:59Z'), il)[0].closed).toBe(true);
    expect(getHolidays(new Date('2026-09-21T21:00:00Z'), il)).toEqual([]);
  });
  it('uses observed days, local zones and explicit countries', () => {
    expect(getHolidays(new Date('2026-07-03T16:00:00Z'), us)[0]).toMatchObject({ closed: true, detail: 'observed' });
    expect(getHolidays(new Date('2026-07-04T16:00:00Z'), us)).toEqual([]);
    expect(getHolidays(new Date('2026-12-25T05:00:00Z'), us)[0].closed).toBe(true);
    expect(getHolidays(new Date('2026-12-25T05:00:00Z'), { timezoneId: 'America/Los_Angeles' })[0].name).toBe('Christmas Eve');
    expect(getHolidays(new Date('2026-12-25T12:00:00Z'), { timezoneId: 'America/New_York', countryCode: 'CA' })).toEqual([]);
    expect(getHolidays(new Date('2026-12-25T12:00:00Z'), { timezoneId: 'Europe/London' })).toEqual([]);
  });
  it('puts closed before stretched, then normal hours', () => {
    expect(holidayState(true, true, true)).toBe('closed');
    expect(holidayState(false, true, true)).toBe('stretched');
    expect(holidayState(false, false, true)).toBe('in-hours');
    expect(holidayState(false, false, false)).toBe('out');
  });
  it('has at least twelve months of curated coverage left', () => {
    const deadline = new Date(); deadline.setUTCFullYear(deadline.getUTCFullYear() + 1);
    expect(new Date(HOLIDAY_COVERAGE_END).getTime()).toBeGreaterThanOrEqual(deadline.getTime());
  });
});

it('keeps both Rosh Hashanah days closed and numbers the announcement', () => {
  expect(getHolidays(new Date('2026-09-11T15:00:00Z'), il)[0]).toMatchObject({ detail: 'day 1 of 2', closed: false });
  expect(getHolidays(new Date('2026-09-12T12:00:00Z'), il)[0]).toMatchObject({ detail: 'day 1 of 2', closed: true });
  expect(getHolidays(new Date('2026-09-13T20:59:59Z'), il)[0]).toMatchObject({ detail: 'day 2 of 2', closed: true });
});

it('moves Veterans Day and New Year across a year boundary when needed', () => {
  expect(getHolidays(new Date('2028-11-10T17:00:00Z'), us)[0]).toMatchObject({ name: 'Veterans Day', detail: 'observed', closed: true });
  expect(getHolidays(new Date('2027-12-31T17:00:00Z'), us).some(h => h.name === "New Year's Day" && h.closed)).toBe(true);
});

it.each(['America/New_York', 'America/Denver', 'America/Chicago', 'America/Los_Angeles'])('closes both Christmas dates in %s, but keeps New Year’s Eve festive', timezoneId => {
  for (const year of [2026, 2027, 2028]) {
    for (const day of [24, 25]) expect(getHolidays(new Date(`${year}-12-${day}T18:00:00Z`), { timezoneId }).some(h => h.closed)).toBe(true);
  }
  expect(getHolidays(new Date('2026-12-31T18:00:00Z'), { timezoneId })).toEqual([expect.objectContaining({ name: "New Year's Eve", kind: 'festive', closed: false })]);
});
it('closes Christmas Eve at local midnight and reopens after Christmas Day', () => {
  const location = { timezoneId: 'America/Los_Angeles' };
  expect(getHolidays(new Date('2026-12-24T07:59:59Z'), location)).toEqual([]);
  expect(getHolidays(new Date('2026-12-24T08:00:00Z'), location)[0].closed).toBe(true);
  expect(getHolidays(new Date('2026-12-26T07:59:59Z'), location)[0].closed).toBe(true);
  expect(getHolidays(new Date('2026-12-26T08:00:00Z'), location)).toEqual([]);
});
