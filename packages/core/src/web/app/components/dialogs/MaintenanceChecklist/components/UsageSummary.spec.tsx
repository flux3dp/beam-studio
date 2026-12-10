import React from 'react';

import { render } from '@testing-library/react';

import { useMaintenanceUsageStore } from '@core/helpers/maintenance/usageStore';

const mockUseMaintenanceData = jest.fn();

jest.mock('../useMaintenanceData', () => ({
  useMaintenanceData: () => mockUseMaintenanceData(),
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import UsageSummary from './UsageSummary';

const usage = (extra = {}) => ({
  completedJobs: 3,
  operatingDays: 1,
  runningSeconds: 900,
  trackingSince: '2026-12-10T01:00:00.000Z',
  version: 2 as const,
  ...extra,
});

const show = (selection: object | undefined, record?: object) => {
  mockUseMaintenanceData.mockReturnValue({ record, selection });

  return render(<UsageSummary />);
};

describe('UsageSummary (PRD §7.2)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
  });

  it('shows where and since when usage is observed, and the three totals', () => {
    const { container } = show({ key: 'FBB2TEST0004', model: 'fbb2' }, { tasks: {}, usage: usage() });

    expect(container).toHaveTextContent('Observed on this computer · Since Dec 10');
    expect(container).toHaveTextContent('3 completed jobs · 1 operating day · 15 m running');
  });

  it('uses singular forms and the browser wording on the web', () => {
    mockIsWeb.mockReturnValue(true);

    const { container } = show(
      { key: 'K', model: 'fbb2' },
      { tasks: {}, usage: usage({ completedJobs: 1, operatingDays: 2, runningSeconds: 3700 }) },
    );

    expect(container).toHaveTextContent('Observed in this browser');
    expect(container).toHaveTextContent('1 completed job · 2 operating days · 1 h 1 m running');
  });

  it('never shows zero hours for a machine with no observations', () => {
    const { container } = show(
      { key: 'K', model: 'fbb2' },
      { tasks: {}, usage: usage({ completedJobs: 0, operatingDays: 0, runningSeconds: 0 }) },
    );

    expect(container).toHaveTextContent('No jobs observed yet.');
    expect(container).not.toHaveTextContent('running');
  });

  it('says no jobs were observed for a known machine without a record', () => {
    const { container } = show({ key: 'K', model: 'fbb2', nickname: 'Lab' }, undefined);

    expect(container).toHaveTextContent('Observed on this computer');
    expect(container).toHaveTextContent('No jobs observed yet.');
  });

  it('gives a bare model the connection hint instead of totals', () => {
    const { container } = show({ key: 'model:fbb2', model: 'fbb2' }, { tasks: {}, usage: usage() });

    expect(container).toHaveTextContent('Connect this machine to track usage.');
    expect(container).not.toHaveTextContent('completed');
  });

  it('labels partial coverage and a failed save', () => {
    useMaintenanceUsageStore.getState().setSaveError('K', true);

    const { container, getByRole } = show({ key: 'K', model: 'fbb2' }, { tasks: {}, usage: usage({ partial: true }) });

    expect(container).toHaveTextContent('Some running time could not be observed.');
    expect(getByRole('alert')).toHaveTextContent("Couldn't save usage for this job.");
  });

  it('renders nothing without a selection', () => {
    const { container } = show(undefined);

    expect(container).toBeEmptyDOMElement();
  });
});
