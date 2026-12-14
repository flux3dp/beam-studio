/**
 * Follows the runs this tab started until their outcome is known. Evidence comes from the Dashboard's
 * reports while it is open and from discovery otherwise. A result counts only when the same source has
 * seen this run active first, so a stale COMPLETED or IDLE from before the start never resolves it.
 * Losing sight of the machine, an idle machine or another session leaves the outcome unknown.
 */
import DeviceConstants from '@core/app/constants/device-constants';
import { discoverManager } from '@core/helpers/api/discover';
import { beginProgress, closeProgress, observeProgress } from '@core/helpers/bug-report/jobProgress';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { markObserved } from './observedRuns';
import { updateRecord } from './repository';
import { applyRollingCap } from './retention';
import { notifyJobHistoryChanged } from './sync';
import type { JobRecord, JobStatus, UnknownReason } from './types';
import { isFinished } from './types';

const { status: S } = DeviceConstants;

const ACTIVE_STATES: ReadonlySet<number> = new Set([
  S.INIT,
  S.STARTING,
  S.RESUME_TO_STARTING,
  S.RUNNING,
  S.RESUME_TO_RUNNING,
  S.COMPLETING,
  S.PREPARING,
  S.ABORTING,
]);
const PAUSED_STATES: ReadonlySet<number> = new Set([
  S.PAUSED,
  S.PAUSED_FROM_STARTING,
  S.PAUSED_FROM_RUNNING,
  S.PAUSING_FROM_STARTING,
  S.PAUSING_FROM_RUNNING,
  S.TOOLHEAD_CHANGE,
]);
const ERROR_STATES: ReadonlySet<number> = new Set([S.ALARM, S.FATAL]);

/** A run not seen active this long after its start is not this run */
export const START_GRACE_MS = 30 * 1000;
/** No answer from the machine for this long: the outcome is unknown */
export const LOST_MS = 60 * 1000;

const WATCHDOG_MS = 10 * 1000;
/** Last-seen time and progress are saved at most this often while nothing else changes */
const HEARTBEAT_MS = 30 * 1000;

export type ObservationSource = 'discovery' | 'monitor';

export interface Observation {
  error?: string[];
  lastAlive?: number;
  prog?: number;
  serial?: string;
  session?: number;
  st_id: number;
}

interface ObservedRun {
  acceptedAt: number;
  errorLabel?: string;
  id: string;
  lastDiscoveryAt: number;
  lastObservedAt: number;
  lastPersistedAt: number;
  progress?: number;
  release: () => void;
  seenActiveBy: Set<ObservationSource>;
  serial: string;
  session?: number;
  startedAt?: number;
  status: JobStatus;
  uuid: string;
}

const runs = new Map<string, ObservedRun>();
let unregisterDiscovery: (() => void) | null = null;
let watchdog: null | ReturnType<typeof setInterval> = null;

const persist = async (
  run: ObservedRun,
  patch: (record: JobRecord) => Partial<JobRecord>,
  status?: JobStatus,
): Promise<void> => {
  run.lastPersistedAt = Date.now();

  try {
    const updated = await updateRecord(run.id, (record) => {
      // a recorded result outranks whatever this tab still believes
      if (isFinished(record.status)) return null;

      const next = { ...record, ...patch(record) };

      if (status && status !== record.status) {
        next.status = status;
        next.statusHistory = [...record.statusHistory, { at: Date.now(), status }];
      }

      return next;
    });

    // deleted meanwhile, or already resolved elsewhere: nothing left to follow
    if (!updated || (isFinished(updated.status) && updated.status !== status)) stopObserving(run.id);

    notifyJobHistoryChanged();
  } catch (error) {
    console.warn('Failed to save the job status', error);
  }
};

const finish = async (run: ObservedRun, status: JobStatus, unknownReason?: UnknownReason): Promise<void> => {
  if (!runs.has(run.id)) return;

  closeProgress(run.uuid, run.id, status, unknownReason);
  stopObserving(run.id);

  const at = Date.now();

  await persist(
    run,
    () => ({
      // an unknown outcome has no end time: it was never observed
      endedAt: status === 'disconnected' ? undefined : at,
      error: status === 'failed' ? run.errorLabel : undefined,
      lastProgress: run.progress,
      lastSeenAt: run.lastObservedAt,
      startedAt: run.startedAt,
      unknownReason,
    }),
    status,
  );
  await applyRollingCap();
};

const isAnswering = (stId: number): boolean => stId !== S.RECONNECTING;

