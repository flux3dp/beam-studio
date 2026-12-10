import type { MaterialKey } from '@core/app/constants/maintenance';
import { getScheduleForModel, strictestMaterial } from '@core/app/constants/maintenance';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getStorage, setStorage } from '@core/app/stores/storageStore';
import storage from '@core/implementations/storage';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { RunCheckpoint, RunCommitResult } from './usageRecord';
import { applyReminderClaim, applyRunCheckpoint, newUsage, serviceTaskUsage, upgradeRecord } from './usageRecord';

export type TaskResult = 'checked' | 'done' | 'fail' | 'pass';

export interface TaskHistoryEntry {
  at: string;
  by?: string;
  result: TaskResult;
}

/**
 * Per-task usage baselines (Phase 2 PRD §8.3). Counters are absolute; a service mark only moves
 * this task's baselines.
 */
export interface TaskUsage {
  /** Instant the usage trigger first fired since the last service ("Due since"); later jobs never move it. */
  dueSince?: string;
  /** Running-seconds total the hour rule counts from; set at service or when a rule first applies to a serviced task. */
  hoursActivationBaseline?: number;
  /** Completed jobs at the last service (0 when never serviced since tracking began). */
  jobsBaseline: number;
  /** Phase 1 proxy severity frozen at the v2 upgrade, shown as "Last service needs review". */
  legacySeverity?: 'duesoon' | 'overdue';
  /** Observed running seconds at the last service. */
  secondsBaseline?: number;
}

export interface TaskRecord {
  history?: TaskHistoryEntry[];
  lastDoneAt?: string;
  lastResult?: TaskResult;
  usage?: TaskUsage;
}

/** A run's last committed checkpoint; bounded, cleared when the run is finalized or superseded. */
export interface UsageRunCheckpoint {
  /** Whole seconds of this run already added to `runningSeconds`. */
  committedSeconds: number;
  id: string;
  /** Last committed checkpoint sequence; a retry with the same or an older one is rejected. */
  seq: number;
}

/** Machine usage observed by this computer (Phase 2 PRD §8.3, "Machine usage v2"). */
export interface MachineUsage {
  activeRuns?: UsageRunCheckpoint[];
  completedJobs: number;
  /** Terminal watermark: recently finalized or superseded run ids, newest last. */
  finalizedRuns?: string[];
  /** Instant of the last counted completion. */
  lastCompletionAt?: string;
  /** Operating day (YYYY-MM-DD in `timeZone`) of the last counted completion. */
  lastCompletionDay?: string;
  /** Operating day of the last reminder card shown for this machine, in any tab. */
  lastReminderDay?: string;
  operatingDays: number;
  /** Some running time could not be observed. */
  partial?: boolean;
  runningSeconds: number;
  /** IANA zone fixed at the first observation, so travel cannot recount a day. */
  timeZone?: string;
  /** UTC instant from which this computer has been observing the machine. */
  trackingSince: string;
  version: 2;
}

export interface MachineMaintenanceRecord {
  /** ISO timestamp of the machine's last job start from this computer. Phase 1 gate, kept for compatibility. */
  lastUsedAt?: string;
  /** Serial (preferred) or UUID. */
  machineKey: string;
  model: WorkAreaModel;
  nickname?: string;
  primaryMaterial?: MaterialKey;
  tasks: Record<string, TaskRecord>;
  usage?: MachineUsage;
}

const STORAGE_KEY = 'maintenance-records';

/** Max history entries kept (and shown) per task; older ones are dropped on write. */
export const HISTORY_CAP = 5;

/** Stable per-machine key: serial preferred (survives UUID churn), UUID fallback. */
export const machineKeyOf = (device: IDeviceInfo): string => device.serial || device.uuid;

type RecordMap = Record<string, MachineMaintenanceRecord>;

const isRecordMap = (value: unknown): value is RecordMap =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * The latest committed map, read from storage itself rather than this renderer's snapshot: another
 * tab may have committed since the snapshot was taken (PRD §8.3 rule 3).
 */
const readFresh = (): RecordMap => {
  const fresh = storage.get?.(STORAGE_KEY);

  if (isRecordMap(fresh)) return fresh;

  return getStorage(STORAGE_KEY) || {};
};

/**
 * The single writer of maintenance records. Every mutation — service marks, material, run
 * checkpoints, reminder claims — rereads the whole map, applies its change and commits it in one
 * synchronous step, so two machines or two tabs never write from a stale base. Throws when storage
 * refuses the write; the previous committed value then stays in place.
 */
export const mutateRecords = (mutate: (all: RecordMap) => null | RecordMap): RecordMap => {
  const all = readFresh();
  const next = mutate(all);

  if (!next) return all;

  setStorage(STORAGE_KEY, next);

  return next;
};

/** Applies `mutate` to one machine's record (upgraded to v2 first); `null` leaves storage untouched. */
const mutateRecord = (
  machineKey: string,
  mutate: (record: MachineMaintenanceRecord | undefined) => MachineMaintenanceRecord | null,
): MachineMaintenanceRecord | undefined => {
  const all = mutateRecords((current) => {
    const existing = current[machineKey];
    const next = mutate(existing ? upgradeRecord(existing) : undefined);

    // an unchanged, already-upgraded record needs no write
    if (next === existing) return null;

    return next ? { ...current, [machineKey]: next } : null;
  });

  return all[machineKey];
};

