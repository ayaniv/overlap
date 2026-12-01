import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CLOCK_THEMES } from '../theme';
import { ClockLegend } from './ClockLegend';
const selected = vi.hoisted(() => ({ name: 'neo' as 'neo' | 'original' }));
vi.mock('../theme', async original => {
  const actual = await original<typeof import('../theme')>();
  return { ...actual, get CLOCK_THEME() { return actual.CLOCK_THEMES[selected.name]; } };
});
afterEach(cleanup);
it.each(['neo', 'original'] as const)('uses %s strokes and keeps all three explanations visible', name => {
  selected.name = name;
  const { container } = render(<ClockLegend color="#FB7185" />);
  const theme = CLOCK_THEMES[name];
  expect(screen.getByRole('list', { name: 'Clock legend' }).children).toHaveLength(3);
  for (const text of ['Working hours', 'Within an hour', 'Off hours']) expect(screen.getByText(text)).toBeTruthy();
  const lines = container.querySelectorAll('line');
  expect(lines[0].getAttribute('stroke')).toBe(theme.ringColor ?? '#FB7185');
  expect(lines[0].getAttribute('stroke-width')).toBe(String(theme.ringWidth));
  expect(lines[1].getAttribute('stroke-dasharray')).toBe('22 13');
  expect(lines[2].getAttribute('stroke')).toBe(theme.ringTrack);
  expect(lines[2].getAttribute('stroke-width')).toBe(String(theme.ringTrackWidth));
  expect(screen.queryByText('Closed today')).toBeNull();
  expect(container.querySelector('circle')).toBeNull();
  expect(container.querySelector('[role="status"]')).toBeNull();
});
