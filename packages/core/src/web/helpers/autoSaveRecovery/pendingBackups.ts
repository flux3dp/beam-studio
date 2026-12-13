/**
 * Which auto-save backups belong to work that was never closed normally (desktop only).
 *
 * auto-save-helper writes a backup file every few minutes while a document has unsaved changes, but
 * a file alone does not say whether its document was saved afterwards. This record does: an entry
 * is added (or refreshed) with every backup, and removed when the document's unsaved state ends
 * normally — saved, replaced, cleared, or its tab closed through the unsaved-changes question. The
 * app never tries to detect a crash: an entry that is still there at a later launch, with its file,
 * is by construction work that was lost, and the first editor tab of that launch offers it once.
 *
 * Entries carry the run of the app that wrote them, because tab ids start over with every launch.
 */
import tabController from '@core/app/actions/tabController';
import { TabEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';
import fs from '@core/implementations/fileSystem';
import storage from '@core/implementations/storage';

import type { PendingBackup, PendingBackupsRecord } from './types';
import { PENDING_BACKUPS_STORAGE_KEY } from './types';

export { PENDING_BACKUPS_STORAGE_KEY };

type Owner = { sessionId: string; tabId: number };

let sessionId: null | string | undefined;
// whether this tab has an entry of its own: turning clean without one costs no storage access
let hasOwnBackup = false;

/** This run of the app, the same in every tab; null where there is no main process to ask (web, tests) */
export const getSessionId = (): null | string => {
  if (sessionId === undefined) {
    try {
      const id: unknown = communicator.sendSync(TabEvents.GetSessionId);

      sessionId = typeof id === 'string' && id ? id : null;
    } catch (error) {
      // without a run to stamp entries with, nothing is recorded and nothing is offered
      console.error('Auto save recovery: could not ask for the session id', error);
      sessionId = null;
    }
  }

  return sessionId;
};

const getOwner = (): null | Owner => {
  const session = getSessionId();
  // the id auto-save-helper puts in the backup's file name
  const tabId = tabController.currentId;

  return session && typeof tabId === 'number' ? { sessionId: session, tabId } : null;
};

const isOwnedBy = (backup: PendingBackup, owner: Owner): boolean =>
  backup.sessionId === owner.sessionId && backup.tabId === owner.tabId;

const isOwner = (value: unknown): value is Owner =>
  Boolean(value) && typeof (value as Owner).sessionId === 'string' && typeof (value as Owner).tabId === 'number';

const isBackup = (value: unknown): value is PendingBackup => {
  if (!isOwner(value)) return false;

  const { name, path, writtenAt } = value as Partial<PendingBackup>;

  return (name === null || typeof name === 'string') && typeof path === 'string' && typeof writtenAt === 'number';
};

/** Whatever is stored, as a record: an unknown shape reads as nothing pending */
const normalize = (stored: unknown): PendingBackupsRecord => {
  const { backups, notice } = (stored && typeof stored === 'object' ? stored : {}) as Partial<PendingBackupsRecord>;

  return {
    backups: Array.isArray(backups) ? backups.filter(isBackup) : [],
    ...(isOwner(notice) ? { notice: { sessionId: notice.sessionId, tabId: notice.tabId } } : {}),
  };
};

const exists = (path: string): boolean => {
  try {
    return fs.exists(path);
  } catch {
    return false;
  }
};

// Main serializes the comparison and write. A concurrent tab may have claimed the notice
// or recorded a backup, so replay the change against disk instead of replacing its entry.
const update = (change: (record: PendingBackupsRecord) => null | PendingBackupsRecord): void => {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const previous: unknown = storage.get(PENDING_BACKUPS_STORAGE_KEY);

    if (previous === null) throw new Error('Could not read pending backups');

    const next = change(normalize(previous));

    if (!next) return;

    const result: unknown = communicator.sendSync(TabEvents.CommitPendingBackups, previous, next);

    if (result === 'committed') return;

    if (result !== 'conflict') throw new Error('Could not commit pending backups');
  }

  throw new Error('Concurrent changes to pending backups');
};

// The record is bookkeeping: failing to keep it must never break a save, a backup or a close
const safely = (what: string, run: () => void): boolean => {
  try {
    run();

    return true;
  } catch (error) {
    console.error(`Auto save recovery: failed to ${what}`, error);

    return false;
  }
};

const withNotice = (backups: PendingBackup[], notice: PendingBackupsRecord['notice']): PendingBackupsRecord => ({
  backups,
  ...(notice ? { notice } : {}),
});

