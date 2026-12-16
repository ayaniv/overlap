import { useCallback, useEffect, useState } from 'react';
import { useAnalytics } from '../analytics/AnalyticsProvider';
import { addLocationOp, addMeetingOp, removeLocationOp, removeMeetingOp, reorderLocationsOp, setHomeOp, updateLocationOp } from '../clock/configOps';
import { isValidClockConfig } from '../clock/configValidation';
import { DEFAULT_HOME_CITY, DEFAULT_WORLD_CITIES, NEO_HOME_CITY, NEO_WORLD_CITIES } from '../clock/defaultCities';
import { CLOCK_THEME } from '../theme';
import { decodeConfig, encodeConfig, HASH_PREFIX } from '../clock/shareCodec';
import type { ClockConfig, DisplaySettings, Location, Meeting } from '../clock/types';

export const CONFIG_STORAGE_KEY = 'overlap:config:v1';

const NEO_DEFAULTS = CLOCK_THEME.defaultCities === 'neo';

export const DEFAULT_CONFIG: ClockConfig = {
  home: NEO_DEFAULTS ? NEO_HOME_CITY : DEFAULT_HOME_CITY,
  rings: NEO_DEFAULTS ? NEO_WORLD_CITIES : DEFAULT_WORLD_CITIES,
  meetings: [],
};

// pure: extracts and decodes the `#c=` share payload from a location.hash string
export function parseHashConfig(hash: string): ClockConfig | null {
  if (!hash.startsWith(HASH_PREFIX)) return null;
  const encoded = hash.slice(HASH_PREFIX.length);
  if (!encoded) return null;
  return decodeConfig(encoded);
}

// pure: parses the raw localStorage value, logging (not throwing) on corrupt
// or wrong-shape data (e.g. left over from an older schema version)
export function parseStoredConfig(raw: string | null): ClockConfig | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidClockConfig(parsed)) {
      console.error('overlap: stored config has the wrong shape', parsed);
      return null;
    }
    return parsed;
  } catch (err) {
    console.error('overlap: failed to parse stored config', err);
    return null;
  }
}

// pure: URL hash wins over localStorage, which wins over the built-in defaults. A wall-clock
// build skips localStorage: a screen that saved an older config would otherwise keep it and
// not show the built-in one.
export function resolveInitialConfig(hash: string, storedRaw: string | null, useStored: boolean = !CLOCK_THEME.wallClock): ClockConfig {
  return parseHashConfig(hash) ?? (useStored ? parseStoredConfig(storedRaw) : null) ?? DEFAULT_CONFIG;
}

function persistConfig(config: ClockConfig): void {
  try {
    window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch (err) {
    console.error('overlap: failed to persist config to localStorage', err);
  }

  try {
    window.history.replaceState(null, '', `${HASH_PREFIX}${encodeConfig(config)}`);
  } catch (err) {
    console.error('overlap: failed to mirror config to the URL hash', err);
  }
}

export function useClockConfig() {
  const analytics = useAnalytics();

  // Detect if this session loaded config from a share link (hash present but no
  // matching localStorage config), computed once at mount so it's stable
  const [loadedFromShare] = useState<ClockConfig | null>(() => {
    const hashConfig = parseHashConfig(window.location.hash);
    if (!hashConfig) return null;
    let storedRaw: string | null = null;
    try {
      storedRaw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    } catch {
      // ignore
    }
    return parseStoredConfig(storedRaw) ? null : hashConfig;
  });

  const [config, setConfig] = useState<ClockConfig>(() => {
    let storedRaw: string | null = null;
    try {
      storedRaw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    } catch (err) {
      console.error('overlap: failed to read stored config', err);
    }
    return resolveInitialConfig(window.location.hash, storedRaw);
  });

  useEffect(() => {
    if (loadedFromShare) {
      analytics.trackEvent('shared_config_loaded', {
        location_count: loadedFromShare.rings.length + 1,
        has_meetings: loadedFromShare.meetings.length > 0,
      });
    }
  }, [loadedFromShare, analytics]);

  useEffect(() => {
    persistConfig(config);
  }, [config]);

  const setShowLegend = useCallback((showLegend: boolean) => {
    setConfig(prev => ({ ...prev, showLegend }));
  }, []);

  const setHome = useCallback((home: Location) => {
    setConfig((prev) => setHomeOp(prev, home));
  }, []);

  const addLocation = useCallback((location: Location) => {
    setConfig((prev) => addLocationOp(prev, location));
  }, []);

  const removeLocation = useCallback((id: string) => {
    setConfig((prev) => removeLocationOp(prev, id));
  }, []);

  const updateLocation = useCallback((id: string, patch: Partial<Location>) => {
    setConfig((prev) => updateLocationOp(prev, id, patch));
  }, []);

  const addMeeting = useCallback((meeting: Meeting) => {
    setConfig((prev) => addMeetingOp(prev, meeting));
  }, []);

  const removeMeeting = useCallback((id: string) => {
    setConfig((prev) => removeMeetingOp(prev, id));
  }, []);

  const reorder = useCallback((orderedIds: string[]) => {
    setConfig((prev) => reorderLocationsOp(prev, orderedIds));
  }, []);

  const updateDisplaySettings = useCallback((patch: Partial<DisplaySettings>) => {
    setConfig(prev => ({ ...prev, ...patch }));
  }, []);

  return { config, setShowLegend, updateDisplaySettings, setHome, addLocation, removeLocation, updateLocation, addMeeting, removeMeeting, reorder };
}
