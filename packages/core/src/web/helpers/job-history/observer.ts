/**
 * Follows the runs this tab started until their outcome is known. Evidence comes from the Dashboard's
 * reports while it is open and from discovery otherwise. A result counts only when the same source has
 * seen this run active first, so a stale COMPLETED or IDLE from before the start never resolves it.
 * Losing sight of the machine, an idle machine or another session leaves the outcome unknown.
 */
import DeviceConstants from '@core/app/constants/device-constants';
import { discoverManager } from '@core/helpers/api/discover';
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
  prog?: number;
  session?: number;
  st_id: number;
}

interface ObservedRun {
  acceptedAt: number;
  errorLabel?: string;
  id: string;
  lastObservedAt: number;
  lastPersistedAt: number;
  progress?: number;
  release: () => void;
  seenActiveBy: Set<ObservationSource>;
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

    const { prog, session, st_id: stId } = observation;

    if (!isAnswering(stId)) return;

    run.lastObservedAt = now;

    if (typeof prog === 'number') run.progress = prog;

    const seenActive = run.seenActiveBy.has(source);

    if (ACTIVE_STATES.has(stId) || PAUSED_STATES.has(stId) || ERROR_STATES.has(stId)) {
      if (run.session !== undefined && session !== undefined && session !== run.session) {
        void finish(run, 'disconnected', 'unobserved-end');

        return;
      }

      if (session !== undefined) run.session = session;

      run.seenActiveBy.add(source);

      if (ERROR_STATES.has(stId)) {
        run.errorLabel = observation.error?.join(' ') || 'ERROR';

        return;
      }

      const status: JobStatus = PAUSED_STATES.has(stId) ? 'paused' : 'running';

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
      if (seenActive) void finish(run, 'completed');

      return;
    }

    if (stId === S.ABORTED) {
      if (seenActive) void finish(run, run.errorLabel ? 'failed' : 'aborted');

      return;
    }

    // idle or another task mode: this run ended unseen
    if (seenActive || now - run.acceptedAt > START_GRACE_MS) void finish(run, 'disconnected', 'unobserved-end');
  });
};

const onDiscovered = (devices: IDeviceInfo[]): void => {
  devices.forEach(({ st_id, st_prog, uuid }) => {
    if (typeof st_id === 'number') observe(uuid, { prog: st_prog, st_id }, 'discovery');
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

  markObserved(record.id, true);
  runs.set(record.id, {
    acceptedAt: record.sentAt ?? now,
    id: record.id,
    lastObservedAt: now,
    lastPersistedAt: now,
    release,
    seenActiveBy: new Set(),
    status: record.status,
    uuid: record.machine.uuid,
  });

  unregisterDiscovery ??= discoverManager.register('job-history-observer', onDiscovered);
  watchdog ??= setInterval(checkLost, WATCHDOG_MS);
};

/** Specs: forget every run without touching storage */
export const resetObserver = (): void => {
  [...runs.keys()].forEach(stopObserving);
};
