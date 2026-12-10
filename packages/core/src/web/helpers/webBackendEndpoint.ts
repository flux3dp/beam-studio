/**
 * The backend address the web app's sockets connect to when they do not name one (on web the machine
 * itself serves the API). The remembered address lives in localStorage, shared by every tab of the app:
 * it is where a new tab starts. A tab already working with a machine keeps its own address when another
 * tab moves the remembered one, and moves only when it switches machine itself.
 */

export interface WebBackendEndpoint {
  host: null | string;
  port: null | string;
}

/** What it takes to put the address back after a switch that did not work out */
export interface WebBackendSnapshot {
  pinned: null | WebBackendEndpoint;
  remembered: WebBackendEndpoint;
}

export const DEFAULT_WEB_BACKEND_PORT = '8000';

const readRemembered = (): WebBackendEndpoint => ({
  host: localStorage.getItem('host'),
  port: localStorage.getItem('port'),
});

const writeRemembered = ({ host, port }: WebBackendEndpoint): void => {
  if (host === null) localStorage.removeItem('host');
  else localStorage.setItem('host', host);

  if (port === null) localStorage.removeItem('port');
  else localStorage.setItem('port', port);
};

/** This tab's own address, once it must no longer follow the remembered one */
let pinned: null | WebBackendEndpoint = null;
/** The address this tab's sockets were last opened with */
let lastUsed: null | WebBackendEndpoint = null;

/** Address for a socket opened (or reopened) now, without a host of its own */
export const getWebBackendEndpoint = (): WebBackendEndpoint => {
  const endpoint = pinned ?? readRemembered();

  lastUsed = endpoint;

  return endpoint;
};

/**
 * Move the remembered address from this tab, which follows it as before (the setup pages' connection
 * test, the QR launch). An address this tab had kept for itself is given up.
 */
export const setRememberedWebBackend = (endpoint: WebBackendEndpoint): void => {
  pinned = null;
  writeRemembered(endpoint);
};

/** Explicit switch to a machine from the editor: this tab moves now, and new tabs will start there */
export const switchWebBackend = (endpoint: WebBackendEndpoint): void => {
  pinned = { ...endpoint };
  writeRemembered(endpoint);
};

export const snapshotWebBackend = (): WebBackendSnapshot => ({
  pinned: pinned && { ...pinned },
  remembered: readRemembered(),
});

/** Undo a switch: this tab's address and the remembered one as they were */
export const restoreWebBackend = ({ pinned: previousPinned, remembered }: WebBackendSnapshot): void => {
  pinned = previousPinned && { ...previousPinned };
  writeRemembered(remembered);
};

/**
 * Another tab moved the remembered address (storage events only reach the other tabs). This tab stays
 * with the address its sockets use, so a reconnect does not quietly take it to that tab's machine.
 */
const handleStorage = (e: StorageEvent): void => {
  if (pinned) return;

  if (e.key !== null && e.key !== 'host' && e.key !== 'port') return;

  if (e.storageArea && e.storageArea !== localStorage) return;

  if (lastUsed) {
    pinned = { ...lastUsed };

    return;
  }

  // no socket opened yet: keep what was remembered before the change
  const previous = readRemembered();

  if (e.key === 'host' || e.key === 'port') previous[e.key] = e.oldValue;

  pinned = previous;
};

if (typeof window !== 'undefined') window.addEventListener('storage', handleStorage);
