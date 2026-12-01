const CITY_CODES: Record<string, string> = {
  'tel aviv': 'TLV',
  'tel aviv yafo': 'TLV',
  boston: 'BOS',
  'new york': 'NYC',
  'new york city': 'NYC',
  'san francisco': 'SF',
  london: 'LON',
  denver: 'DEN',
  chicago: 'CHI',
  washington: 'DC',
  'washington dc': 'DC',
  sydney: 'SYD',
  berlin: 'BER',
  paris: 'PAR',
  tokyo: 'TYO',
  singapore: 'SIN',
  jerusalem: 'JRS',
  'los angeles': 'LA',
  seattle: 'SEA',
  toronto: 'TOR',
};

export function cityCode(label: string): string {
  const normalized = label.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[.,]/g, '').replace(/[-–]/g, ' ').trim().replace(/\s+/g, ' ');
  if (Object.hasOwn(CITY_CODES, normalized)) return CITY_CODES[normalized];
  return ([...normalized.replace(/[^\p{Letter}\p{Number}]/gu, '')].slice(0, 3).join('').toUpperCase() || 'LOC');
}
