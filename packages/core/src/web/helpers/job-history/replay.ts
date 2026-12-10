/** Why a saved job is not started, and the checks that need no machine connection */
import type { JobRecord, ReplayBlockReason } from './types';

export type ResendBlock =
  /** the machine refused the start */
  | { error?: unknown; kind: 'failed' }
  /** another tab or a job owns the machine, or it is not idle */
  | { kind: 'busy' }
  /** the user cancelled connecting, or the serial is blocked (both explain themselves) */
  | { kind: 'cancelled' }
  /** the record was deleted meanwhile */
  | { kind: 'missing' }
  /** the original machine is not connected */
  | { kind: 'offline' }
  /** the machine's model, firmware or lens is not what the job was made for */
  | { kind: 'setup' }
  /** the saved bytes cannot be started again */
  | { kind: 'unavailable'; reason: 'integrity' | ReplayBlockReason }
  /** the start was sent but its answer was lost: the outcome is unknown */
  | { kind: 'unknown' };

/** Whether the saved job can be started at all, from the record alone */
export const getReplayBlock = (record: JobRecord): null | ResendBlock => {
  if (!record.replay.available || !record.blob) {
    return { kind: 'unavailable', reason: record.replay.reason ?? 'no-bytes' };
  }

  return null;
};
