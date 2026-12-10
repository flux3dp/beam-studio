import DeviceConstants from '@core/app/constants/device-constants';
import { getScheduleForModel } from '@core/app/constants/maintenance';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getStorage } from '@core/app/stores/storageStore';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { usageTriggeredEssentials } from './essentialCounts';
import { commitRunCheckpoint, getPrimaryMaterial, machineKeyOf } from './records';
import type { RunCommitResult } from './usageRecord';
import { useMaintenanceUsageStore } from './usageStore';

/**
 * Attributed runs (Phase 2 PRD §8.1). A run exists only for a job this tab started and the machine
 * accepted: a canvas upload-and-start, a bound machine-file start, a restart or an Easy API start.
 * Fresh Monitor reports credit running time; fresh reports and fresh discovery messages can confirm
 * its end. Panel jobs, jobs of other tabs or computers, and jobs found already running have no run
 * here and count nothing. Nothing in this module throws into its callers.
 */

/** Longest gap between two RUNNING reports that still counts as one uninterrupted interval. */
export const MAX_SAMPLE_GAP_MS = 10_000;

/** At most one checkpoint per minute while a run keeps running. */
export const CHECKPOINT_INTERVAL_MS = 60_000;

/** A failed write is retried on a later observation, at most this often. */
const RETRY_MS = 5_000;

const { ABORTED, COMPLETED, IDLE, RUNNING } = DeviceConstants.status;

type Terminal = 'completed' | 'ended';

interface LiveRun {
  /** Whole seconds and coverage flag of the last successful write. */
  committed: { coverageLost: boolean; seconds: number };
  /** Some running time of this run went unobserved. */
  coverageLost: boolean;
  /** Seconds between consecutive RUNNING reports, subsecond remainder included. */
  creditedSeconds: number;
  id: string;
  lastCheckpointAt: number;
  /** `lastAlive` of the last discovery message used; older or replayed messages are ignored. */
  lastDiscoveryAlive: number;
  lastFailureAt?: number;
  /** The latest observation, from any source, said RUNNING. */
  lastKnownRunning: boolean;
  /** The previous report of the attached Monitor. */
  lastSample?: { running: boolean; t: number };
  machineKey: string;
  model: WorkAreaModel;
  nickname?: string;
  /** The Monitor whose reports this run is credited from. */
  observer?: string;
  /** Sequence of a write that failed: retried with the same sequence. */
  pendingSeq?: number;
  /** The job was seen underway since the start, so a later end belongs to it. */
  seenActive: boolean;
  seq: number;
  startedAt: string;
  /** Finished in memory; set until its terminal write succeeds. */
  terminal?: { at: string; kind: Terminal };
  uuid: string;
}

const runs = new Map<string, LiveRun>();

const monotonicNow = (): number => performance.now();

const newRunId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const setSaveError = (machineKey: string, failed: boolean): void =>
  useMaintenanceUsageStore.getState().setSaveError(machineKey, failed);

/** Writes the run's cumulative seconds (and outcome); null when storage refused the write. */
const commit = (run: LiveRun, terminal?: LiveRun['terminal']): null | RunCommitResult => {
  const seq = run.pendingSeq ?? run.seq + 1;
  const seconds = Math.floor(run.creditedSeconds);

  try {
    const result = commitRunCheckpoint(run.machineKey, run.model, run.nickname, {
      at: terminal?.at ?? new Date().toISOString(),
      coverageLost: run.coverageLost,
      cumulativeSeconds: run.creditedSeconds,
      runId: run.id,
      seq,
      startedAt: run.startedAt,
      terminal: terminal?.kind,
    });

    run.seq = seq;
    run.pendingSeq = undefined;
    run.committed = { coverageLost: run.coverageLost, seconds };
    run.lastCheckpointAt = monotonicNow();
    setSaveError(run.machineKey, false);

    return result;
  } catch (error) {
    if (run.pendingSeq === undefined) console.error('Failed to save the maintenance usage', error);

    run.pendingSeq = seq;
    run.lastFailureAt = monotonicNow();
    setSaveError(run.machineKey, true);

    return null;
  }
};

/** Writes what changed since the last checkpoint; a run that credited nothing writes nothing. */
const checkpoint = (run: LiveRun): void => {
  const unchanged =
    run.pendingSeq === undefined &&
    Math.floor(run.creditedSeconds) === run.committed.seconds &&
    run.coverageLost === run.committed.coverageLost;

  if (!unchanged) commit(run);
};

const publishCompletion = (run: LiveRun, result: RunCommitResult): void => {
  if (result.status !== 'committed' || !result.day) return;

  const { record } = result;
  const schedule = getScheduleForModel(record.model);
  const eligible = schedule ? usageTriggeredEssentials(schedule, record, getPrimaryMaterial(record)) : [];

  useMaintenanceUsageStore.getState().setCompletion({
    crossedTaskIds: result.crossedTaskIds,
    day: result.day,
    eligibleTaskIds: eligible.map(({ id }) => id),
    machineKey: run.machineKey,
    remind: getStorage('should_remind_maintenance') !== false,
    runId: run.id,
    timeZone: record.usage?.timeZone,
  });
};

/** Ends the run once; its card appears only after the outcome is committed. */
const finalize = (run: LiveRun, kind: Terminal): void => {
  run.terminal ??= { at: new Date().toISOString(), kind };

  const result = commit(run, run.terminal);

  if (!result) return;

  if (runs.get(run.machineKey) === run) runs.delete(run.machineKey);

  if (run.terminal.kind === 'completed') publishCompletion(run, result);
};

const retryIfDue = (run: LiveRun): void => {
  if (run.lastFailureAt !== undefined && monotonicNow() - run.lastFailureAt < RETRY_MS) return;

  if (run.terminal) finalize(run, run.terminal.kind);
  else checkpoint(run);
};

