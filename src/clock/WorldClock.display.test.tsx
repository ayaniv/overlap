import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsProvider } from '../analytics/AnalyticsProvider';
import { createMockAnalyticsService } from '../analytics/mockAnalyticsService';
import { WorldClock } from './WorldClock';
import { NEO_HOME_CITY, NEO_WORLD_CITIES } from './defaultCities';
import type { DisplaySettings } from './types';
import { NEO_MARK_STAR } from './geometry';
import { NEO_HOME_SCALE, NEO_STAR_FILL_OPACITY, neoTransform } from './neoRing';

const theme = vi.hoisted(() => ({ name: 'original' as 'original' | 'neo' }));
vi.mock('../theme', async importOriginal => {
  const actual = await importOriginal<typeof import('../theme')>();
  return { ...actual, get CLOCK_THEME() { return actual.CLOCK_THEMES[theme.name]; } };
});
beforeEach(() => vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true })));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function face(settings: Partial<DisplaySettings> = {}, count = 6) {
  return render(<AnalyticsProvider service={createMockAnalyticsService()}><WorldClock
    now={new Date('2026-12-01T14:05:00Z')} home={NEO_HOME_CITY}
    rings={Array.from({ length: count - 1 }, (_, i) => ({ ...NEO_WORLD_CITIES[i % 5], id: `ring-${i}` }))}
    meetings={[]} mode="view" onSetMode={vi.fn()} onShare={vi.fn()} isMenuExpanded={false}
    onMenuExpandedChange={vi.fn()} onRemoveLocation={vi.fn()} onReorder={vi.fn()}
    onUpdateLocation={vi.fn()} onSetHome={vi.fn()} {...settings}
  /></AnalyticsProvider>);
}

for (const name of ['original', 'neo'] as const) describe(`${name} display`, () => {
  beforeEach(() => { theme.name = name; });
  it('uses its theme defaults, including the circle fallback', () => {
    for (const count of [6, 8]) {
      const { container } = face({}, count);
      expect(screen.getByTestId('center-local-label').textContent).toBe(name === 'original' ? 'TEL AVIV' : 'TLV');
      expect(screen.getByTestId('ring-label-ring-0').textContent).toContain(name === 'original' ? 'San Francisco06:05' : 'SF');
      expect(screen.getByRole('status').textContent).toContain(`Tel Aviv local time ${name === 'original' ? '16:05' : '4:05 PM'}`);
      if (name === 'original') {
        expect(container.querySelector('textPath[textLength]')).toBeNull();
        expect(container.querySelector('[class*="centerTime"]')?.textContent).toBe('16:05');
      }
      cleanup();
    }
  });
  it.each(['12h', '24h'] as const)('uses an explicit %s time choice with either label choice', timeFormat => {
    for (const cityLabels of ['short', 'full'] as const) {
      face({ timeFormat, cityLabels });
      expect(screen.getByTestId('center-local-label').textContent).toBe(cityLabels === 'short' ? 'TLV' : 'TEL AVIV');
      const label = screen.getByTestId('ring-label-ring-0').textContent;
      expect(label).toContain(cityLabels === 'short' ? 'SF' : 'San Francisco');
      expect(label).toContain(timeFormat === '12h' ? '6:05 AM' : '06:05');
      expect(screen.getByRole('status').textContent).toContain(`Tel Aviv local time ${timeFormat === '12h' ? '4:05 PM' : '16:05'}`);
      cleanup();
    }
  });
});

describe('the logo star behind the time', () => {
  it('fills the Neo face with the star at the home ring scale, with no edge, under the centre text', () => {
    theme.name = 'neo';
    face();
    const star = screen.getByTestId('neo-star');
    expect(star.getAttribute('d')).toBe(NEO_MARK_STAR);
    expect(star.getAttribute('transform')).toBe(neoTransform(NEO_HOME_SCALE));
    expect(star.getAttribute('fill-opacity')).toBe(String(NEO_STAR_FILL_OPACITY));
    expect(star.getAttribute('stroke')).toBeNull();
    const label = screen.getByTestId('center-local-label');
    expect(star.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it.each([['original', 6], ['neo', 8]] as const)('leaves it out of the %s theme at %i rings', (name, count) => {
    theme.name = name;
    face({}, count);
    expect(screen.queryByTestId('neo-star')).toBeNull();
  });
});
