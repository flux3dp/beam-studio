import type * as PendingBackups from './pendingBackups';
import type { PendingBackup, PendingBackupsRecord } from './types';

const KEY = 'auto-save-pending-backups';

// The record lives in the store on disk, which every tab reads and writes. `disk` stands for it.
// storageStore and the storage implementation are mocked here (not through the central __mocks__,
// which keep two unrelated in-memory states) so that a read sees what any "tab" wrote.
let disk: Record<string, unknown> = {};
const mockSetStorage = jest.fn((key: string, value: unknown) => {
  disk[key] = value;
});

jest.mock('@core/implementations/storage', () => ({ get: (key: string) => disk[key] }));
jest.mock('@core/app/stores/storageStore', () => ({
  setStorage: (key: string, value: unknown) => mockSetStorage(key, value),
}));

let existingFiles = new Set<string>();

jest.mock('@core/implementations/fileSystem', () => ({ exists: (path: string) => existingFiles.has(path) }));

type Module = typeof PendingBackups;

const mockConflict = jest.fn();
const mockSendSync = (sessionId: null | string) => (event: string, previous: unknown, next: unknown) => {
  if (event === 'get-session-id') return sessionId;

  if (event !== 'commit-pending-backups') return undefined;

  mockConflict();

  if (disk[KEY] !== previous) return 'conflict';

  mockSetStorage(KEY, next);

  return 'committed';
};

/** One renderer: its own module state, its own tab id, and the run of the app it belongs to */
const openTab = (tabId: null | number, sessionId: null | string): Module => {
  let tab: Module;

  jest.isolateModules(() => {
    jest.doMock('@core/app/actions/tabController', () => ({ currentId: tabId }));
    jest.doMock('@core/implementations/communicator', () => ({ sendSync: mockSendSync(sessionId) }));
    tab = require('./pendingBackups');
  });

  return tab!;
};

const stored = (): PendingBackupsRecord => disk[KEY] as PendingBackupsRecord;
const backup = (overrides: Partial<PendingBackup> = {}): PendingBackup => ({
  name: 'Box',
  path: '/auto-save/box.beam',
  sessionId: 'run-1',
  tabId: 2,
  writtenAt: 1000,
  ...overrides,
});

