import { getCityDateKey, getCityTime } from './cityTime';
import { HOLIDAY_TABLE } from './holidayTable';
import type { HolidayRow } from './holidayTable';
import type { Location } from './types';

export type Holiday = HolidayRow & { closed: boolean; night?: number };
const DAY_MS = 86_400_000;
const US_ZONES = new Set([
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
  'America/Phoenix', 'America/Anchorage', 'America/Adak', 'Pacific/Honolulu',
  'America/Indianapolis', 'America/Louisville',
  'America/Detroit', 'America/Boise', 'America/Juneau', 'America/Sitka',
  'America/Metlakatla', 'America/Yakutat', 'America/Nome',
  'America/Indiana/Indianapolis', 'America/Indiana/Knox', 'America/Indiana/Marengo',
  'America/Indiana/Petersburg', 'America/Indiana/Tell_City', 'America/Indiana/Vevay',
  'America/Indiana/Vincennes', 'America/Indiana/Winamac', 'America/Kentucky/Louisville',
  'America/Kentucky/Monticello', 'America/North_Dakota/Beulah',
  'America/North_Dakota/Center', 'America/North_Dakota/New_Salem',
]);
export function locationCountry(location: Pick<Location, 'timezoneId' | 'countryCode'>): string | undefined {
  if (location.countryCode) return location.countryCode;
  const zone = new Intl.DateTimeFormat('en', { timeZone: location.timezoneId }).resolvedOptions().timeZone;
  if (zone === 'Asia/Jerusalem') return 'IL';
  if (US_ZONES.has(zone) || US_ZONES.has(location.timezoneId)) return 'US';
  return undefined;
}

export function getHolidays(now: Date, location: Pick<Location, 'timezoneId' | 'countryCode'>): Holiday[] {
  const country = locationCountry(location);
  if (country !== 'IL' && country !== 'US') return [];
  const localDay = Date.parse(getCityDateKey(now, location.timezoneId)) / DAY_MS;
  const evening = country === 'IL' && getCityTime(now, location.timezoneId).hour >= 18;
  return HOLIDAY_TABLE.flatMap(row => {
    if (row.country !== country) return [];
    const startDay = Date.parse(row.start) / DAY_MS;
    const day = localDay - startDay;
    const holidayDay = day + (evening ? 1 : 0);
    const closed = row.kind === 'closed' && day >= 0 && day < row.days;
    const visible = holidayDay >= 0 && holidayDay < row.days;
    if (!closed && !visible) return [];
    const night = row.name === 'Hanukkah' ? holidayDay + 1 : undefined;
    const detail = night ? `night ${night}` : row.days === 2 && row.name === 'Rosh Hashanah'
      ? `day ${(closed ? day : holidayDay) + 1} of 2` : row.detail;
    return [{ ...row, detail, closed, night }];
  });
}

export function holidayState(closed: boolean, stretched: boolean, inHours: boolean): 'closed' | 'stretched' | 'in-hours' | 'out' {
  if (closed) return 'closed';
  if (stretched) return 'stretched';
  return inHours ? 'in-hours' : 'out';
}

export function holidayLines(holidays: Holiday[]): string[] {
  const unique = holidays.filter((holiday, index) => holidays.findIndex(h => h.name === holiday.name) === index);
  const names = unique.map(h => `${h.name}${h.detail ? ` · ${h.detail}` : ''}`.toUpperCase());
  if (names.length <= 2) return names;
  return [names[0], `${names[1]} · +${names.length - 2} MORE`];
}
export function festiveAccent(holiday: Holiday): boolean {
  return (holiday.kind === 'festive' && !holiday.night) || holiday.name === 'Christmas Day' || holiday.name === 'Christmas Eve';
}
