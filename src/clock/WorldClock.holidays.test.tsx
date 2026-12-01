import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsProvider } from '../analytics/AnalyticsProvider';
import { createMockAnalyticsService } from '../analytics/mockAnalyticsService';
import { WorldClock } from './WorldClock';
import { NEO_HOME_CITY, NEO_WORLD_CITIES } from './defaultCities';
import { NEO_MARK_OUTLINE } from './geometry';

vi.mock('../theme', async importOriginal => {
  const actual = await importOriginal<typeof import('../theme')>();
  return { ...actual, CLOCK_THEME: actual.CLOCK_THEMES.neo };
});
beforeEach(() => vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true })));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function face(iso: string, offset = 0, count = 6) {
  return render(<AnalyticsProvider service={createMockAnalyticsService()}><WorldClock
    now={new Date(iso)} previewOffsetMs={offset} home={NEO_HOME_CITY}
    rings={Array.from({ length: count - 1 }, (_, i) => ({ ...NEO_WORLD_CITIES[i % 5], id: `ring-${i}` }))}
    meetings={[]} mode="view" onSetMode={vi.fn()} onShare={vi.fn()} isMenuExpanded={false}
    onMenuExpandedChange={vi.fn()} onRemoveLocation={vi.fn()} onReorder={vi.fn()}
    onUpdateLocation={vi.fn()} onSetHome={vi.fn()} isFindResultActive
    findResultStatusById={{ 'ring-0': 'stretched' }}
  /></AnalyticsProvider>);
}

describe('Neo holiday face', () => {
  it.each([1, 5, 8])('lights the shamash and the rightmost %i candles', night => {
    const { container } = face(`2026-12-${String(night + 3).padStart(2, '0')}T16:30:00Z`);
    const lights = screen.getByTestId('hanukkiah').querySelectorAll('circle');
    expect(lights).toHaveLength(9);
    expect([...lights].filter(light => light.getAttribute('data-lit') === 'true')).toHaveLength(night + 1);
    expect(lights[0].getAttribute('data-lit')).toBe('true');
    for (let i = 1; i <= 8; i++) expect(lights[i].getAttribute('data-lit')).toBe(String(i > 8 - night));
    expect(screen.getByRole('status').textContent).toContain(`Hanukkah, night ${night}`);
    expect(container.querySelectorAll(`path[d="${NEO_MARK_OUTLINE}"]`).length).toBeGreaterThanOrEqual(6);
    expect(container.querySelector('[class*="glassDisc"]')).toBeNull();
    expect(screen.queryByTestId('neo-mark-trail')).toBeNull();
  });
  it('uses the scrubbed instant at the 18:00 boundary', () => {
    face('2026-12-04T15:59:59Z', 1000);
    expect(screen.getByTestId('hanukkiah').getAttribute('data-night')).toBe('1');
  });
  it('makes Christmas hollow and prevents a stretched closed ring', () => {
    const { container } = face('2026-12-25T15:00:00Z');
    expect(container.querySelectorAll('path[data-holiday-state="closed"]')).toHaveLength(5);
    expect(container.querySelector('path[data-fit-status="stretched"]')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Boston 10:00, closed for Christmas Day');
  });
  it('falls back to circles at eight rings', () => {
    const { container } = face('2026-12-01T14:00:00Z', 0, 8);
    expect(container.querySelectorAll('circle[r="160"]')).toHaveLength(1);
    expect(container.querySelector('[class*="glassDisc"]')).not.toBeNull();
  });
});
