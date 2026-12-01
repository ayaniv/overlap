import Holidays from 'date-holidays';

// Only these selected dates enter the runtime table. The library stays in development.
const israel = {
  'Purim': ['Purim', 'festive', 1],
  'Passover (Pesach)': ['Passover', 'closed', 1],
  'Passover (intermediate days)': ['Passover', 'festive', 5, 'chol hamoed'],
  'Mimouna, Seventh day of Passover': ['Passover', 'closed', 1, 'seventh day'],
  'Holocaust Remembrance Day (Yom HaShoah)': ['Yom HaShoah', 'memorial', 1],
  'Fallen Soldiers and Victims of Terrorism Remembrance Day (Yom HaZikaron)': ['Yom HaZikaron', 'memorial', 1],
  'Independence Day (Yom HaAtzmaut)': ["Yom Ha'atzmaut", 'closed', 1],
  'Shavuot (Feast of Weeks)': ['Shavuot', 'closed', 1],
  'Rosh Hashanah (Yom Teruah)': ['Rosh Hashanah', 'closed', 2],
  'Day of Atonement (Yom Kippur)': ['Yom Kippur', 'closed', 1],
  'Feast of Tabernacles (Sukkot)': ['Sukkot', 'closed', 1],
  'The week of Sukkot': ['Sukkot', 'festive', 6, 'chol hamoed'],
  'Simchat Torah/ Shmini Atzeret': ['Simchat Torah', 'closed', 1],
  'Hanukkah': ['Hanukkah', 'festive', 8],
};
const usNames = {
  'New Year’s Day': "New Year's Day", 'Martin Luther King Jr. Day': 'MLK Day',
  'Washington’s Birthday': "Presidents' Day", 'Labour Day': 'Labor Day',
  'Columbus Day': "Columbus / Indigenous Peoples' Day", 'Thanksgiving Day': 'Thanksgiving',
  'Day after Thanksgiving Day': 'Day after Thanksgiving', 'New Year’s Eve': "New Year's Eve",
};
export function holidayDates() {
  const rows = [];
  for (const country of ['US', 'IL']) {
    const hd = new Holidays(country, { languages: ['en'] });
    for (let year = 2026; year <= 2028; year++) {
      for (const holiday of hd.getHolidays(year)) {
        let start = holiday.date.slice(0, 10);
        if (country === 'IL') {
          const selected = israel[holiday.name];
          if (!selected) continue;
          const [name, kind, days, detail] = selected;
          rows.push({ country, name, kind, start, days, ...(detail ? { detail } : {}) });
          continue;
        }
        if (holiday.substitute) continue;
        const christmasEve = holiday.name === 'Christmas Eve';
        const festive = ['New Year’s Eve', 'Day after Thanksgiving Day'].includes(holiday.name);
        if (holiday.type !== 'public' && !festive && !christmasEve) continue;
        const date = new Date(`${start}T12:00:00Z`);
        const day = date.getUTCDay();
        const observed = !festive && !christmasEve && (day === 0 || day === 6);
        // Office policy closes the actual Christmas date as well as its observed date.
        if (observed && holiday.name === 'Christmas Day') rows.push({ country, name: holiday.name, kind: 'closed', start, days: 1 });
        if (observed) {
          date.setUTCDate(date.getUTCDate() + (day === 6 ? -1 : 1));
          start = date.toISOString().slice(0, 10);
        }
        rows.push({ country, name: usNames[holiday.name] ?? holiday.name, kind: festive ? 'festive' : 'closed', start, days: 1, ...(observed ? { detail: 'observed' } : {}) });
      }
    }
  }
  return rows.sort((a, b) => a.start.localeCompare(b.start) || a.country.localeCompare(b.country));
}
