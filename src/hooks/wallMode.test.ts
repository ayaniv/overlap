import { describe, expect, it } from 'vitest';
import { isWallMode, withoutWallParam } from './wallMode';

describe('isWallMode', () => {
  it.each(['?wall=true', '?wall=1', '?foo=bar&wall=true', '?wall=1&foo=bar'])('is true for %s', (search) => {
    expect(isWallMode(search, false)).toBe(true);
  });

  it.each(['', '?', '?wall', '?wall=', '?wall=false', '?wall=0', '?wall=yes', '?wall=TRUE', '?walls=true', '?foo=true'])(
    'is false for %j',
    (search) => {
      expect(isWallMode(search, false)).toBe(false);
    },
  );

  describe('in a wall-clock build', () => {
    it.each(['', '?', '?wall', '?wall=', '?wall=true', '?wall=1', '?wall=yes', '?foo=bar'])('is true for %j', (search) => {
      expect(isWallMode(search, true)).toBe(true);
    });

    it.each(['?wall=false', '?wall=0', '?foo=bar&wall=false'])('is false for %s', (search) => {
      expect(isWallMode(search, true)).toBe(false);
    });
  });

  it('reads the current page URL by default', () => {
    window.history.replaceState(null, '', '/?wall=true');
    expect(isWallMode()).toBe(true);
    window.history.replaceState(null, '', '/');
    expect(isWallMode()).toBe(false);
  });
});

describe('withoutWallParam', () => {
  it('drops wall but keeps the path, other params and the #c= share hash', () => {
    expect(withoutWallParam('https://overlapclock.com/planner?wall=true&ref=x#c=abc')).toBe('https://overlapclock.com/planner?ref=x#c=abc');
  });

  it('drops the whole query string when wall was the only param', () => {
    expect(withoutWallParam('https://overlapclock.com/?wall=1#c=abc')).toBe('https://overlapclock.com/#c=abc');
  });

  it('drops wall whatever its value, so even an "off" value never travels in a share link', () => {
    expect(withoutWallParam('https://overlapclock.com/?wall=false')).toBe('https://overlapclock.com/');
  });

  it('leaves a URL with no wall param unchanged', () => {
    expect(withoutWallParam('https://overlapclock.com/?ref=x#c=abc')).toBe('https://overlapclock.com/?ref=x#c=abc');
  });

  it('leaves an encoded query exactly as it was when there is no wall param', () => {
    expect(withoutWallParam('https://overlapclock.com/?q=a%20b&r=%2F#c=abc')).toBe('https://overlapclock.com/?q=a%20b&r=%2F#c=abc');
  });
});
