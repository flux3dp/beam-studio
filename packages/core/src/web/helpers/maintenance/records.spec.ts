import type { IDeviceInfo } from '@core/interfaces/IDevice';

jest.mock('@core/app/stores/storageStore');

import * as storageStore from '@core/app/stores/storageStore';
import { getStorage, setStorage } from '@core/app/stores/storageStore';
import storage from '@core/implementations/storage';

import type { MachineMaintenanceRecord } from './records';
import {
  claimReminder,
  commitRunCheckpoint,
  ensureRecord,
  getPrimaryMaterial,
  getRecord,
  machineKeyOf,
  markTaskDone,
  migrateAllRecords,
  setPrimaryMaterial,
  updateMachineLastUsedAt,
} from './records';

const device = (serial: string, uuid: string): IDeviceInfo =>
  ({ model: 'fbb2', name: 'Studio-A', serial, uuid }) as IDeviceInfo;

beforeEach(() => {
  setStorage('maintenance-records', {});
  storage.removeAt('maintenance-records');
});

describe('machineKeyOf', () => {
  it('prefers serial and falls back to uuid', () => {
    expect(machineKeyOf(device('SN123', 'uuid-1'))).toBe('SN123');
    expect(machineKeyOf(device('', 'uuid-1'))).toBe('uuid-1');
  });
});

describe('ensureRecord', () => {
  it('creates a record with the strictest default material', () => {
    const record = ensureRecord('SN123', 'fbb2');

    expect(record.machineKey).toBe('SN123');
    expect(record.primaryMaterial).toBe('paper');
    expect(getRecord('SN123')).toEqual(record);
  });
});

describe('ensureRecord writes', () => {
  it('writes nothing for an unchanged, already-upgraded record', () => {
    ensureRecord('SN123', 'fbb2', 'Studio-A');

    const writes = jest.spyOn(storageStore, 'setStorage');

    ensureRecord('SN123', 'fbb2', 'Studio-A');

    expect(writes).not.toHaveBeenCalled();
    writes.mockRestore();
  });
});

describe('markTaskDone', () => {
  it('stamps lastDoneAt/lastResult and appends a history entry', () => {
    const record = markTaskDone('SN123', 'fbb2', 'water', 'done');

    expect(record.tasks.water.lastDoneAt).toBeDefined();
    expect(record.tasks.water.lastResult).toBe('done');
    expect(record.tasks.water.history).toHaveLength(1);
  });

  it('caps history at 5 entries', () => {
    for (let i = 0; i < 10; i += 1) markTaskDone('SN123', 'fbb2', 'water', 'done');

    expect(getRecord('SN123')?.tasks.water.history).toHaveLength(5);
  });

  it('preserves unknown stored task ids on reconciliation', () => {
    ensureRecord('SN123', 'fbb2');
    // simulate a record written by a future schedule version
    getRecord('SN123')!.tasks.future_task = { lastResult: 'done' };
    markTaskDone('SN123', 'fbb2', 'water', 'done');

    expect(getRecord('SN123')?.tasks.future_task).toBeDefined();
  });
});

describe('updateMachineLastUsedAt', () => {
  it('stamps lastUsedAt on an existing record', () => {
    ensureRecord('SN123', 'fbb2');
    updateMachineLastUsedAt('SN123');

    expect(getRecord('SN123')?.lastUsedAt).toBeDefined();
  });

  it('is a no-op when the machine has no record yet', () => {
    updateMachineLastUsedAt('SN999');

    expect(getRecord('SN999')).toBeUndefined();
  });
});

describe('setPrimaryMaterial', () => {
  it('persists the selected material', () => {
    setPrimaryMaterial('SN123', 'fbb2', 'acrylic');

    expect(getPrimaryMaterial(getRecord('SN123'))).toBe('acrylic');
  });
});

/** A record as Phase 1 stored it. */
const phase1 = (machineKey: string, nickname = 'Lab'): MachineMaintenanceRecord => ({
  lastUsedAt: '2026-12-09T03:00:00.000Z',
  machineKey,
  model: 'fbb2',
  nickname,
  primaryMaterial: 'wood',
  tasks: {
    chassis: { history: [{ at: '2026-12-08T03:00:00.000Z', result: 'done' }], lastDoneAt: '2026-12-08T03:00:00.000Z' },
  },
});

const runCheckpoint = (overrides = {}) => ({
  at: '2026-12-10T04:00:00.000Z',
  coverageLost: false,
  cumulativeSeconds: 0,
  runId: 'run-1',
  seq: 1,
  startedAt: '2026-12-10T03:00:00.000Z',
  ...overrides,
});

