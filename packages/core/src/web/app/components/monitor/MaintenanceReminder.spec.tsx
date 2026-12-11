import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import DeviceConstants from '@core/app/constants/device-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { getStorage, setStorage } from '@core/app/stores/storageStore';
import { newUsage } from '@core/helpers/maintenance/usageRecord';
import type { MaintenanceCompletion } from '@core/helpers/maintenance/usageStore';
import { useMaintenanceUsageStore } from '@core/helpers/maintenance/usageStore';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

const mockShowMaintenanceChecklist = jest.fn();

jest.mock('@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist', () => ({
  showMaintenanceChecklist: (...args: unknown[]) => mockShowMaintenanceChecklist(...args),
}));

import MaintenanceReminder from './MaintenanceReminder';

const { COMPLETED, PAUSED_FROM_RUNNING } = DeviceConstants.status;
const KEY = 'FBB2TEST0005';
const device = { model: 'fbb2', name: 'Lab B', serial: KEY, uuid: 'uuid-5' } as IDeviceInfo;

const completion = (overrides: Partial<MaintenanceCompletion> = {}): MaintenanceCompletion => ({
  crossedTaskIds: ['chassis', 'honeycomb'],
  day: '2026-12-10',
  eligibleTaskIds: ['chassis', 'honeycomb'],
  machineKey: KEY,
  remind: true,
  runId: 'run-1',
  ...overrides,
});

const renderCard = (stId = COMPLETED) =>
  render(
    <MonitorContext value={{ report: { st_id: stId } } as any}>
      <MaintenanceReminder device={device} />
    </MonitorContext>,
  );

const reminderDay = () => getStorage('maintenance-records')[KEY]?.usage?.lastReminderDay;

