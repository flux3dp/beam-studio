import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { makeRecord } from '@core/helpers/job-history/__fixtures__/makeRecord';
import { createMemoryBackend } from '@core/helpers/job-history/backend';
import { getPointers, listRecords, putRecord, setJobHistoryBackend } from '@core/helpers/job-history/repository';

const mockConfirm = jest.fn();
const mockDescribed: Array<null | string> = [];

jest.mock('./confirmJobHistoryDelete', () => ({
  confirmJobHistoryDelete: async (describe: () => Promise<null | string>) => {
    mockDescribed.push(await describe());

    return mockConfirm(describe);
  },
}));

import { confirmRetentionChange, deleteJobWithConfirm } from './actions';

describe('job history actions', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockDescribed.length = 0;
    setJobHistoryBackend(createMemoryBackend());
    useGlobalPreferenceStore.setState({ work_manager_max_files: 30 });

    for (let i = 1; i <= 3; i += 1) {
      await putRecord(makeRecord({ id: `H-${i}`, sentAt: i }), { pointer: i === 3 });
    }

    await putRecord(makeRecord({ id: 'H-active', sentAt: 0, status: 'running' }));
  });

  afterAll(() => setJobHistoryBackend(undefined));

  describe('confirmRetentionChange (Preferences Apply)', () => {
    test('a higher limit, or one that removes nothing, applies without asking', async () => {
      expect(await confirmRetentionChange(100)).toBe(true);
      expect(await confirmRetentionChange(3)).toBe(true);
      expect(mockConfirm).not.toHaveBeenCalled();
      expect(await listRecords()).toHaveLength(4);
    });

    test('a lower limit names how many finished jobs go; Cancel keeps every one', async () => {
      mockConfirm.mockResolvedValue(false);

      expect(await confirmRetentionChange(1)).toBe(false);
      expect(mockDescribed).toEqual(['Delete 2 finished jobs?']);
      expect(await listRecords()).toHaveLength(4);
    });

    test('Delete removes the oldest finished jobs; active work is kept', async () => {
      mockConfirm.mockResolvedValue(true);

      expect(await confirmRetentionChange(1)).toBe(true);
      expect((await listRecords()).map(({ id }) => id).sort()).toEqual(['H-3', 'H-active']);
    });

    test('zero purges finished names and files and forgets the last job of each machine', async () => {
      mockConfirm.mockResolvedValue(true);

      expect(await confirmRetentionChange(0)).toBe(true);
      expect(mockDescribed).toEqual(['Delete 3 finished jobs?']);
      expect((await listRecords()).map(({ id }) => id)).toEqual(['H-active']);
      expect(await getPointers()).toEqual({});
    });

    test('the question is worked out again when another tab changed history', async () => {
      mockConfirm.mockImplementation(async (describe: () => Promise<null | string>) => {
        await putRecord(makeRecord({ id: 'H-4', sentAt: 4 }));

        return (await describe()) === 'Delete 3 finished jobs?';
      });

      expect(await confirmRetentionChange(1)).toBe(true);
    });
  });

  test('Delete from history… removes one run after the named question', async () => {
    mockConfirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    const record = makeRecord({ id: 'H-2' });

    expect(await deleteJobWithConfirm(record)).toBe(false);
    expect(await listRecords()).toHaveLength(4);
    expect(await deleteJobWithConfirm(record)).toBe(true);
    expect((await listRecords()).map(({ id }) => id)).not.toContain('H-2');
    expect(mockDescribed[0]).toBe('Delete “Coaster” from history?');
  });
});