/** What a fresh observation of the machine's state means for the run's outcome. */
const handleState = (run: LiveRun, stId: number): boolean => {
  if (stId !== IDLE && stId !== COMPLETED && stId !== ABORTED && stId >= 0) run.seenActive = true;

  // a terminal report from before this run's job got underway is not its outcome
  if (!run.seenActive) return false;

  if (stId === COMPLETED) {
    finalize(run, 'completed');

    return true;
  }

  if (stId === ABORTED) {
    finalize(run, 'ended');

    return true;
  }

  if (stId === IDLE || stId < 0) {
    // the job vanished without a terminal report: keep its seconds, count no job
    run.coverageLost = true;
    finalize(run, 'ended');

    return true;
  }

  return false;
};

/** A start the machine accepted. Restart begins a new run; a resume is not a start. */
export const beginRun = (device: IDeviceInfo, observerId?: string): void => {
  try {
    const machineKey = machineKeyOf(device);

    if (!machineKey) return;

    const previous = runs.get(machineKey);

    if (previous) {
      runs.delete(machineKey);

      if (previous.terminal) {
        finalize(previous, previous.terminal.kind);
      } else {
        // superseded before its end was observed
        if (previous.seenActive) previous.coverageLost = true;

        finalize(previous, 'ended');
      }
    }

    useMaintenanceUsageStore.getState().clearCompletion(machineKey);
    runs.set(machineKey, {
      committed: { coverageLost: false, seconds: 0 },
      coverageLost: false,
      creditedSeconds: 0,
      id: newRunId(),
      lastCheckpointAt: monotonicNow(),
      lastDiscoveryAlive: Date.now(),
      lastKnownRunning: false,
      machineKey,
      model: device.model,
      nickname: device.name,
      observer: observerId,
      seenActive: false,
      seq: 0,
      startedAt: new Date().toISOString(),
      uuid: device.uuid,
    });
  } catch (error) {
    console.error('Failed to start counting the maintenance usage', error);
  }
};

/** One fresh Monitor report (`DeviceMaster.getReport`) of `device`, from the Monitor `observerId`. */
export const observeReport = (device: IDeviceInfo, stId: number, observerId: string): void => {
  try {
    const run = runs.get(machineKeyOf(device));

    if (!run) return;

    if (run.terminal) {
      retryIfDue(run);

      return;
    }

    const t = monotonicNow();
    const running = stId === RUNNING;

    if (run.observer !== observerId) {
      // another Monitor picks the run up: what happened while nobody watched is unknown
      if (run.lastKnownRunning) run.coverageLost = true;

      run.observer = observerId;
      run.lastSample = undefined;
    }

    const wasRunning = run.lastSample?.running ?? false;

    if (running && run.lastSample?.running) {
      const gap = t - run.lastSample.t;

      // sleep, suspension or a stalled poll: the gap is not known to be running time
      if (gap <= MAX_SAMPLE_GAP_MS) run.creditedSeconds += gap / 1000;
      else run.coverageLost = true;
    }

    run.lastSample = { running, t };
    run.lastKnownRunning = running;

    if (handleState(run, stId)) return;

    if (run.pendingSeq !== undefined) retryIfDue(run);
    else if (wasRunning && !running) checkpoint(run);
    else if (running && t - run.lastCheckpointAt >= CHECKPOINT_INTERVAL_MS) checkpoint(run);
  } catch (error) {
    console.error('Failed to count the maintenance usage', error);
  }
};

/**
 * One discovery entry. Only a message received after the run began and newer than the last one used
 * counts (`lastAlive` moves only when a message arrives); replays of the cached list do not. Discovery
 * never credits time: RUNNING seen with no Monitor attached marks the coverage partial.
 */
export const observeDiscovery = (device: IDeviceInfo): void => {
  try {
    const run = runs.get(machineKeyOf(device));

    if (!run || run.uuid !== device.uuid) return;

    if (run.terminal) {
      retryIfDue(run);

      return;
    }

    if (device.lastAlive === undefined || device.lastAlive <= run.lastDiscoveryAlive) return;

    run.lastDiscoveryAlive = device.lastAlive;

    const running = device.st_id === RUNNING;

    if (running && !run.observer) run.coverageLost = true;

    run.lastKnownRunning = running;
    handleState(run, device.st_id);
  } catch (error) {
    console.error('Failed to count the maintenance usage', error);
  }
};

const interruptObserver = (observerId: string, detach: boolean): void => {
  runs.forEach((run) => {
    if (run.observer !== observerId) return;

    if (run.lastSample?.running) run.coverageLost = true;

    run.lastSample = undefined;

    if (detach) run.observer = undefined;

    if (!run.terminal) checkpoint(run);
  });
};

/** The Monitor closed: what happens until a Monitor reports again is not observed. */
export const detachObserver = (observerId: string): void => interruptObserver(observerId, true);

/** The Monitor lost its connection: its next report, after reconnecting, starts a new interval. */
export const breakObservation = (observerId: string): void => interruptObserver(observerId, false);

/**
 * Serializes a service mark with the counter: commits the running time known so far, so the task's
 * baseline is taken after it. The interval in progress cannot be placed on one side of the mark, so
 * it is skipped and the gap flagged.
 */
export const checkpointBeforeService = (machineKey: string): void => {
  const run = runs.get(machineKey);

  if (!run || run.terminal) return;

  if (run.lastSample?.running) {
    run.coverageLost = true;
    run.lastSample = undefined;
  }

  checkpoint(run);
};

/** Test helper: forgets every live run. */
export const resetRunTracker = (): void => runs.clear();