/**
 * auto-save wrote a backup of this tab's unsaved document: it replaces the tab's previous entry.
 * Leftovers of an earlier run whose file the rotation has removed meanwhile are dropped on the way,
 * so a notice that lists them follows.
 */
export const recordBackup = ({
  name,
  path,
  writtenAt = Date.now(),
}: {
  name: null | string;
  path: string;
  writtenAt?: number;
}): boolean => {
  const owner = getOwner();

  if (!owner) return false;

  return safely('record a backup', () => {
    update(({ backups, notice }) =>
      withNotice(
        [
          ...backups.filter(
            (backup) => !isOwnedBy(backup, owner) && (backup.sessionId === owner.sessionId || exists(backup.path)),
          ),
          { name, path, writtenAt, ...owner },
        ],
        notice,
      ),
    );
    hasOwnBackup = true;
  });
};

/**
 * This tab's document is no longer unsaved work to recover: it was saved, replaced or cleared, or
 * the tab is closing through the normal flow (Don't Save included). The backup file stays for the
 * rotation to remove.
 */
export const forgetOwnBackup = (): void => {
  if (!hasOwnBackup) return;

  const owner = getOwner();

  if (!owner) return;

  // A failed write can be retried at the next clean transition or normal close.
  const forgotten = safely('forget a backup', () =>
    update(({ backups, notice }) => {
      const others = backups.filter((backup) => !isOwnedBy(backup, owner));

      return others.length === backups.length ? null : withNotice(others, notice);
    }),
  );

  if (forgotten) hasOwnBackup = false;
};

/**
 * Asked by an editor tab once the user has opened it. True when this tab shows the recovery notice
 * of this run: the first editor tab to ask while backups of an earlier run are still there, and
 * that same tab whenever it asks again. Entries whose file is gone are dropped without a word.
 */
export const claimRecoveryNotice = (): boolean => {
  const owner = getOwner();
  let isHolder = false;

  if (!owner) return false;

  const succeeded = safely('look for backups to recover', () =>
    update((record) => {
      const backups = record.backups.filter((backup) => backup.sessionId === owner.sessionId || exists(backup.path));
      const hasLeftovers = backups.some((backup) => backup.sessionId !== owner.sessionId);
      // a notice of an earlier run says nothing about this one
      const current = record.notice?.sessionId === owner.sessionId ? record.notice : undefined;
      const notice = current ?? (hasLeftovers ? owner : undefined);

      isHolder = notice?.tabId === owner.tabId;

      const isUnchanged =
        backups.length === record.backups.length &&
        notice?.sessionId === record.notice?.sessionId &&
        notice?.tabId === record.notice?.tabId;

      return isUnchanged ? null : withNotice(backups, notice);
    }),
  );

  return succeeded && isHolder;
};

/** Discard in the notice: the backup is not offered again. Its file is left alone. */
export const discardBackup = (backup: PendingBackup): void => {
  safely('discard a backup', () =>
    update(({ backups, notice }) => {
      const others = backups.filter((other) => !isOwnedBy(other, backup));

      return others.length === backups.length ? null : withNotice(others, notice);
    }),
  );
};

/**
 * A restored backup becomes the pending backup of the tab it was restored in: it leaves the notice,
 * goes when the restored document is saved or closed normally, and is offered again if this run
 * ends badly too before auto-save has written a newer one.
 */
export const adoptBackup = (backup: PendingBackup): void => {
  const owner = getOwner();

  if (!owner) return;

  safely('adopt a restored backup', () => {
    update(({ backups, notice }) =>
      withNotice(
        [...backups.filter((other) => !isOwnedBy(other, backup) && !isOwnedBy(other, owner)), { ...backup, ...owner }],
        notice,
      ),
    );
    hasOwnBackup = true;
  });
};

/** What the notice lists: the backups left by earlier runs, newest first */
export const listRecoverableBackups = (record: unknown): PendingBackup[] => {
  const session = getSessionId();

  if (!session) return [];

  return normalize(record)
    .backups.filter((backup) => backup.sessionId !== session)
    .sort((a, b) => b.writtenAt - a.writtenAt);
};

export const getBackupId = ({ sessionId: session, tabId }: PendingBackup): string => `${session}:${tabId}`;

export const resetPendingBackupsForTesting = (): void => {
  sessionId = undefined;
  hasOwnBackup = false;
};
