import type { JobStatus, UnknownReason } from '../job-history/types';

const MAX_MACHINES = 4;
const MAX_SAMPLES = 32;
const INTERVAL = 30_000;

type State = 'aborted' | 'alarm' | 'completed' | 'paused' | 'running';
type Outcome = 'alarm' | 'connection-lost' | JobStatus;
interface Sample {
  at: number;
  percent?: number;
  source: 'discovery' | 'monitor';
  status: State;
}

export interface JobProgress {
  acceptedAt: number;
  endedAt?: number;
  lastChangedAt?: number;
  samples: Sample[];
  status: Outcome;
}

// IDs are only for correlation inside the sending tab. Neither key is part of the snapshot.
const recent = new Map<string, { id: string; trace: JobProgress }>();

export function beginProgress(uuid: string, id: string, acceptedAt: number) {
  if (!uuid || (recent.get(uuid)?.trace.acceptedAt ?? 0) > acceptedAt) return;

  recent.delete(uuid);
  recent.set(uuid, { id, trace: { acceptedAt, samples: [], status: 'sending' } });

  if (recent.size > MAX_MACHINES) recent.delete(recent.keys().next().value!);
}

export function observeProgress(
  uuid: string,
  id: string,
  status: State,
  source: Sample['source'],
  value: number | undefined,
  at: number,
) {
  const entry = recent.get(uuid);

  if (!entry || entry.id !== id) return;

  const { trace } = entry;
  const { samples } = trace;
  const last = samples.at(-1);
  const percent =
    value !== undefined && value >= 0 && value <= 1 ? Math.floor(value * 1000 + 1e-9) / 10 : last?.percent;
  const sample = { at, percent, source, status };

  if (percent !== last?.percent) trace.lastChangedAt = at;

  trace.status = status;

  // The last row is live. Replace it only if the preceding checkpoint represents the same state.
  const previous = samples.at(-2);

  if (
    previous &&
    previous.status === status &&
    previous.source === source &&
    last?.status === status &&
    last.source === source &&
    at - previous.at < INTERVAL &&
    (last.percent !== 100 || previous.percent === 100)
  ) {
    samples.pop();
  }

  samples.push(sample);

  if (samples.length > MAX_SAMPLES) samples.splice(1, 1);
}

export function closeProgress(uuid: string, id: string, status?: JobStatus, reason?: UnknownReason) {
  const entry = recent.get(uuid);

  if (entry?.id !== id || entry.trace.endedAt !== undefined) return;

  if (!status) {
    recent.delete(uuid);

    return;
  }

  entry.trace.status = reason === 'connection-lost' ? reason : status;
  entry.trace.endedAt = Date.now();
}

export function snapshotProgress(uuid?: string): JobProgress | undefined {
  const trace = uuid ? recent.get(uuid)?.trace : undefined;

  return trace && { ...trace, samples: trace.samples.slice() };
}

const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < 253402300800000;
const isPercent = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 100;
const isState = (value: unknown): value is State =>
  value === 'alarm' || value === 'paused' || value === 'running' || value === 'aborted' || value === 'completed';

// The input can be an arbitrary file opened in the editor. Keep unknown fields out of the viewer and clipboard.
export function readJobProgress(value: unknown): JobProgress | undefined {
  if (!value || typeof value !== 'object') return;

  const { acceptedAt, endedAt, lastChangedAt, samples, status } = value as Partial<JobProgress>;

  if (
    !isTime(acceptedAt) ||
    (endedAt !== undefined && !isTime(endedAt)) ||
    (lastChangedAt !== undefined && !isTime(lastChangedAt)) ||
    !Array.isArray(samples) ||
    samples.length > MAX_SAMPLES ||
    !(
      isState(status) ||
      status === 'sending' ||
      status === 'connection-lost' ||
      status === 'disconnected' ||
      status === 'failed'
    )
  ) {
    return;
  }

  const clean: Sample[] = [];

  for (const sample of samples) {
    if (!sample || typeof sample !== 'object') return;

    const { at, percent, source, status: state } = sample;

    if (
      !isTime(at) ||
      (percent !== undefined && !isPercent(percent)) ||
      (source !== 'discovery' && source !== 'monitor') ||
      !isState(state)
    ) {
      return;
    }

    clean.push({ at, percent, source, status: state });
  }

  return { acceptedAt, endedAt, lastChangedAt, samples: clean, status };
}
