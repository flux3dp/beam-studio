import type { JobRecord } from '../types';
import { JOB_RECORD_SCHEMA } from '../types';

/** A finished, replayable record with made-up machine identity; override what a spec is about */
export const makeRecord = (overrides: Partial<JobRecord> = {}): JobRecord => {
  const id = overrides.id ?? 'HOST-run';

  return {
    attemptedAt: 1_000,
    blob: { digest: `digest-${id}`, size: 4, type: 'application/fcode' },
    estimate: 405,
    groupKey: overrides.groupKey ?? overrides.sourceKey ?? id,
    id,
    kind: 'job',
    machine: { model: 'fbb2', name: 'Bench B', serial: 'FAKESERIAL01', uuid: 'fake-uuid-01', version: '6.0.0' },
    name: 'Coaster.beam',
    origin: 'go',
    replay: { available: true },
    requirements: { firmware: '6.0.0', model: 'fbb2' },
    schema: JOB_RECORD_SCHEMA,
    sentAt: 1_100,
    staged: false,
    status: 'completed',
    statusHistory: [{ at: 1_000, status: 'sending' }],
    ...overrides,
  };
};
