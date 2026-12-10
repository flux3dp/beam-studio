import React from 'react';

import { render } from '@testing-library/react';

import type { MaintenanceTask } from '@core/app/constants/maintenance';
import { statusOf } from '@core/helpers/maintenance/dueStatus';
import type { MachineUsage, TaskRecord } from '@core/helpers/maintenance/records';

jest.mock('../useMaintenanceActions', () => ({
  useMaintenanceActions: () => ({ markTask: jest.fn(), setMaterial: jest.fn() }),
}));
jest.mock('@core/helpers/confetti', () => ({ popConfetti: jest.fn() }));

import TaskRow from './TaskRow';

const perOperation: MaintenanceTask = {
  actionType: 'done',
  area: 'working_area',
  cadence: { kind: 'per_operation' },
  essential: true,
  id: 'honeycomb',
  langKey: 'honeycomb_table',
};

const usage = (completedJobs: number): MachineUsage => ({
  completedJobs,
  operatingDays: 1,
  runningSeconds: 0,
  trackingSince: '2026-12-01T00:00:00.000Z',
  version: 2,
});

const row = (record: TaskRecord | undefined, machineUsage: MachineUsage, task = perOperation) =>
  render(
    <TaskRow
      material="paper"
      record={record}
      status={statusOf(record, task, 'paper', machineUsage)}
      task={task}
      usage={machineUsage}
    />,
  );

describe('TaskRow usage reasons (PRD §7.2, §8.2)', () => {
  it('says a serviced cleaning row waits for the next completed job', () => {
    const { container } = row({ lastDoneAt: '2026-12-09T02:00:00.000Z', usage: { jobsBaseline: 2 } }, usage(2));

    expect(container).toHaveTextContent('After the next completed job');
  });

  it('dates a due cleaning row from the job that made it due, with no predicted date', () => {
    const { container } = row(
      { lastDoneAt: '2026-12-09T02:00:00.000Z', usage: { dueSince: '2026-12-10T04:00:00.000Z', jobsBaseline: 2 } },
      usage(5),
    );

    expect(container).toHaveTextContent('Due since Dec 10');
    expect(container).not.toHaveTextContent('Next due');
  });

  it('asks for a review of a migrated warning', () => {
    const { container } = row(
      { lastDoneAt: '2026-12-01T02:00:00.000Z', usage: { jobsBaseline: 0, legacySeverity: 'overdue' } },
      usage(0),
    );

    expect(container).toHaveTextContent('Last service needs review');
  });

  it('keeps Never done before first use', () => {
    expect(row(undefined, usage(0)).container).toHaveTextContent('Never done');
  });

  it('shows both limits of a task with an hour limit, hours first', () => {
    const task: MaintenanceTask = {
      ...perOperation,
      cadence: { every: 2, kind: 'time', unit: 'week', usageIntervalSeconds: 7200 },
      id: 'lube',
      langKey: 'lube',
    };
    const { container } = row(
      { lastDoneAt: '2026-12-10T02:00:00.000Z', usage: { hoursActivationBaseline: 0, jobsBaseline: 0 } },
      usage(0),
      task,
    );

    expect(container).toHaveTextContent('Due after 2 running hours · Due by Dec 24');
  });

  it('keeps the date of a plain calendar row', () => {
    const task: MaintenanceTask = {
      ...perOperation,
      cadence: { every: 2, kind: 'time', unit: 'week' },
      id: 'screen',
      langKey: 'screen',
    };
    const { container } = row({ lastDoneAt: '2026-12-10T02:00:00.000Z' }, usage(0), task);

    expect(container).toHaveTextContent('Next due Dec 24');
  });
});
