import { getMachineKey } from './format';
import { compareNewestFirst } from './repository';
import type { JobRecord } from './types';

export interface JobGroup {
  key: string;
  /** the newest run, which the collapsed row shows */
  latest: JobRecord;
  /** newest first */
  runs: JobRecord[];
}

/** What the lists show: published runs, optionally of one physical machine */
export const getVisibleRecords = (records: JobRecord[], machineKey?: null | string): JobRecord[] =>
  records
    .filter(({ staged }) => !staged)
    .filter(({ machine }) => !machineKey || getMachineKey(machine) === machineKey)
    .sort(compareNewestFirst);

/**
 * Repeated sends of one source (a stable file identity, or a resend lineage) collapse into one group
 * within the current filter; documents without an identity stay separate even when names match.
 */
export const groupRecords = (records: JobRecord[], machineKey?: null | string): JobGroup[] => {
  const groups = new Map<string, JobRecord[]>();

  getVisibleRecords(records, machineKey).forEach((record) => {
    const runs = groups.get(record.groupKey);

    if (runs) runs.push(record);
    else groups.set(record.groupKey, [record]);
  });

  return [...groups.entries()].map(([key, runs]) => ({ key, latest: runs[0], runs }));
};

/** The machine's last dispatch, whatever it was; never an older replayable one in its place */
export type LastJob =
  | { kind: 'found'; record: JobRecord }
  /** nothing was ever sent to it from here */
  | { kind: 'none' }
  /** history is off */
  | { kind: 'off' }
  /** it was sent, but its record was deleted or evicted */
  | { kind: 'removed' };

export const getLastJob = (
  machineKey: string,
  { historyOff, pointers, records }: { historyOff: boolean; pointers: Record<string, string>; records: JobRecord[] },
): LastJob => {
  if (historyOff) return { kind: 'off' };

  const id = pointers[machineKey];

  if (!id) return { kind: 'none' };

  const record = records.find((r) => r.id === id);

  return record ? { kind: 'found', record } : { kind: 'removed' };
};
