import { makeRecord } from './__fixtures__/makeRecord';
import { createMemoryBackend } from './backend';

const mockRecover = jest.fn();

jest.mock('./recovery', () => ({ recoverOrphanedRuns: (...args: unknown[]) => mockRecover(...args) }));

import { putRecord, setJobHistoryBackend } from './repository';
import { notifyJobHistoryChanged } from './sync';
import { resetJobHistorySubscription, useJobHistoryStore } from './useJobHistoryStore';

describe('useJobHistoryStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetJobHistorySubscription();
    setJobHistoryBackend(createMemoryBackend());
    mockRecover.mockResolvedValue(false);
  });

  afterAll(() => setJobHistoryBackend(undefined));

  test('reads records and machine pointers, newest first', async () => {
    await putRecord(makeRecord({ id: 'H-1', sentAt: 1 }), { pointer: true });
    await putRecord(makeRecord({ id: 'H-2', sentAt: 2 }));
    await useJobHistoryStore.getState().refresh();

    const { loadState, pointers, records } = useJobHistoryStore.getState();

    expect(loadState).toBe('ready');
    expect(records.map(({ id }) => id)).toEqual(['H-2', 'H-1']);
    expect(pointers).toEqual({ FAKESERIAL01: 'H-1' });
    expect(mockRecover).toHaveBeenCalledWith(records);
  });

  test('a failed read is an error, never an empty history; no durable store is unavailable', async () => {
    setJobHistoryBackend({
      destroy: jest.fn(),
      run: () => Promise.reject(new Error('read failed')),
    });
    await useJobHistoryStore.getState().refresh();
    expect(useJobHistoryStore.getState().loadState).toBe('error');

    setJobHistoryBackend(null);
    await useJobHistoryStore.getState().refresh();
    expect(useJobHistoryStore.getState().loadState).toBe('unavailable');
  });

  test('follows committed changes from this or another tab', async () => {
    await useJobHistoryStore.getState().refresh();
    expect(useJobHistoryStore.getState().records).toEqual([]);

    await putRecord(makeRecord({ id: 'H-1' }));
    notifyJobHistoryChanged();

    await new Promise((resolve) => {
      const unsubscribe = useJobHistoryStore.subscribe((state) => {
        if (state.records.length === 1) {
          unsubscribe();
          resolve(null);
        }
      });
    });
    expect(useJobHistoryStore.getState().records[0].id).toBe('H-1');
  });
});
