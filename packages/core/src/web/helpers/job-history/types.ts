import type { JobLens, LensProfileKey } from '@core/interfaces/Promark';

/** Version of the stored record shape; blobs are keyed by digest, so a bump migrates the index only */
export const JOB_RECORD_SCHEMA = 1;

/**
 * Persisted lifecycle names of the parent Work Manager PRD (§6.2). `aborted` is shown as Stopped and
 * `disconnected` as Outcome unknown; this slice never creates queued items.
 */
export type JobStatus = 'aborted' | 'completed' | 'disconnected' | 'failed' | 'paused' | 'running' | 'sending';

export const FINISHED_STATUSES: ReadonlySet<JobStatus> = new Set<JobStatus>([
  'aborted',
  'completed',
  'disconnected',
  'failed',
]);

export const isFinished = (status: JobStatus): boolean => FINISHED_STATUSES.has(status);

/** How the send entered: Go → Dashboard Start, a Dashboard start of something else, a resend, the Easy API */
export type JobOrigin = 'api' | 'go' | 'monitor' | 'resend';

/** What was sent: a prepared job, a remaining path from Path Preview, a file on the machine, a machine restart */
export type JobKind = 'job' | 'machine-file' | 'remaining-path' | 'restart';

/** Why a run's outcome is unknown */
export type UnknownReason =
  /** the start was dispatched but no answer came back */
  | 'ambiguous-dispatch'
  /** the machine stopped answering while the run was observed */
  | 'connection-lost'
  /** nothing was observing the run any more (the app or the tab closed) */
  | 'not-observed'
  /** the machine went idle, or showed another session, without a result for this run */
  | 'unobserved-end';

/** Why a saved job cannot be started again */
export type ReplayBlockReason =
  /** curve engraving depends on a measurement of the current object */
  | 'curve'
  /** a machine file: the bytes stay on the machine */
  | 'machine-file'
  /** the sender handed over no bytes */
  | 'no-bytes'
  /** a remaining path depends on where the interrupted run stopped */
  | 'remaining-path'
  /** rotary jobs depend on the rotary being set up the same way */
  | 'rotary'
  /** the bytes could not be written on this device */
  | 'storage';

/** An allowlist of machine fields: never the password or the address */
export interface MachineSnapshot {
  model: string;
  name: string;
  serial: string;
  source?: string;
  uuid: string;
  version: string;
}

export interface JobLayer {
  color: string;
  name: string;
}

/** A blob saved in the asset store, keyed by its SHA-256 digest so two runs can share it */
export interface AssetRef {
  digest: string;
  size: number;
  type: string;
}

/** The setup the saved bytes were made for; replay starts only when the machine still matches */
export interface JobRequirements {
  /** firmware version at send */
  firmware: string;
  /** Promark: the lens values the job ran with */
  lens?: JobLens;
  lensKey?: LensProfileKey;
  model: string;
  variableText?: boolean;
}

export interface StatusChange {
  at: number;
  status: JobStatus;
}

/** Times are UTC instants (`Date.now()`); unknown times stay absent rather than guessed */
export interface JobRecord {
  /** when the dispatch was attempted (staged, before any byte left) */
  attemptedAt: number;
  blob?: AssetRef;
  endedAt?: number;
  /** a terminal error attributable to this run */
  error?: string;
  estimate?: number;
  /** what rows group under: a stable source key, else the first run of a resend lineage */
  groupKey: string;
  /** `<host>-<uuid>`, reserved before dispatch */
  id: string;
  kind: JobKind;
  lastProgress?: number;
  lastSeenAt?: number;
  /** enabled layers processed by this job; absent when unknown */
  layers?: JobLayer[];
  machine: MachineSnapshot;
  /** file name as sent (may carry an extension) */
  name: string;
  origin: JobOrigin;
  parentRunId?: string;
  replay: { available: boolean; reason?: ReplayBlockReason };
  requirements: JobRequirements;
  schema: number;
  sentAt?: number;
  /** a stable identity of the source design (file path, cloud id); absent for unsaved documents */
  sourceKey?: string;
  /** staged privately until the transport accepts the start */
  staged: boolean;
  startedAt?: number;
  status: JobStatus;
  statusHistory: StatusChange[];
  thumbnail?: AssetRef;
  unknownReason?: UnknownReason;
}

/** What Go / Path Preview know about the prepared job, bound to it before the Dashboard opens */
export interface PreparedJobSource {
  kind: 'job' | 'remaining-path';
  layers?: JobLayer[];
  rotary?: boolean;
  sourceKey?: string;
}

export interface JobHistoryStats {
  /** bytes of every saved file (shared files counted once) */
  bytes: number;
  finishedCount: number;
}
