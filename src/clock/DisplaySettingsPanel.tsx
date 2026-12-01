import type { DisplaySettings } from './types';
import styles from './DisplaySettingsPanel.module.css';

export function DisplaySettingsPanel({ timeFormat, cityLabels, onChange }: DisplaySettings & { onChange: (patch: Partial<DisplaySettings>) => void }) {
  return <fieldset className={styles.settings}>
    <legend>Clock display</legend>
    <label>Time format
      <select value={timeFormat} onChange={event => onChange({ timeFormat: event.target.value as DisplaySettings['timeFormat'] })}>
        <option value="12h">12-hour (AM/PM)</option>
        <option value="24h">24-hour</option>
      </select>
    </label>
    <label>City labels
      <select value={cityLabels} onChange={event => onChange({ cityLabels: event.target.value as DisplaySettings['cityLabels'] })}>
        <option value="short">Short codes</option>
        <option value="full">Full names</option>
      </select>
    </label>
  </fieldset>;
}
