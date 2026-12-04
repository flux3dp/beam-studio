import fs from '@core/implementations/fileSystem';

import type { TestRecord } from './types';

/**
 * Records live on this computer, one folder per machine and one per record below it:
 *   <Documents>/Beam Studio/parameter-test/<machine uuid>/<record id>/record.json
 * with the record's photos and task files beside it, so a folder can be handed over as it is.
 */
const baseDir = (): string => fs.join(fs.getPath('documents'), 'Beam Studio', 'parameter-test');

export const recordDir = (record: Pick<TestRecord, 'id' | 'machine'>): string =>
  fs.join(baseDir(), record.machine.uuid, record.id);

export const loadRecords = (uuid: string): TestRecord[] => {
  const machineDir = fs.join(baseDir(), uuid);

  if (!fs.exists(machineDir)) return [];

  const records: TestRecord[] = [];

  fs.readdirSync(machineDir).forEach((name) => {
    const file = fs.join(machineDir, name, 'record.json');

    if (!fs.exists(file)) return;

    try {
      const record = JSON.parse(fs.readFile(file, 'utf8') as string) as TestRecord;

      if (record.version === 1) records.push(record);
    } catch (error) {
      console.error('Unreadable parameter test record', file, error);
    }
  });

  return records.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
};

export const saveRecord = async (record: TestRecord): Promise<void> => {
  const dir = recordDir(record);

  await fs.mkdir(dir, true);
  await fs.writeFile(fs.join(dir, 'record.json'), JSON.stringify(record, null, 1));
};

/** Writes a file beside the record and returns its name: records refer to their files by name only. */
export const saveRecordFile = async (record: TestRecord, name: string, data: Blob): Promise<string> => {
  const dir = recordDir(record);

  await fs.mkdir(dir, true);
  await fs.writeFile(fs.join(dir, name), Buffer.from(await data.arrayBuffer()));

  return name;
};

export const recordFilePath = (record: TestRecord, name: string): string => fs.join(recordDir(record), name);

/** A file kept beside the record, or null when there is none (or it cannot be read). */
export const readRecordFile = (record: TestRecord, name: string): Blob | null => {
  try {
    const file = recordFilePath(record, name);

    return fs.exists(file) ? new Blob([new Uint8Array(fs.readFile(file) as Buffer)]) : null;
  } catch (error) {
    console.error('Failed to read', name, error);

    return null;
  }
};
