import type { IDeviceInfo } from '@core/interfaces/IDevice';

/**
 * Cross-tab coordination through the Web Locks API (shared by every tab of one origin, and by the
 * desktop tabs of one session). Without it, an in-process set still keeps one tab from launching twice.
 */
type LockManagerLike = {
  query: () => Promise<{ held?: Array<{ name?: string }> }>;
  request: (
    name: string,
    options: { ifAvailable?: boolean },
    callback: (lock: unknown) => Promise<unknown>,
  ) => Promise<unknown>;
};

const getLockManager = (): LockManagerLike | null =>
  (typeof navigator !== 'undefined' && (navigator as unknown as { locks?: LockManagerLike }).locks) || null;

const localLocks = new Set<string>();

export const LAUNCH_LOCK_PREFIX = 'job-history-launch:';
export const OBSERVE_LOCK_PREFIX = 'job-history-observe:';

/**
 * Runs `fn` while holding `name`, or resolves `{ acquired: false }` at once when another tab or caller
 * holds it. Never waits for a lock: a launch that cannot be guaranteed single does not happen.
 */
export const tryWithLock = async <T>(
  name: string,
  fn: () => Promise<T>,
): Promise<{ acquired: boolean; result?: T }> => {
  if (localLocks.has(name)) return { acquired: false };

  localLocks.add(name);

  try {
    const manager = getLockManager();

    if (!manager) return { acquired: true, result: await fn() };

    let acquired = false;
    let result: T | undefined;

    await manager.request(name, { ifAvailable: true }, async (lock) => {
      if (!lock) return;

      acquired = true;
      result = await fn();
    });

    return { acquired, result };
  } finally {
    localLocks.delete(name);
  }
};

/** A connection may acquire a serial after discovery. Keep the UUID locked even when both are known. */
export const tryLaunch = async <T>(
  { serial, uuid }: Pick<IDeviceInfo, 'serial' | 'uuid'>,
  launch: () => Promise<T>,
): Promise<{ acquired: boolean; result?: T }> => {
  if (!serial && !uuid) return { acquired: false };

  const bySerial = () => tryWithLock(`${LAUNCH_LOCK_PREFIX}${serial}`, launch);

  if (!uuid || uuid === serial) return bySerial();

  const name = `${LAUNCH_LOCK_PREFIX}${uuid}`;

  if (!serial) return tryWithLock(name, launch);

  // Both requests use ifAvailable. A conflict on either key releases the other without waiting.
  const { result } = await tryWithLock(name, bySerial);

  return result ?? { acquired: false };
};

/** Holds `name` until the returned release is called; marks a run as observed by this tab */
export const holdLock = async (name: string): Promise<() => void> => {
  const manager = getLockManager();

  if (!manager) return () => {};

  return new Promise((resolveRelease) => {
    manager
      .request(name, {}, () => new Promise<void>((release) => resolveRelease(() => release())))
      .catch((error) => {
        console.warn('Failed to hold the job history lock', name, error);
        resolveRelease(() => {});
      });
  });
};

/** Names of the locks held by any tab, or null when the API is missing */
export const getHeldLockNames = async (): Promise<null | Set<string>> => {
  const manager = getLockManager();

  if (!manager) return null;

  try {
    const { held = [] } = await manager.query();

    return new Set(held.map(({ name }) => name ?? ''));
  } catch (error) {
    console.warn('Failed to query job history locks', error);

    return null;
  }
};
