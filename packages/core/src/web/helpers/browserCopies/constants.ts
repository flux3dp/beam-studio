export const DB_NAME = 'beam-studio-browser-copies';
export const DB_VERSION = 1;
export const SCHEMA_VERSION = 1;

export const STORE_NAMES = {
  drafts: 'drafts',
  payloads: 'payloads',
  recents: 'recents',
  settings: 'settings',
  tombstones: 'tombstones',
} as const;

export type StoreName = (typeof STORE_NAMES)[keyof typeof STORE_NAMES];

export const ALL_STORE_NAMES: StoreName[] = Object.values(STORE_NAMES);

/** The single record of the settings store */
export const SETTINGS_KEY = 'settings';

export const MiB = 1024 * 1024;
/** One project's native bytes */
export const MAX_PAYLOAD_BYTES = 50 * MiB;
/** Everything kept, previews included */
export const MAX_TOTAL_BYTES = 100 * MiB;
export const MAX_RECENTS = 10;

/** A checkpoint is tried this long after the last committed change… */
export const IDLE_DELAY_MS = 2000;
/** …and at least this often during sustained editing */
export const MAX_WAIT_MS = 30000;

export const CHANNEL_NAME = 'beam-studio-browser-copies';
/** sessionStorage: the draft this tab's last document wrote. A hint only, never write ownership. */
export const SESSION_HINT_KEY = 'beam-studio-browser-copies-last-draft';
/** Web Locks name prefix: a live editor holds one for the draft it writes */
export const LOCK_PREFIX = 'beam-studio-draft:';
