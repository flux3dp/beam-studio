import { getScheduleForModel } from '@core/app/constants/maintenance';

import { essentialCounts, hasTaskRecords, usageTriggeredEssentials } from './essentialCounts';
import type { MachineMaintenanceRecord } from './records';
import { newUsage } from './usageRecord';

const schedule = getScheduleForModel('fbb2')!;
const usage = {
  ...newUsage('2026-12-01T00:00:00.000Z'),
  completedJobs: 4,
  lastCompletionAt: '2026-12-10T04:00:00.000Z',
};
const servicedAt = (jobsBaseline: number, extra = {}) => ({
  lastDoneAt: '2026-12-09T00:00:00.000Z',
  usage: { jobsBaseline, ...extra },
});

describe('usageTriggeredEssentials', () => {
  it('lists essentials made due by completed jobs, in checklist order', () => {
    const record: MachineMaintenanceRecord = {
      machineKey: 'K',
      model: 'fbb2',
      tasks: { chassis: servicedAt(3), honeycomb: servicedAt(2) },
      usage,
    };

    expect(usageTriggeredEssentials(schedule, record, 'paper').map(({ id }) => id)).toEqual(['chassis', 'honeycomb']);
  });

  it('leaves out a row serviced after the last job, a migrated warning and a calendar deadline', () => {
    const record: MachineMaintenanceRecord = {
      machineKey: 'K',
      model: 'fbb2',
      tasks: {
        chassis: servicedAt(4),
        honeycomb: servicedAt(4, { legacySeverity: 'overdue' }),
        water: { lastDoneAt: '2025-01-01T00:00:00.000Z' },
      },
      usage,
    };

    expect(usageTriggeredEssentials(schedule, record, 'paper')).toEqual([]);
    // still overdue in the checklist and the badge
    expect(essentialCounts(schedule, record, 'paper').overdue).toBe(2);
  });
});

describe('hasTaskRecords', () => {
  it('is false without a record, with usage only, or with baselines but no mark', () => {
    expect(hasTaskRecords(undefined)).toBe(false);
    expect(hasTaskRecords({ machineKey: 'K', model: 'fbb2', tasks: {}, usage })).toBe(false);
    expect(hasTaskRecords({ machineKey: 'K', model: 'fbb2', tasks: { chassis: { usage: { jobsBaseline: 0 } } } })).toBe(
      false,
    );
  });

  it('is true once any task has been marked', () => {
    expect(hasTaskRecords({ machineKey: 'K', model: 'fbb2', tasks: { chassis: servicedAt(0) } })).toBe(true);
  });
});
