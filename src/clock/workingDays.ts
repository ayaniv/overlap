import { getCityDateKey } from './cityTime';
import { getHolidays, locationCountry } from './holidays';
import type { Location } from './types';

type LocalOffice = Pick<Location, 'timezoneId' | 'countryCode'>;
const WEEKEND_DAYS: Record<string, readonly number[]> = { IL: [5, 6] };
const DEFAULT_WEEKEND_DAYS = [6, 0];

export function isWeekend(now: Date, location: LocalOffice): boolean {
  const weekday = new Date(getCityDateKey(now, location.timezoneId)).getUTCDay();
  return (WEEKEND_DAYS[locationCountry(location) ?? ''] ?? DEFAULT_WEEKEND_DAYS).includes(weekday);
}

export function isClosedDay(now: Date, location: LocalOffice): boolean {
  return isWeekend(now, location) || getHolidays(now, location).some(holiday => holiday.closed);
}