describe('MaintenanceReminder (PRD §7.1, M1, M2, M6)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // 12:00 on Dec 10 in Taipei, the test zone
    jest.useFakeTimers({ now: new Date('2026-12-10T04:00:00.000Z') });
    setStorage('maintenance-records', {
      [KEY]: {
        machineKey: KEY,
        model: 'fbb2',
        nickname: 'Lab B',
        tasks: {},
        usage: newUsage('2026-12-01T00:00:00.000Z'),
      },
    });
  });

  it('names the machine and the due tasks below the finished result, in a polite live region', () => {
    useMaintenanceUsageStore.getState().setCompletion(completion());

    const { getByRole, getByText } = renderCard();

    expect(getByText('Maintenance due on Lab B')).toBeInTheDocument();
    expect(getByText('Chassis Cleaning · Honeycomb Table Cleaning')).toBeInTheDocument();
    expect(getByText('Due after this job')).toBeInTheDocument();
    expect(getByRole('status')).toBeInTheDocument();
    expect(getByRole('button', { name: 'Open checklist' })).toBeInTheDocument();
    expect(getByRole('button', { name: 'Later' })).toBeInTheDocument();
    expect(reminderDay()).toBe('2026-12-10');
  });

  it('takes one impression per machine and day: a rerender, a remount or a second Dashboard shows nothing more', () => {
    useMaintenanceUsageStore.getState().setCompletion(completion());

    const first = renderCard();

    first.rerender(
      <MonitorContext value={{ report: { st_id: COMPLETED } } as any}>
        <MaintenanceReminder device={device} />
      </MonitorContext>,
    );
    expect(first.getAllByText('Maintenance due on Lab B')).toHaveLength(1);

    const second = renderCard();

    expect(second.container).not.toHaveTextContent('Maintenance due on Lab B');

    first.unmount();

    expect(renderCard().container).not.toHaveTextContent('Maintenance due on Lab B');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is not used up while the History tab hides the Job pane', () => {
    useMaintenanceUsageStore.getState().setCompletion(completion());

    const { container, rerender } = render(
      <MonitorContext value={{ mode: Mode.HISTORY, report: { st_id: COMPLETED } } as any}>
        <MaintenanceReminder device={device} />
      </MonitorContext>,
    );

    expect(reminderDay()).toBeUndefined();
    rerender(
      <MonitorContext value={{ mode: Mode.WORKING, report: { st_id: COMPLETED } } as any}>
        <MaintenanceReminder device={device} />
      </MonitorContext>,
    );
    expect(container).toHaveTextContent('Maintenance due on Lab B');
    expect(reminderDay()).toBe('2026-12-10');
  });

  it('shows nothing when the finished result is found again on a later day', () => {
    useMaintenanceUsageStore.getState().setCompletion(completion({ day: '2026-12-09' }));

    expect(renderCard().queryByRole('button', { name: 'Later' })).not.toBeInTheDocument();
    expect(reminderDay()).toBeUndefined();
  });

  it('appears again for an eligible job on a later day', () => {
    jest.setSystemTime(new Date('2026-12-11T04:00:00.000Z'));
    setStorage('maintenance-records', {
      [KEY]: {
        machineKey: KEY,
        model: 'fbb2',
        tasks: {},
        usage: { ...newUsage('2026-12-01T00:00:00.000Z'), lastReminderDay: '2026-12-10' },
      },
    });
    useMaintenanceUsageStore.getState().setCompletion(completion({ day: '2026-12-11', runId: 'run-2' }));

    expect(renderCard().getByText('Maintenance due on Lab B')).toBeInTheDocument();
  });

  it('has no card for a paused job, and takes no impression', () => {
    useMaintenanceUsageStore.getState().setCompletion(completion());

    expect(renderCard(PAUSED_FROM_RUNNING).queryByRole('button', { name: 'Later' })).not.toBeInTheDocument();
    expect(reminderDay()).toBeUndefined();
  });

  it('stays away while reminders are off, and nothing is used up', () => {
    useMaintenanceUsageStore.getState().setCompletion(completion({ remind: false }));

    expect(renderCard().queryByRole('button', { name: 'Later' })).not.toBeInTheDocument();
    expect(reminderDay()).toBeUndefined();
  });

  it('has no card when nothing became due through use', () => {
    useMaintenanceUsageStore.getState().setCompletion(completion({ crossedTaskIds: [], eligibleTaskIds: [] }));

    expect(renderCard().queryByRole('button', { name: 'Later' })).not.toBeInTheDocument();
  });

  it('opens the checklist of the machine that completed the job', () => {
    useMaintenanceUsageStore.getState().setCompletion(completion());

    const { getByRole } = renderCard();

    fireEvent.click(getByRole('button', { name: 'Open checklist' }));

    expect(mockShowMaintenanceChecklist).toHaveBeenCalledWith(KEY);
  });

  it('dismisses with Later and keeps the job result', () => {
    useMaintenanceUsageStore.getState().setCompletion(completion());

    const { getByRole, queryByRole } = renderCard();

    fireEvent.click(getByRole('button', { name: 'Later' }));

    expect(queryByRole('button', { name: 'Open checklist' })).not.toBeInTheDocument();
    expect(mockShowMaintenanceChecklist).not.toHaveBeenCalled();
  });

  it('lists two names and the remaining count, and tells two machines named alike apart', () => {
    setStorage('maintenance-records', {
      [KEY]: {
        machineKey: KEY,
        model: 'fbb2',
        nickname: 'Lab B',
        tasks: {},
        usage: newUsage('2026-12-01T00:00:00.000Z'),
      },
      OTHER0001: { machineKey: 'OTHER0001', model: 'fbb2', nickname: 'Lab B', tasks: {} },
    });
    useMaintenanceUsageStore
      .getState()
      .setCompletion(completion({ crossedTaskIds: [], eligibleTaskIds: ['maintain_test', 'chassis', 'honeycomb'] }));

    const { getByText, queryByText } = renderCard();

    expect(getByText('Maintenance due on Lab B (0005)')).toBeInTheDocument();
    expect(getByText('MAINTAIN Page · Chassis Cleaning · and 1 more')).toBeInTheDocument();
    expect(queryByText('Due after this job')).not.toBeInTheDocument();
  });

  it('shows a failed usage write inline and leaves the result in place', () => {
    useMaintenanceUsageStore.getState().setSaveError(KEY, true);

    const { getByText } = renderCard();

    expect(getByText("Couldn't save usage for this job.")).toBeInTheDocument();
  });
});