/** Feeds one machine report to the runs this tab follows on that machine */
export const observe = (uuid: string, observation: Observation, source: ObservationSource): void => {
  const now = Date.now();

  runs.forEach((run) => {
    if (run.uuid !== uuid) return;

    const { lastAlive, prog, serial, session, st_id: stId } = observation;

    if (!Number.isFinite(stId) || !isAnswering(stId)) return;

    if (source === 'discovery') {
      // register and periodic list updates replay cached entries, even when only another machine changed.
      if (lastAlive === undefined || !Number.isFinite(lastAlive) || lastAlive <= run.lastDiscoveryAt) return;

      run.lastDiscoveryAt = lastAlive;
    }

    if (
      (run.serial && serial && serial !== run.serial) ||
      (run.session !== undefined && session !== undefined && session !== run.session)
    ) {
      void finish(run, 'disconnected', 'unobserved-end');

      return;
    }

    const seenActive = run.seenActiveBy.has(source);

    if ((stId === S.COMPLETED || stId === S.ABORTED) && !seenActive) {
      // A repeated result from before Start must neither finish the run nor keep it pending forever.
      if (!run.seenActiveBy.size && now - run.acceptedAt > START_GRACE_MS) {
        void finish(run, 'disconnected', 'unobserved-end');
      }

      return;
    }

    run.lastObservedAt = now;

    if (typeof prog === 'number') run.progress = prog;

    if (ACTIVE_STATES.has(stId) || PAUSED_STATES.has(stId) || ERROR_STATES.has(stId)) {
      if (session !== undefined) run.session = session;

      run.seenActiveBy.add(source);

      if (ERROR_STATES.has(stId)) {
        observeProgress(uuid, run.id, 'alarm', source, prog, now);
        run.errorLabel =
          (Array.isArray(observation.error) ? observation.error.join(' ') : observation.error) || 'ERROR';

        return;
      }

      const status: JobStatus = PAUSED_STATES.has(stId) ? 'paused' : 'running';

      observeProgress(uuid, run.id, status, source, prog, now);

      if (status !== run.status) {
        run.status = status;
        run.startedAt ??= now;
        void persist(run, () => ({ lastProgress: run.progress, lastSeenAt: now, startedAt: run.startedAt }), status);
      } else if (now - run.lastPersistedAt > HEARTBEAT_MS) {
        void persist(run, () => ({ lastProgress: run.progress, lastSeenAt: now }));
      }

      return;
    }

    if (stId === S.COMPLETED) {
      observeProgress(uuid, run.id, 'completed', source, prog, now);
      void finish(run, 'completed');

      return;
    }

    if (stId === S.ABORTED) {
      observeProgress(uuid, run.id, 'aborted', source, prog, now);
      void finish(run, run.errorLabel ? 'failed' : 'aborted');

      return;
    }

    // idle or another task mode: this run ended unseen
    if (seenActive || now - run.acceptedAt > START_GRACE_MS) void finish(run, 'disconnected', 'unobserved-end');
  });
};

const onDiscovered = (devices: IDeviceInfo[]): void => {
  devices.forEach(({ lastAlive, serial, st_id, st_prog, uuid }) => {
    observe(uuid, { lastAlive, prog: st_prog, serial, st_id }, 'discovery');
  });
};

const checkLost = (): void => {
  const now = Date.now();

  runs.forEach((run) => {
    if (now - run.lastObservedAt > LOST_MS) void finish(run, 'disconnected', 'connection-lost');
  });
};

export const stopObserving = (id: string): void => {
  const run = runs.get(id);

  if (!run) return;

  closeProgress(run.uuid, id);
  runs.delete(id);
  markObserved(id, false);
  run.release();

  if (runs.size === 0) {
    unregisterDiscovery?.();
    unregisterDiscovery = null;

    if (watchdog) clearInterval(watchdog);

    watchdog = null;
  }
};

/** Starts following an accepted run; `release` frees the lock that tells other tabs it is followed */
export const startObserving = (record: JobRecord, release: () => void = () => {}): void => {
  if (runs.has(record.id)) return;

  const now = Date.now();

  const next: ObservedRun = {
    acceptedAt: record.sentAt ?? now,
    id: record.id,
    lastDiscoveryAt: record.sentAt ?? now,
    lastObservedAt: now,
    lastPersistedAt: now,
    release,
    seenActiveBy: new Set(),
    serial: record.machine.serial,
    status: record.status,
    uuid: record.machine.uuid,
  };

  markObserved(record.id, true);
  runs.set(record.id, next);
  beginProgress(next.uuid, next.id, next.acceptedAt);

  // One machine runs one job. A previous run with no observed end cannot inherit the next result.
  for (const run of runs.values()) {
    if (run === next || (run.uuid !== next.uuid && (!next.serial || run.serial !== next.serial))) continue;

    void finish(run.acceptedAt > next.acceptedAt ? next : run, 'disconnected', 'unobserved-end');
  }

  unregisterDiscovery ??= discoverManager.register('job-history-observer', onDiscovered);
  watchdog ??= setInterval(checkLost, WATCHDOG_MS);
};

/** Specs: forget every run without touching storage */
export const resetObserver = (): void => {
  [...runs.keys()].forEach(stopObserving);
};
