import { expect, it } from 'vitest';
import { isWeekend, isClosedDay } from './workingDays';

const il = { timezoneId: 'Asia/Jerusalem', countryCode: 'IL' };
const us = { timezoneId: 'America/New_York', countryCode: 'US' };
it.each([
  ['2026-12-18T15:00:00Z', true, false],
  ['2026-12-19T15:00:00Z', true, true],
  ['2026-12-20T15:00:00Z', false, true],
  ['2026-12-21T15:00:00Z', false, false],
])('uses each country weekend on %s', (instant, israel, america) => {
  expect(isWeekend(new Date(instant), il)).toBe(israel);
  expect(isWeekend(new Date(instant), us)).toBe(america);
});
it('uses local midnight, not UTC midnight or the holiday evening boundary', () => {
  const instant = new Date('2026-12-18T23:00:00Z');
  expect(isWeekend(instant, il)).toBe(true);
  expect(isWeekend(instant, us)).toBe(false);
  const saturdayBoston = new Date('2026-12-19T23:00:00Z');
  expect(isWeekend(saturdayBoston, il)).toBe(false);
  expect(isWeekend(saturdayBoston, us)).toBe(true);
  expect(isWeekend(new Date('2026-12-17T21:59:59Z'), il)).toBe(false);
  expect(isWeekend(new Date('2026-12-17T22:00:00Z'), il)).toBe(true);
  expect(isWeekend(new Date('2026-12-20T21:59:59Z'), il)).toBe(false);
});
it('shares the holiday country fallback and respects an explicit country', () => {
  const friday = new Date('2026-12-18T15:00:00Z');
  expect(isWeekend(friday, { timezoneId: 'Asia/Jerusalem' })).toBe(true);
  expect(isWeekend(friday, { timezoneId: 'Asia/Jerusalem', countryCode: 'GB' })).toBe(false);
  expect(isWeekend(new Date('2026-12-20T15:00:00Z'), { timezoneId: 'Asia/Kathmandu' })).toBe(true);
});
it('combines weekends with holiday closures', () => {
  expect(isClosedDay(new Date('2026-12-25T15:00:00Z'), us)).toBe(true);
  expect(isClosedDay(new Date('2026-07-04T15:00:00Z'), us)).toBe(true);
  expect(isClosedDay(new Date('2026-12-31T15:00:00Z'), us)).toBe(false);
});