describe('pendingBackups', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    disk = {};
    existingFiles = new Set();
  });

  describe('recordBackup', () => {
    it('adds an entry with the backup path, the document name, the time, the tab and the run', () => {
      const tab = openTab(2, 'run-1');

      tab.recordBackup({ name: 'Box', path: '/auto-save/a.beam', writtenAt: 1000 });

      expect(stored()).toEqual({
        backups: [{ name: 'Box', path: '/auto-save/a.beam', sessionId: 'run-1', tabId: 2, writtenAt: 1000 }],
      });
      expect(mockSetStorage).toHaveBeenCalledWith(KEY, stored());
    });

    it('keeps one entry per tab: a newer backup replaces the older one', () => {
      const tab = openTab(2, 'run-1');

      tab.recordBackup({ name: null, path: '/auto-save/a.beam', writtenAt: 1000 });
      tab.recordBackup({ name: 'Box', path: '/auto-save/b.beam', writtenAt: 2000 });

      expect(stored().backups).toEqual([
        { name: 'Box', path: '/auto-save/b.beam', sessionId: 'run-1', tabId: 2, writtenAt: 2000 },
      ]);
    });

    it('replays a conflicting write on the new index when two tabs start from the same record', () => {
      const tab = openTab(2, 'run-1');

      mockConflict.mockImplementationOnce(() => {
        disk[KEY] = { backups: [backup({ tabId: 3 })] };
      });
      tab.recordBackup({ name: 'Another', path: '/b.beam' });
      expect(stored().backups.map(({ tabId }) => tabId)).toEqual([3, 2]);
    });

    it('never drops the entry another tab wrote meanwhile', () => {
      const first = openTab(2, 'run-1');
      const second = openTab(3, 'run-1');

      first.recordBackup({ name: 'A', path: '/auto-save/a.beam', writtenAt: 1000 });
      second.recordBackup({ name: 'B', path: '/auto-save/b.beam', writtenAt: 1100 });
      // the first tab's own copy of the record predates the second tab's entry
      first.recordBackup({ name: 'A', path: '/auto-save/a2.beam', writtenAt: 1200 });

      expect(
        stored()
          .backups.map(({ path }) => path)
          .sort(),
      ).toEqual(['/auto-save/a2.beam', '/auto-save/b.beam']);
    });

    it('drops a leftover of an earlier run once the rotation has removed its file', () => {
      disk[KEY] = {
        backups: [backup({ path: '/auto-save/kept.beam', tabId: 2 }), backup({ path: '/gone.beam', tabId: 3 })],
      };
      existingFiles.add('/auto-save/kept.beam');

      openTab(2, 'run-2').recordBackup({ name: 'New', path: '/auto-save/new.beam', writtenAt: 5000 });

      expect(stored().backups.map(({ path }) => path)).toEqual(['/auto-save/kept.beam', '/auto-save/new.beam']);
    });

    it('does nothing without a run id or a tab id (web, or no main process to ask)', () => {
      openTab(2, null).recordBackup({ name: 'Box', path: '/a.beam' });
      openTab(null, 'run-1').recordBackup({ name: 'Box', path: '/a.beam' });

      expect(mockSetStorage).not.toHaveBeenCalled();
    });

    it('does nothing either when the main process cannot be asked', () => {
      let tab!: Module;
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

      jest.isolateModules(() => {
        jest.doMock('@core/app/actions/tabController', () => ({ currentId: 2 }));
        jest.doMock('@core/implementations/communicator', () => ({}));
        tab = require('./pendingBackups');
      });

      expect(() => tab.recordBackup({ name: 'Box', path: '/a.beam' })).not.toThrow();
      expect(tab.claimRecoveryNotice()).toBe(false);
      expect(tab.listRecoverableBackups({ backups: [backup()] })).toEqual([]);
      expect(mockSetStorage).not.toHaveBeenCalled();
      consoleError.mockRestore();
    });

    it('refuses to overwrite an unavailable index or show a notice after a failed claim', () => {
      const tab = openTab(2, 'run-2');
      const log = jest.spyOn(console, 'error').mockImplementation(() => {});

      disk[KEY] = null;
      expect(tab.recordBackup({ name: 'Box', path: '/a.beam' })).toBe(false);
      expect(mockSetStorage).not.toHaveBeenCalled();

      disk[KEY] = { backups: [backup()] };
      existingFiles.add(backup().path);
      mockSetStorage.mockImplementationOnce(() => {
        throw new Error('disk full');
      });
      expect(tab.claimRecoveryNotice()).toBe(false);
      expect(mockSetStorage).toHaveBeenCalledTimes(1);
      log.mockRestore();
    });

    it('does not let a storage failure escape', () => {
      const tab = openTab(2, 'run-1');
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

      mockSetStorage.mockImplementationOnce(() => {
        throw new Error('EACCES');
      });

      expect(tab.recordBackup({ name: 'Box', path: '/a.beam' })).toBe(false);
      expect(consoleError).toHaveBeenCalled();
      consoleError.mockRestore();
    });
  });

  describe('forgetOwnBackup', () => {
    it('removes this tab’s entry and leaves the others', () => {
      const first = openTab(2, 'run-1');
      const second = openTab(3, 'run-1');

      first.recordBackup({ name: 'A', path: '/auto-save/a.beam' });
      second.recordBackup({ name: 'B', path: '/auto-save/b.beam' });
      first.forgetOwnBackup();

      expect(stored().backups.map(({ name }) => name)).toEqual(['B']);
    });

    it('touches no storage when this tab never recorded a backup', () => {
      disk[KEY] = { backups: [backup()] };

      openTab(2, 'run-2').forgetOwnBackup();

      expect(mockSetStorage).not.toHaveBeenCalled();
      expect(stored().backups).toHaveLength(1);
    });

    it('retries a failed cleanup at the next normal close', () => {
      const tab = openTab(2, 'run-1');
      const log = jest.spyOn(console, 'error').mockImplementation(() => {});

      try {
        tab.recordBackup({ name: 'A', path: '/auto-save/a.beam' });
        mockSetStorage.mockImplementationOnce(() => {
          throw new Error('index unavailable');
        });
        tab.forgetOwnBackup();
        expect(stored().backups).toHaveLength(1);
        tab.forgetOwnBackup();
        expect(stored().backups).toEqual([]);
      } finally {
        log.mockRestore();
      }
    });
  });

  describe('claimRecoveryNotice', () => {
    beforeEach(() => {
      disk[KEY] = { backups: [backup({ path: '/auto-save/box.beam' })] };
      existingFiles.add('/auto-save/box.beam');
    });

    it('gives the notice to the first editor tab of a later run, and to no other tab of that run', () => {
      const first = openTab(2, 'run-2');
      const second = openTab(3, 'run-2');

      expect(first.claimRecoveryNotice()).toBe(true);
      expect(second.claimRecoveryNotice()).toBe(false);
      // the same tab asking again (its editor mounted again) still has it
      expect(first.claimRecoveryNotice()).toBe(true);
      expect(stored().notice).toEqual({ sessionId: 'run-2', tabId: 2 });
      expect(stored().backups).toHaveLength(1);
    });

    it('offers again in the next run what was left unanswered', () => {
      expect(openTab(2, 'run-2').claimRecoveryNotice()).toBe(true);
      expect(openTab(2, 'run-3').claimRecoveryNotice()).toBe(true);
      expect(stored().notice).toEqual({ sessionId: 'run-3', tabId: 2 });
    });

    it('drops an entry whose file no longer exists without a word, and then has nothing to show', () => {
      existingFiles.clear();

      expect(openTab(2, 'run-2').claimRecoveryNotice()).toBe(false);
      expect(stored()).toEqual({ backups: [] });
    });

    it('does not take the backups of the tabs that are open now for leftovers', () => {
      disk[KEY] = { backups: [backup({ sessionId: 'run-2', tabId: 3 })] };

      expect(openTab(2, 'run-2').claimRecoveryNotice()).toBe(false);
      // a live tab's file may not be on disk yet: its entry is left alone
      expect(stored().backups).toHaveLength(1);
      expect(mockSetStorage).not.toHaveBeenCalled();
    });

    it('reads anything that is not a record as nothing pending', () => {
      disk[KEY] = 'corrupt';

      expect(openTab(2, 'run-2').claimRecoveryNotice()).toBe(false);
    });
  });

  describe('listRecoverableBackups', () => {
    it('lists the backups of earlier runs, newest first, and none of this run', () => {
      const tab = openTab(2, 'run-2');
      const record = {
        backups: [
          backup({ name: 'Old', writtenAt: 1000 }),
          backup({ name: 'Live', sessionId: 'run-2', tabId: 3, writtenAt: 3000 }),
          backup({ name: 'Newer', tabId: 4, writtenAt: 2000 }),
        ],
      };

      expect(tab.listRecoverableBackups(record).map(({ name }) => name)).toEqual(['Newer', 'Old']);
      expect(tab.listRecoverableBackups(undefined)).toEqual([]);
      expect(openTab(2, null).listRecoverableBackups(record)).toEqual([]);
    });
  });

  describe('discardBackup', () => {
    it('drops the entry and leaves the file alone', () => {
      const leftover = backup();

      disk[KEY] = { backups: [leftover, backup({ name: 'Other', tabId: 5 })] };
      existingFiles.add(leftover.path);

      openTab(2, 'run-2').discardBackup(leftover);

      expect(stored().backups.map(({ name }) => name)).toEqual(['Other']);
      expect(existingFiles.has(leftover.path)).toBe(true);
    });
  });

  describe('adoptBackup', () => {
    it('moves a restored backup to the tab it was restored in, so it leaves the notice', () => {
      const leftover = backup();
      const tab = openTab(2, 'run-2');

      disk[KEY] = { backups: [leftover], notice: { sessionId: 'run-2', tabId: 2 } };
      tab.adoptBackup(leftover);

      expect(stored()).toEqual({
        backups: [{ ...leftover, sessionId: 'run-2', tabId: 2 }],
        notice: { sessionId: 'run-2', tabId: 2 },
      });
      expect(tab.listRecoverableBackups(stored())).toEqual([]);
    });

    it('is forgotten like any other backup when the restored document is saved or closed normally', () => {
      const leftover = backup();
      const tab = openTab(2, 'run-2');

      disk[KEY] = { backups: [leftover] };
      tab.adoptBackup(leftover);
      tab.forgetOwnBackup();

      expect(stored().backups).toEqual([]);
    });

    it('is offered again by the next run if this one ends without a normal close too', () => {
      const leftover = backup();

      disk[KEY] = { backups: [leftover] };
      existingFiles.add(leftover.path);
      openTab(2, 'run-2').adoptBackup(leftover);

      const nextRun = openTab(2, 'run-3');

      expect(nextRun.claimRecoveryNotice()).toBe(true);
      expect(nextRun.listRecoverableBackups(stored()).map(({ path }) => path)).toEqual([leftover.path]);
    });
  });
});
