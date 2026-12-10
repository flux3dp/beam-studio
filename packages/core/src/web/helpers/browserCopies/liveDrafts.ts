import { LOCK_PREFIX, SESSION_HINT_KEY } from './constants';

/**
 * Which drafts a live editor is writing, through the Web Locks API: a writer holds a lock named
 * after its draft for as long as its document stays open. A suspended or closed tab's lock does not
 * block a manual Restore; it only keeps the unsolicited recovery offer away from that draft.
 * Without the API nothing is held and every draft can be offered.
 */
interface LockManagerLike {
  query(): Promise<{ held?: Array<{ name?: string }> }>;
  request(name: string, callback: () => Promise<void>): Promise<void>;
}

const getLocks = (): LockManagerLike | null => {
  const locks = (globalThis.navigator as undefined | { locks?: LockManagerLike })?.locks;

  return locks && typeof locks.request === 'function' && typeof locks.query === 'function' ? locks : null;
};

let held: null | { id: string; release: () => void } = null;

export const holdDraftLock = (id: string): void => {
  if (held?.id === id) return;

  releaseDraftLock();

  const locks = getLocks();

  if (!locks) return;

  let release = () => {};
  const until = new Promise<void>((resolve) => {
    release = resolve;
  });

  held = { id, release };
  locks
    .request(`${LOCK_PREFIX}${id}`, () => until)
    .catch((error) => {
      console.warn('Browser copies: could not hold the draft lock', error);
    });
};

export const releaseDraftLock = (): void => {
  held?.release();
  held = null;
};

export const getLiveDraftIds = async (): Promise<string[]> => {
  const locks = getLocks();

  if (!locks) return held ? [held.id] : [];

  try {
    const { held: heldLocks = [] } = await locks.query();

    return heldLocks
      .map(({ name }) => name ?? '')
      .filter((name) => name.startsWith(LOCK_PREFIX))
      .map((name) => name.slice(LOCK_PREFIX.length));
  } catch {
    return held ? [held.id] : [];
  }
};

export const readSessionHint = (): null | string => {
  try {
    return window.sessionStorage.getItem(SESSION_HINT_KEY);
  } catch {
    return null;
  }
};

export const writeSessionHint = (id: null | string): void => {
  try {
    if (id) window.sessionStorage.setItem(SESSION_HINT_KEY, id);
    else window.sessionStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // storage blocked: the hint is only a preference between drafts
  }
};
