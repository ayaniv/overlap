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

function face(iso: string, offset = 0, count = 6, showLegend = true) {
  return render(<AnalyticsProvider service={createMockAnalyticsService()}><WorldClock
    showLegend={showLegend}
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
  it.each(['24', '25'])('removes working arcs for closed US offices on December %s', day => {
    const { container } = face(`2026-12-${day}T15:00:00Z`);
    expect(container.querySelectorAll('path[data-holiday-state="closed"]')).toHaveLength(0);
    expect(container.querySelectorAll('circle[data-holiday-state="closed"]')).toHaveLength(day === '25' ? 6 : 5);
    expect(container.querySelectorAll('path[data-holiday-state]')).toHaveLength(day === '25' ? 0 : 1);
    expect(container.querySelectorAll('[class*=holidayStar]')).toHaveLength(5);
    expect(container.querySelector('path[data-fit-status="stretched"]')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain(`Boston 10:00 AM, closed for Christmas ${day === '24' ? 'Eve' : 'Day'}`);
  });
  it('falls back to circles at eight rings', () => {
    const { container } = face('2026-12-01T14:00:00Z', 0, 8);
    expect(container.querySelectorAll('circle[r="160"]')).toHaveLength(1);
    expect(container.querySelector('[class*="glassDisc"]')).not.toBeNull();
  });
});

it('keeps separate fixed code/time slots across 9:59 to 10:00 and noon', () => {
  const boxes = [];
  for (const instant of ['2026-12-01T14:59:00Z', '2026-12-01T15:00:00Z', '2026-12-01T17:00:00Z']) {
    face(instant);
    const label = screen.getByTestId('ring-label-ring-4');
    expect(label.textContent).toContain('BOS');
    const slots = [...label.querySelectorAll('text')];
    expect(slots).toHaveLength(2);
    boxes.push(slots.map(slot => [label.getAttribute('transform'), slot.getAttribute('x'), slot.getAttribute('textLength')]));
    expect(slots[1].textContent).toHaveLength(8);
    expect(slots[1].getAttribute('textLength')).toBe('76');
    cleanup();
  }
  expect(boxes[1]).toEqual(boxes[0]);
  expect(boxes[2]).toEqual(boxes[0]);
});

it('does not highlight the full home outline during office overlap', () => {
  const { container } = face('2026-12-01T14:00:00Z');
  const home = screen.getByTestId('neo-mark');
  expect(home.querySelectorAll('path')).toHaveLength(1);
  expect(home.querySelector('path')?.getAttribute('stroke')).toBe('rgba(0, 172, 223, 0.18)');
  expect(container.querySelector('[class*="neoMarkGlow"]')).toBeNull();
  expect(screen.getByTestId('center-local-label').textContent).toBe('TLV');
  expect(screen.getByRole('status').textContent).toContain('Tel Aviv local time 4:00 PM');
});

it('removes the home working arc on an Israeli closed holiday', () => {
  const { container } = face('2026-09-21T12:00:00Z');
  expect(container.querySelectorAll('path[data-holiday-state="closed"]')).toHaveLength(0);
  expect(container.querySelectorAll('circle[data-holiday-state="closed"]')).toHaveLength(1);
  expect(container.querySelectorAll('path[data-holiday-state]')).toHaveLength(5);
  expect(screen.getByRole('status').textContent).toContain('closed for Yom Kippur');
});

it.each(['2026-12-01T19:06:00Z', '2026-12-24T19:06:00Z'])('keeps the three legend entries stable at %s', instant => {
  face(instant);
  const legend = screen.getByRole('list', { name: 'Clock legend' });
  expect([...legend.children].map(entry => entry.textContent)).toEqual(['Working hours', '1-hour stretch', 'Off hours']);
});

it('hides the legend when the saved setting is off', () => {
  face('2026-12-01T19:06:00Z', 0, 6, false);
  expect(screen.queryByRole('list', { name: 'Clock legend' })).toBeNull();
});
