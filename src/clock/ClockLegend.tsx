import { CLOCK_THEME, STRETCHED_ARC_DASH } from '../theme';
import styles from './ClockLegend.module.css';

export function ClockLegend({ color }: { color: string }) {
  const stroke = CLOCK_THEME.ringColor ?? color;
  return (
    <ul className={styles.legend} aria-label="Clock legend" style={{ color: CLOCK_THEME.outOfHoursLabel }}>
      <li><svg viewBox="0 0 108 36" aria-hidden="true"><line x1="8" y1="18" x2="100" y2="18" stroke={stroke} strokeWidth={CLOCK_THEME.ringWidth} strokeLinecap="round" /></svg>Working hours</li>
      <li><svg viewBox="0 0 108 36" aria-hidden="true"><line x1="8" y1="18" x2="100" y2="18" stroke={stroke} strokeWidth={CLOCK_THEME.ringWidth} strokeLinecap="round" strokeDasharray={STRETCHED_ARC_DASH} /></svg>Within an hour</li>
      <li><svg viewBox="0 0 108 36" aria-hidden="true"><line x1="8" y1="18" x2="100" y2="18" stroke={CLOCK_THEME.ringTrack} strokeWidth={CLOCK_THEME.ringTrackWidth} /></svg>Off hours</li>
      <li><svg viewBox="0 0 36 12" aria-hidden="true"><circle cx="18" cy="6" r="3" fill="var(--color-bg)" stroke={CLOCK_THEME.outOfHoursDot} strokeWidth="1" /></svg>Closed today</li>
    </ul>
  );
}