export const getRecord = (machineKey: string): MachineMaintenanceRecord | undefined => readFresh()[machineKey];

const createRecord = (machineKey: string, model: WorkAreaModel, nickname?: string): MachineMaintenanceRecord => ({
  machineKey,
  model,
  nickname,
  primaryMaterial: strictestMaterial,
  tasks: {},
  usage: newUsage(new Date().toISOString()),
});

/** The stored record (upgraded), or a fresh one, with the nickname kept current. Never null. */
const recordOrNew = (
  record: MachineMaintenanceRecord | undefined,
  machineKey: string,
  model: WorkAreaModel,
  nickname?: string,
): MachineMaintenanceRecord => {
  if (!record) return createRecord(machineKey, model, nickname);

  return nickname && record.nickname !== nickname ? { ...record, nickname } : record;
};

/**
 * Returns the record for a machine, creating a fresh one if absent. Unknown stored task
 * ids are preserved on reconciliation since we never delete the tasks map.
 */
export const ensureRecord = (machineKey: string, model: WorkAreaModel, nickname?: string): MachineMaintenanceRecord =>
  mutateRecord(machineKey, (record) => recordOrNew(record, machineKey, model, nickname))!;

export const saveRecord = (record: MachineMaintenanceRecord): void => {
  mutateRecords((all) => ({ ...all, [record.machineKey]: record }));
};

/**
 * Records a task action: stamps lastDoneAt/lastResult, appends a capped history entry and restarts
 * this task's usage baselines from the machine's current totals.
 */
export const markTaskDone = (
  machineKey: string,
  model: WorkAreaModel,
  taskId: string,
  result: TaskResult,
  by?: string,
  nickname?: string,
): MachineMaintenanceRecord =>
  mutateRecord(machineKey, (stored) => {
    const current = recordOrNew(stored, machineKey, model, nickname);
    const at = new Date().toISOString();
    const prev = current.tasks[taskId] ?? {};
    const history = [{ at, by, result }, ...(prev.history ?? [])].slice(0, HISTORY_CAP);
    const task = getScheduleForModel(current.model)?.tasks.find(({ id }) => id === taskId);

    return {
      ...current,
      tasks: {
        ...current.tasks,
        [taskId]: {
          ...prev,
          history,
          lastDoneAt: at,
          lastResult: result,
          usage: serviceTaskUsage(current.usage, task),
        },
      },
    };
  })!;

/**
 * Stamps the machine-level last-used time on a job start. Phase 1 gated `per_operation` tasks on it;
 * Phase 2 keeps writing it for compatibility only. No-op if the machine has no record yet.
 */
export const updateMachineLastUsedAt = (machineKey: string): void => {
  mutateRecord(machineKey, (record) => (record ? { ...record, lastUsedAt: new Date().toISOString() } : null));
};

export const setPrimaryMaterial = (
  machineKey: string,
  model: WorkAreaModel,
  material: MaterialKey,
  nickname?: string,
): MachineMaintenanceRecord =>
  mutateRecord(machineKey, (record) => ({
    ...recordOrNew(record, machineKey, model, nickname),
    primaryMaterial: material,
  }))!;

export const getPrimaryMaterial = (record: MachineMaintenanceRecord | undefined): MaterialKey =>
  record?.primaryMaterial ?? strictestMaterial;

/** Upgrades every stored Phase 1 record to v2 once; already-upgraded records are left byte-identical. */
export const migrateAllRecords = (): void => {
  mutateRecords((all) => {
    let changed = false;
    const next: RecordMap = {};

    Object.entries(all).forEach(([key, record]) => {
      next[key] = upgradeRecord(record);
      changed ||= next[key] !== record;
    });

    return changed ? next : null;
  });
};

/**
 * Commits a run checkpoint (and, when terminal, its outcome). A record is created only by confirmed
 * use: a completion or a credited interval. Throws when storage refuses the write.
 */
export const commitRunCheckpoint = (
  machineKey: string,
  model: WorkAreaModel,
  nickname: string | undefined,
  checkpoint: RunCheckpoint,
): RunCommitResult => {
  let result: RunCommitResult = { status: 'rejected' };

  mutateRecord(machineKey, (stored) => {
    const confirmedUse = checkpoint.terminal === 'completed' || Math.floor(checkpoint.cumulativeSeconds) >= 1;

    if (!stored && !confirmedUse) return null;

    const base = stored ?? {
      ...createRecord(machineKey, model, nickname),
      usage: newUsage(checkpoint.startedAt),
    };

    result = applyRunCheckpoint(base, checkpoint);

    return result.status === 'committed' ? result.record : null;
  });

  return result;
};

/**
 * Claims this machine's one reminder impression for an operating day, across tabs. False when it was
 * already claimed for that day (or a later one, should the clock have moved back), or there is no record.
 */
export const claimReminder = (machineKey: string, day: string): boolean => {
  let claimed = false;

  mutateRecord(machineKey, (record) => {
    const next = record ? applyReminderClaim(record, day) : null;

    claimed = Boolean(next);

    return next;
  });

  return claimed;
};
