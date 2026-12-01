import { describe, expect, it } from 'vitest';
import { holidayDates } from './holidayDates.mjs';
import { HOLIDAY_TABLE } from '../src/clock/holidayTable';

describe('curated holiday dates', () => {
  it('matches the selected date-holidays dates with the US observed-day policy', () => {
    expect(HOLIDAY_TABLE).toEqual(holidayDates());
  });
  it('matches Hebrew calendar dates independently of date-holidays', () => {
    const calendar = new Intl.DateTimeFormat('en-u-ca-hebrew', { timeZone: 'UTC', month: 'long', day: 'numeric' });
    const expected: Record<string, string> = {
      Hanukkah: '25 Kislev', 'Rosh Hashanah': '1 Tishri', 'Yom Kippur': '10 Tishri',
      Shavuot: '6 Sivan', 'Simchat Torah': '22 Tishri',
    };
    for (const row of HOLIDAY_TABLE.filter(row => row.country === 'IL')) {
      const label = expected[row.name];
      if (label) expect(calendar.format(new Date(`${row.start}T12:00:00Z`))).toBe(label);
    }
  });
});
