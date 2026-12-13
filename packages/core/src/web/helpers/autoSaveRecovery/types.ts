export const PENDING_BACKUPS_STORAGE_KEY = 'auto-save-pending-backups';

/**
 * The newest auto-save backup of one document that still has unsaved changes (desktop only). The
 * entry is written with the backup file and removed when the document's unsaved state ends
 * normally, so one that is still there at a later launch is work that was never closed normally.
 */
export interface PendingBackup {
  /** The document's name as the title showed it; null for an untitled drawing */
  name: null | string;
  /** Absolute path of the backup .beam file in the auto-save folder */
  path: string;
  /** The run of the app that owns the entry (TabEvents.GetSessionId) */
  sessionId: string;
  /** The tab (webContents id) whose document it backs up; unique within one run only */
  tabId: number;
  /** When the backup file was written, in ms since the epoch */
  writtenAt: number;
}

/** Stored under 'auto-save-pending-backups', shared by every tab and kept across launches */
export interface PendingBackupsRecord {
  /** At most one entry per (sessionId, tabId) */
  backups: PendingBackup[];
  /** The tab that shows the recovery notice of a run: the first editor tab that found leftovers */
  notice?: { sessionId: string; tabId: number };
}
