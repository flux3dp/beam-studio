import React from 'react';

import { render } from '@testing-library/react';

import { CanvasContext } from '@core/app/contexts/CanvasContext';

jest.mock('@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist', () => ({
  showMaintenanceChecklist: jest.fn(),
}));
jest.mock('@core/app/constants/maintenance', () => ({ getScheduleForModel: () => ({}) }));

const mockEssentialCounts = jest.fn();

jest.mock('@core/helpers/maintenance/essentialCounts', () => ({
  essentialCounts: (...args: unknown[]) => mockEssentialCounts(...args),
}));
jest.mock('@core/helpers/maintenance/records', () => ({
  getPrimaryMaterial: () => undefined,
  machineKeyOf: () => 'key',
}));

import MaintenanceButton from './MaintenanceButton';

const renderButton = () =>
  render(
    <CanvasContext value={{ selectedDevice: { model: 'fbm1', serial: '1' } } as any}>
      <MaintenanceButton />
    </CanvasContext>,
  );

describe('MaintenanceButton', () => {
  test('describes the button as Overdue when an essential task is overdue', () => {
    mockEssentialCounts.mockReturnValue({ overdue: 1 });

    const { getByRole } = renderButton();

    expect(getByRole('button', { name: 'Maintenance Checklist' })).toHaveAccessibleDescription('Overdue');
  });

  test('has no description when nothing is overdue', () => {
    mockEssentialCounts.mockReturnValue({ overdue: 0 });

    const { getByRole } = renderButton();

    expect(getByRole('button', { name: 'Maintenance Checklist' })).not.toHaveAttribute('aria-describedby');
  });
});
