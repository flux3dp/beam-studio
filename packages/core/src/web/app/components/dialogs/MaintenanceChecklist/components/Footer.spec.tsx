import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { getStorage, setStorage } from '@core/app/stores/storageStore';

jest.mock('../useMaintenanceData', () => ({
  useMaintenanceData: () => ({ machineName: 'Lab', material: 'paper', record: undefined, schedule: undefined }),
}));
jest.mock('../printChecklist', () => jest.fn());

import Footer from './Footer';

describe('Footer reminder preference (PRD §7.2)', () => {
  beforeEach(() => {
    setStorage('should_remind_maintenance', undefined);
  });

  it('is on by default and turns reminders off for this profile', () => {
    const { getByRole } = render(<Footer />);
    const checkbox = getByRole('checkbox', { name: 'Show maintenance reminders after jobs' });

    expect(checkbox).toBeChecked();

    fireEvent.click(checkbox);

    expect(getStorage('should_remind_maintenance')).toBe(false);
  });

  it('shows a stored off preference', () => {
    setStorage('should_remind_maintenance', false);

    const { getByRole } = render(<Footer />);

    expect(getByRole('checkbox', { name: 'Show maintenance reminders after jobs' })).not.toBeChecked();
  });

  it('keeps History and Print / PDF', () => {
    const { getByRole } = render(<Footer />);

    expect(getByRole('button', { name: /History/ })).toBeInTheDocument();
    expect(getByRole('button', { name: /Print \/ PDF/ })).toBeInTheDocument();
  });
});
