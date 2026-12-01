import { expect, it } from 'vitest';
import { cityCode } from './cityCode';

it('uses explicit city codes and a three-letter fallback', () => {
  for (const [city, code] of [['Tel Aviv', 'TLV'], ['Boston', 'BOS'], ['New York', 'NYC'], ['San Francisco', 'SF'], ['London', 'LON'], ['Washington, D.C.', 'DC'], ['São Paulo', 'SAO'], ['Reykjavik', 'REY'], ['constructor', 'CON'], ['', 'LOC']]) {
    expect(cityCode(city)).toBe(code);
  }
});
