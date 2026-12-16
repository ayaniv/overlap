import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsProvider } from '../analytics/AnalyticsProvider';
import { createMockAnalyticsService } from '../analytics/mockAnalyticsService';
import { encodeConfig } from '../clock/shareCodec';
import type { ClockConfig } from '../clock/types';
import { DEFAULT_CONFIG, parseHashConfig, parseStoredConfig, resolveInitialConfig, useClockConfig } from './useClockConfig';

const SAMPLE_CONFIG: ClockConfig = {
  home: { id: 'tel-aviv', label: 'Tel Aviv', timezoneId: 'Asia/Jerusalem', color: '#38BDF8', workStart: 9, workEnd: 18 },
  rings: [{ id: 'san-francisco', label: 'San Francisco', timezoneId: 'America/Los_Angeles', color: '#FB7185', workStart: 9, workEnd: 18 }],
  meetings: [],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseHashConfig', () => {
  it('decodes a `#c=` hash into a config', () => {
    const hash = `#c=${encodeConfig(SAMPLE_CONFIG)}`;
    expect(parseHashConfig(hash)).toEqual(SAMPLE_CONFIG);
  });

  it('returns null for a hash without the c= payload', () => {
    expect(parseHashConfig('#')).toBeNull();
    expect(parseHashConfig('')).toBeNull();
    expect(parseHashConfig('#other=value')).toBeNull();
  });

  it('returns null for an empty payload', () => {
    expect(parseHashConfig('#c=')).toBeNull();
  });
});

describe('parseStoredConfig', () => {
  it('parses a valid JSON string', () => {
    expect(parseStoredConfig(JSON.stringify(SAMPLE_CONFIG))).toEqual(SAMPLE_CONFIG);
  });

  it('returns null for null input', () => {
    expect(parseStoredConfig(null)).toBeNull();
  });

  it('returns null and logs an error for corrupt JSON', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(parseStoredConfig('{not valid json')).toBeNull();
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it('returns null and logs an error for valid JSON with the wrong shape', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(parseStoredConfig(JSON.stringify({ foo: 'bar' }))).toBeNull();
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});

describe('resolveInitialConfig', () => {
  it('prefers the URL hash over localStorage', () => {
    const otherConfig: ClockConfig = { ...SAMPLE_CONFIG, home: { ...SAMPLE_CONFIG.home, label: 'Other' } };
    const hash = `#c=${encodeConfig(SAMPLE_CONFIG)}`;
    expect(resolveInitialConfig(hash, JSON.stringify(otherConfig))).toEqual(SAMPLE_CONFIG);
  });

  it('falls back to localStorage when there is no hash', () => {
    expect(resolveInitialConfig('', JSON.stringify(SAMPLE_CONFIG), true)).toEqual(SAMPLE_CONFIG);
  });

  it('falls back to defaults when neither hash nor storage has data', () => {
    expect(resolveInitialConfig('', null)).toEqual(DEFAULT_CONFIG);
  });

  it('falls back to defaults when both hash and storage are corrupt', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(resolveInitialConfig('#c=not-valid', '{not valid json')).toEqual(DEFAULT_CONFIG);
  });

  it('skips localStorage in a wall-clock build, so the bare URL shows the defaults', () => {
    expect(resolveInitialConfig('', JSON.stringify(SAMPLE_CONFIG), false)).toEqual(DEFAULT_CONFIG);
  });

  it('still takes the URL hash in a wall-clock build', () => {
    expect(resolveInitialConfig(`#c=${encodeConfig(SAMPLE_CONFIG)}`, null, false)).toEqual(SAMPLE_CONFIG);
  });
});

describe('useClockConfig — shared_config_loaded analytics event', () => {
  afterEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('fires shared_config_loaded when the initial config was loaded from a share link', async () => {
    window.history.replaceState(null, '', `#c=${encodeConfig(SAMPLE_CONFIG)}`);
    const analytics = createMockAnalyticsService();

    renderHook(() => useClockConfig(), {
      wrapper: ({ children }) => <AnalyticsProvider service={analytics}>{children}</AnalyticsProvider>,
    });

    await waitFor(() =>
      expect(analytics.trackEvent).toHaveBeenCalledWith('shared_config_loaded', {
        location_count: SAMPLE_CONFIG.rings.length + 1,
        has_meetings: SAMPLE_CONFIG.meetings.length > 0,
      }),
    );
  });

  it('does not fire shared_config_loaded when there is no share link in the hash', () => {
    const analytics = createMockAnalyticsService();

    renderHook(() => useClockConfig(), {
      wrapper: ({ children }) => <AnalyticsProvider service={analytics}>{children}</AnalyticsProvider>,
    });

    expect(analytics.trackEvent).not.toHaveBeenCalled();
  });
});

it('saves the legend preference and restores it from storage or a share link', async () => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  const wrapper = ({ children }: { children: import('react').ReactNode }) => <AnalyticsProvider service={createMockAnalyticsService()}>{children}</AnalyticsProvider>;
  const { result, unmount } = renderHook(() => useClockConfig(), { wrapper });
  expect(result.current.config.showLegend ?? true).toBe(true);
  await act(async () => result.current.setShowLegend(false));
  const stored = window.localStorage.getItem('overlap:config:v1');
  expect(parseStoredConfig(stored)?.showLegend).toBe(false);
  expect(parseHashConfig(`#c=${encodeConfig(result.current.config)}`)?.showLegend).toBe(false);
  unmount();
  const restored = renderHook(() => useClockConfig(), { wrapper });
  expect(restored.result.current.config.showLegend).toBe(false);
  restored.unmount();
  window.localStorage.clear();
});

it('rejects a non-boolean legend preference from saved configuration', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(parseStoredConfig(JSON.stringify({ ...SAMPLE_CONFIG, showLegend: 'false' }))).toBeNull();
  expect(error).toHaveBeenCalled();
});

it('persists display choices and includes them in shared links', async () => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  const wrapper = ({ children }: { children: React.ReactNode }) => <AnalyticsProvider service={createMockAnalyticsService()}>{children}</AnalyticsProvider>;
  const first = renderHook(() => useClockConfig(), { wrapper });
  act(() => first.result.current.setShowLegend(false));
  act(() => first.result.current.updateDisplaySettings({ timeFormat: '12h', cityLabels: 'short' }));
  const expected = { timeFormat: '12h', cityLabels: 'short', showLegend: false };
  await waitFor(() => expect(parseStoredConfig(window.localStorage.getItem('overlap:config:v1'))).toMatchObject(expected));
  expect(parseHashConfig(window.location.hash)).toMatchObject(expected);
  first.unmount();
  window.history.replaceState(null, '', '/');
  const second = renderHook(() => useClockConfig(), { wrapper });
  expect(second.result.current.config).toMatchObject(expected);
  second.unmount();
  window.localStorage.clear();
});
