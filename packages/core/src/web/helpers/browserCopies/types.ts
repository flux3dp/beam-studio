export type Retention = 'keep' | 'skip';

export interface CopySettings {
  /** Moves on with every Turn off and clear or app reset; every write compares it */
  clearGeneration: number;
  /** null until the user chooses */
  retention: null | Retention;
  schemaVersion: number;
}

/** A working session's last complete checkpoint. Metadata only; the bytes live in the payload store. */
export interface DraftMeta {
  byteCount: number;
  digest: string;
  id: string;
  /** Display stem; null for an untitled drawing */
  name: null | string;
  /** The recent copy this document came from, if any */
  parentRecentId: null | string;
  /** Base of the edits, absent in legacy drafts. */
  parentRecentRevision?: null | number;
  /** The writer's committed revision */
  revision: number;
  updatedAt: number;
  workarea: null | string;
}

/** A reopenable copy of a locally opened or saved project. Metadata only. */
export interface RecentMeta {
  byteCount: number;
  digest: string;
  id: string;
  lastUsedAt: number;
  name: string;
  revision: number;
  savedAt: number;
  thumbnailBytes: number;
  workarea: null | string;
}

export interface PayloadRecord {
  blob: Blob;
  /** Small preview (data URL) for a recent copy */
  thumbnail: null | string;
}

export type CopyKind = 'draft' | 'recent';

export type CopyMeta<K extends CopyKind> = K extends 'draft' ? DraftMeta : RecentMeta;

export const ERROR_CODES = {
  /** Another tab cleared the copies (or the app was reset) since this tab read the settings */
  cleared: 'cleared',
  /** The stored bytes do not match their record */
  corrupt: 'corrupt',
  /** The user discarded this draft (maybe in another tab) */
  discarded: 'discarded',
  /** The record is gone */
  missing: 'missing',
  /** Retention is not on */
  off: 'off',
  /** One project is over the per-file limit */
  oversize: 'oversize',
  /** The combined limit (or the browser's quota) leaves no room */
  quota: 'quota',
  /** No usable IndexedDB */
  unavailable: 'unavailable',
} as const;

export type BrowserCopiesErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export class BrowserCopiesError extends Error {
  code: BrowserCopiesErrorCode;

  constructor(code: BrowserCopiesErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'BrowserCopiesError';
    this.code = code;
  }
}

export const getErrorCode = (error: unknown): BrowserCopiesErrorCode | null => {
  if (error instanceof BrowserCopiesError) return error.code;

  // the browser's own quota error, raised by a put or at commit
  if (error && typeof error === 'object' && (error as { name?: string }).name === 'QuotaExceededError') {
    return ERROR_CODES.quota;
  }

  return null;
};
