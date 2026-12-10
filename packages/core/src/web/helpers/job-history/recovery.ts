import { getHeldLockNames, OBSERVE_LOCK_PREFIX } from './locks';
import { isObservedHere } from './observedRuns';
import { updateRecord } from './repository';
import { applyRollingCap } from './retention';
import type { JobRecord } from './types';
import { isFinished } from './types';

/** Without the Web Locks API, an active run nobody has updated for this long is taken as orphaned */
export const ORPHAN_MS = 10 * 60 * 1000;

/**
 * Active runs no tab follows any more (the tab or app closed mid-run, or crashed mid-dispatch) become
 * Outcome unknown. A run staged before dispatch keeps the uncertainty: nobody can tell whether its bytes
 * left, so it needs a fresh operator action like any other unknown result.
 *
 * @returns whether anything changed
 */
export const recoverOrphanedRuns = async (records: JobRecord[]): Promise<boolean> => {
  const candidates = records.filter(({ id, status }) => !isFinished(status) && !isObservedHere(id));

  if (candidates.length === 0) return false;

  const held = await getHeldLockNames();
  const now = Date.now();
  const orphans = candidates.filter((record) =>
    held
      ? !held.has(`${OBSERVE_LOCK_PREFIX}${record.id}`)
      : now - (record.lastSeenAt ?? record.sentAt ?? record.attemptedAt) > ORPHAN_MS,
  );

  if (orphans.length === 0) return false;

  for (const orphan of orphans) {
    await updateRecord(
      orphan.id,
      (current) =>
        isFinished(current.status) || isObservedHere(current.id)
          ? null
          : {
              ...current,
              staged: false,
              status: 'disconnected',
              statusHistory: [...current.statusHistory, { at: now, status: 'disconnected' }],
              unknownReason: current.staged ? 'ambiguous-dispatch' : 'not-observed',
            },
      // an attempt that may have left becomes the machine's last dispatch, as it would have on accept
      { pointer: orphan.staged ? 'if-newer' : false },
    );
  }

  await applyRollingCap();

  return true;
};