describe('migrateAllRecords (M5)', () => {
  it('upgrades every Phase 1 record once and keeps the others byte-identical', () => {
    setStorage('maintenance-records', { A: phase1('A'), B: phase1('B') });
    migrateAllRecords();

    const once = getStorage('maintenance-records');

    expect(once.A.usage?.version).toBe(2);
    expect(once.B.usage?.version).toBe(2);
    expect(once.A.lastUsedAt).toBe('2026-12-09T03:00:00.000Z');
    expect(once.A.usage?.completedJobs).toBe(0);

    migrateAllRecords();

    expect(getStorage('maintenance-records')).toBe(once);
  });
});

describe('markTaskDone usage baselines (M2, M4)', () => {
  it('restarts only that task from the current totals and keeps machine totals', () => {
    setStorage('maintenance-records', { A: phase1('A') });
    commitRunCheckpoint('A', 'fbb2', 'Lab', runCheckpoint({ cumulativeSeconds: 900, terminal: 'completed' }));

    const record = markTaskDone('A', 'fbb2', 'honeycomb', 'done');

    expect(record.tasks.honeycomb.usage).toEqual({ jobsBaseline: 1, secondsBaseline: 900 });
    expect(record.tasks.chassis.usage?.dueSince).toBe('2026-12-10T04:00:00.000Z');
    expect(record.usage).toMatchObject({ completedJobs: 1, runningSeconds: 900 });
    expect(record.tasks.honeycomb.history).toHaveLength(1);
  });
});

describe('single writer (PRD §8.3 rule 3)', () => {
  it('writes from the latest committed map, never from a stale snapshot of this tab', () => {
    setStorage('maintenance-records', { A: phase1('A') });
    // another tab committed a material change that this tab's snapshot has not seen yet
    storage.set('maintenance-records', { A: { ...phase1('A'), primaryMaterial: 'leather' } });

    markTaskDone('A', 'fbb2', 'chassis', 'done');

    const record = getStorage('maintenance-records').A;

    expect(record.primaryMaterial).toBe('leather');
    expect(record.tasks.chassis.history).toHaveLength(2);
  });

  it('leaves the other machines untouched', () => {
    setStorage('maintenance-records', { A: phase1('A'), B: phase1('B') });
    setPrimaryMaterial('A', 'fbb2', 'acrylic');

    expect(getStorage('maintenance-records').B).toEqual(phase1('B'));
  });

  it('keeps the previous committed value when storage refuses the write', () => {
    setStorage('maintenance-records', { A: phase1('A') });

    const before = getStorage('maintenance-records');
    const spy = jest.spyOn(storageStore, 'setStorage').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    expect(() => markTaskDone('A', 'fbb2', 'chassis', 'done')).toThrow();
    expect(getStorage('maintenance-records')).toBe(before);
    spy.mockRestore();
  });
});

describe('commitRunCheckpoint (M3, M5)', () => {
  it('creates a record only from confirmed use', () => {
    expect(commitRunCheckpoint('NEW', 'fbb2', 'Lab', runCheckpoint({ cumulativeSeconds: 0.6 })).status).toBe(
      'rejected',
    );
    expect(getRecord('NEW')).toBeUndefined();

    commitRunCheckpoint('NEW', 'fbb2', 'Lab', runCheckpoint({ cumulativeSeconds: 2 }));

    expect(getStorage('maintenance-records').NEW.usage).toMatchObject({
      runningSeconds: 2,
      trackingSince: '2026-12-10T03:00:00.000Z',
    });
  });

  it('counts a completion only for the machine it ran on, not for another machine of the same name', () => {
    setStorage('maintenance-records', { A: phase1('A'), B: phase1('B') });
    migrateAllRecords();
    commitRunCheckpoint('A', 'fbb2', 'Lab', runCheckpoint({ terminal: 'completed' }));

    expect(getStorage('maintenance-records').A.usage?.completedJobs).toBe(1);
    expect(getStorage('maintenance-records').B.usage?.completedJobs).toBe(0);
  });

  it('upgrades a Phase 1 record before applying the first observation', () => {
    setStorage('maintenance-records', { A: phase1('A') });

    const result = commitRunCheckpoint('A', 'fbb2', 'Lab', runCheckpoint({ cumulativeSeconds: 30 }));

    expect(result.status).toBe('committed');
    // the Phase 1 proxy (cleaned 12-08, used 12-09) was due at the upgrade
    expect(getStorage('maintenance-records').A.tasks.chassis.usage?.legacySeverity).toBe('overdue');
  });
});

describe('claimReminder', () => {
  it('claims one impression per machine and operating day, across tabs', () => {
    setStorage('maintenance-records', { A: phase1('A') });

    expect(claimReminder('A', '2026-12-10')).toBe(true);
    expect(claimReminder('A', '2026-12-10')).toBe(false);
    expect(claimReminder('A', '2026-12-11')).toBe(true);
    expect(claimReminder('NONE', '2026-12-11')).toBe(false);
  });
});
