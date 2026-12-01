import { useEffect, useState } from 'react';

export const DEFAULT_IDLE_TIMEOUT_MS = 8000;

// pointermove covers both mouse movement and hover; pointerdown covers clicks
// and taps; touchstart is kept alongside pointerdown for older/non-unified
// touch handling; keydown and focusin cover keyboard interaction
const ACTIVITY_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'focusin'] as const;

// drives an ambient "wall display" mode: after `timeoutMs` of no user activity,
// the caller can fade out interactive chrome so the clock reads as a clean
// ambient display instead of an app waiting for input; any activity (a touch,
// a keystroke, moving/hovering the pointer) immediately clears it again.
// `initialIdle` lets a caller start already in that ambient state (e.g. a portrait
// desktop/kiosk display, where there's nobody at arm's reach yet) instead of
// waiting out the first `timeoutMs` — activity still clears it exactly the
// same way from there.
export function useIsIdle(timeoutMs: number = DEFAULT_IDLE_TIMEOUT_MS, initialIdle: boolean = false): boolean {
  const [isIdle, setIsIdle] = useState(initialIdle);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    const scheduleIdle = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setIsIdle(true), timeoutMs);
    };

    const handleActivity = () => {
      setIsIdle(false);
      scheduleIdle();
    };

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, handleActivity);
    }
    scheduleIdle();

    return () => {
      clearTimeout(timer);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleActivity);
      }
    };
  }, [timeoutMs]);

  return isIdle;
}
