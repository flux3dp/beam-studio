import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

import { makeRecord } from './__fixtures__/makeRecord';
import { createMemoryBackend } from './backend';

const mockGetHeldLockNames = jest.fn();

jest.mock('./locks', () => ({
  getHeldLockNames: () => mockGetHeldLockNames(),
  OBSERVE_LOCK_PREFIX: 'job-history-observe:',
}));

const mockIsObservedHere = jest.fn();

jest.mock('./observedRuns', () => ({
  isObservedHere: (id: string) => mockIsObservedHere(id),
}));

import { ORPHAN_MS, recoverOrphanedRuns } from './recovery';
import { getPointers, getRecord, listRecords, putRecord, setJobHistoryBackend } from './repository';

describe('recoverOrphanedRuns', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setJobHistoryBackend(createMemoryBackend());
    useGlobalPreferenceStore.setState({ work_manager_max_files: 30 });
    mockIsObservedHere.mockReturnValue(false);
  });

  afterAll(() => setJobHistoryBackend(undefined));

  test('a run no tab follows any more becomes Outcome unknown; a followed one is left alone', async () => {
    await putRecord(makeRecord({ id: 'H-closed', status: 'running' }));
    await putRecord(makeRecord({ id: 'H-other-tab', status: 'running' }));
    await putRecord(makeRecord({ id: 'H-done', status: 'completed' }));
    mockGetHeldLockNames.mockResolvedValue(new Set(['job-history-observe:H-other-tab']));

    expect(await recoverOrphanedRuns(await listRecords())).toBe(true);
    expect(await getRecord('H-closed')).toMatchObject({ status: 'disconnected', unknownReason: 'not-observed' });
    expect((await getRecord('H-other-tab'))?.status).toBe('running');
    expect((await getRecord('H-done'))?.status).toBe('completed');
  });

  test('a crash mid-dispatch keeps the uncertainty: an attempt that may have left, needing a fresh Start', async () => {
    await putRecord(
      makeRecord({ attemptedAt: 9_000, id: 'H-staged', sentAt: undefined, staged: true, status: 'sending' }),
    );
    mockGetHeldLockNames.mockResolvedValue(new Set());

    await recoverOrphanedRuns(await listRecords());

    const record = (await getRecord('H-staged'))!;

    expect(record).toMatchObject({ staged: false, status: 'disconnected', unknownReason: 'ambiguous-dispatch' });
    expect(record.sentAt).toBeUndefined();
    expect(await getPointers()).toEqual({ FAKESERIAL01: 'H-staged' });
  });

  test('without the Web Locks API, only a run silent for long is taken as orphaned', async () => {
    const now = Date.now();

    await putRecord(makeRecord({ id: 'H-recent', lastSeenAt: now - 1_000, status: 'running' }));
    await putRecord(makeRecord({ id: 'H-silent', lastSeenAt: now - ORPHAN_MS - 1, status: 'running' }));
    mockGetHeldLockNames.mockResolvedValue(null);

    await recoverOrphanedRuns(await listRecords());

    expect((await getRecord('H-recent'))?.status).toBe('running');
    expect((await getRecord('H-silent'))?.status).toBe('disconnected');
  });

  test('a run this tab follows is never recovered, and nothing is asked when nothing is active', async () => {
    await putRecord(makeRecord({ id: 'H-mine', status: 'running' }));
    mockIsObservedHere.mockReturnValue(true);

    expect(await recoverOrphanedRuns(await listRecords())).toBe(false);
    expect(mockGetHeldLockNames).not.toHaveBeenCalled();
  });
});
