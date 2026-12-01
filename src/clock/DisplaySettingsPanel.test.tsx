import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { DisplaySettingsPanel } from './DisplaySettingsPanel';

it('exposes labelled format and city controls with explicit choices', async () => {
  const onChange = vi.fn();
  render(<DisplaySettingsPanel timeFormat="24h" cityLabels="full" onChange={onChange} />);
  const user = userEvent.setup();
  expect((screen.getByLabelText('Time format') as HTMLSelectElement).value).toBe('24h');
  expect((screen.getByLabelText('City labels') as HTMLSelectElement).value).toBe('full');
  await user.selectOptions(screen.getByLabelText('Time format'), '12h');
  expect(onChange).toHaveBeenLastCalledWith({ timeFormat: '12h' });
  await user.selectOptions(screen.getByLabelText('City labels'), 'short');
  expect(onChange).toHaveBeenLastCalledWith({ cityLabels: 'short' });
});
