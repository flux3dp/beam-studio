import { create } from 'zustand';

import { recoverOrphanedRuns } from './recovery';
import { getPointers, JobHistoryUnavailableError, listRecords } from './repository';
import { subscribeJobHistoryChanged } from './sync';
import type { JobRecord } from './types';

/**
 * - `idle`: never read in this tab
 * - `loading`: first read in flight (later refreshes keep the rows they have)
 * - `error`: the read failed; never shown as an empty history
 * - `unavailable`: no durable storage in this browser
 */
export type JobHistoryLoadState = 'error' | 'idle' | 'loading' | 'ready' | 'unavailable';

interface State {
  loadState: JobHistoryLoadState;
  /** machine serial → ID of its last dispatch (the record may be gone) */
  pointers: Record<string, string>;
  /** newest first */
  records: JobRecord[];
  /** bumps on every committed read, so open views can tell another tab changed something */
  revision: number;
}

interface Actions {
  refresh: () => Promise<void>;
}

let unsubscribe: (() => void) | null = null;
let pending: null | Promise<void> = null;
let again = false;

const read = async (): Promise<{ pointers: Record<string, string>; records: JobRecord[] }> => {
  const records = await listRecords();

  if (await recoverOrphanedRuns(records)) return { pointers: await getPointers(), records: await listRecords() };

  return { pointers: await getPointers(), records };
};

export const useJobHistoryStore = create<Actions & State>((set, get) => {
  const load = async (): Promise<void> => {
    if (get().loadState === 'idle' || get().loadState === 'unavailable' || get().loadState === 'error') {
      set({ loadState: 'loading' });
    }

    try {
      const { pointers, records } = await read();

      set((state) => ({ loadState: 'ready', pointers, records, revision: state.revision + 1 }));
    } catch (error) {
      console.error('Failed to read job history', error);
      set({ loadState: error instanceof JobHistoryUnavailableError ? 'unavailable' : 'error' });
    }
  };

  return {
    loadState: 'idle',
    pointers: {},
    records: [],
    refresh: async () => {
      // follow other tabs and this tab's own writes from the first read on
      if (!unsubscribe) {
        const onChange = () => void get().refresh();
        const unsubscribeChanges = subscribeJobHistoryChanged(onChange);

        window.addEventListener('focus', onChange);
        unsubscribe = () => {
          unsubscribeChanges();
          window.removeEventListener('focus', onChange);
        };
      }

      // one read at a time; a change during it gets one more read
      if (pending) {
        again = true;

        return pending;
      }

      pending = (async () => {
        do {
          again = false;
          await load();
        } while (again);
      })();

      try {
        await pending;
      } finally {
        pending = null;
      }
    },
    revision: 0,
  };
});

/** Specs: drop the subscription so the next refresh subscribes again */
export const resetJobHistorySubscription = (): void => {
  unsubscribe?.();
  unsubscribe = null;
  pending = null;
  again = false;
};
