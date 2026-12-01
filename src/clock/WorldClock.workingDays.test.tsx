import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WorldClock } from './WorldClock';
import { AnalyticsProvider } from '../analytics/AnalyticsProvider';
import { createMockAnalyticsService } from '../analytics/mockAnalyticsService';

const selected = vi.hoisted(() => ({ name: 'neo' as 'neo' | 'original' }));
vi.mock('../theme', async original => {
  const actual = await original<typeof import('../theme')>();
  return { ...actual, get CLOCK_THEME() { return actual.CLOCK_THEMES[selected.name]; } };
});
beforeEach(() => vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true })));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const home = { id: 'il', label: 'Tel Aviv', timezoneId: 'Asia/Jerusalem', countryCode: 'IL', color: '#ffffff', workStart: 9, workEnd: 18 };
const boston = { ...home, id: 'us', label: 'Boston', timezoneId: 'America/New_York', countryCode: 'US' };
function face(instant: string, offset = 0, find = false) {
  return render(<AnalyticsProvider service={createMockAnalyticsService()}><WorldClock
    now={new Date(instant)} previewOffsetMs={offset} home={home} rings={[boston]} meetings={[]}
    mode="view" onSetMode={vi.fn()} onShare={vi.fn()} isMenuExpanded={false}
    onMenuExpandedChange={vi.fn()} onRemoveLocation={vi.fn()} onReorder={vi.fn()}
    onUpdateLocation={vi.fn()} onSetHome={vi.fn()} isFindResultActive={find}
    findResultStatusById={{ il: 'stretched', us: 'stretched' }}
  /></AnalyticsProvider>);
}
it.each(['neo', 'original'] as const)('%s closes weekend rings and suppresses stretch', theme => {
  selected.name = theme;
  for (const [instant, city] of [['2026-12-18T15:00:00Z', 'Tel Aviv'], ['2026-12-20T15:00:00Z', 'Boston']]) {
    for (const find of [false, true]) {
      const { container } = face(instant, 0, find);
      expect(container.querySelectorAll('circle[data-holiday-state="closed"]')).toHaveLength(1);
      expect(container.querySelectorAll('path[data-holiday-state="closed"]')).toHaveLength(0);
      expect(container.querySelectorAll('path[data-holiday-state]')).toHaveLength(1);
      const closed = container.querySelector('circle[data-holiday-state="closed"]');
      expect(closed?.getAttribute('fill')).toBe('var(--color-bg)');
      expect(screen.getByRole('status').textContent).toContain('1/2 teams available');
      expect(screen.getByRole('status').textContent).toMatch(new RegExp(`${city} [^.]+, off hours`));
      expect(container.textContent).not.toContain('Weekend');
      cleanup();
    }
  }
});
it('uses the scrubbed instant across local midnight', () => {
  const { container } = face('2026-12-17T21:59:59Z', 1000, true);
  expect(container.querySelectorAll('circle[data-holiday-state="closed"]')).toHaveLength(1);
  expect(screen.getByRole('status').textContent).toContain('Tel Aviv');
});
it('keeps festive names without claiming that they caused weekend closure', () => {
  face('2026-12-04T16:30:00Z');
  expect(screen.getByRole('status').textContent).toContain('Hanukkah, night 1');
  expect(screen.getByRole('status').textContent).not.toContain('closed for Hanukkah');
});
