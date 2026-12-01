import { neoOrbitPath } from './neoRing';
import { useEffect } from 'react';
import type { RefObject } from 'react';
import { CENTER, handAngle } from './geometry';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const REDUCED_MOTION_INTERVAL_MS = 1000;

// Owns the animated DOM attribute between React renders. Circles rotate the
// group; Neo rings update the path by cumulative length. The caller supplies
// only the initial value, so its once-a-second renders do not reset the motion.
// Reduced motion uses one update per second.
export function useSweepAngle(elementRef: RefObject<SVGGElement | null>, neo = false): void {
  useEffect(() => {
    const setAngle = () => {
      const node = elementRef.current;
      if (node) {
        if (neo) {
          node.removeAttribute('transform');
          node.querySelector('path')?.setAttribute('d', neoOrbitPath((Date.now() % 60000) / 1000));
          return;
        }
        node.setAttribute('transform', `rotate(${handAngle(new Date()).toFixed(3)} ${CENTER} ${CENTER})`);
      }
    };

    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) {
      setAngle();
      const id = setInterval(setAngle, REDUCED_MOTION_INTERVAL_MS);
      return () => clearInterval(id);
    }

    let frameId: number;
    const tick = () => {
      setAngle();
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frameId);
  }, [elementRef, neo]);
}
