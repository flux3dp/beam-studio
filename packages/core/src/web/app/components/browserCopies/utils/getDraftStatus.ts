import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import type { WriteState } from '@core/helpers/browserCopies/store';
import type { ILang } from '@core/interfaces/ILang';

export interface DraftStatus {
  /** A failure the user should act on (Save a file) */
  isProblem: boolean;
  text: string;
}

/**
 * The editor's one-line checkpoint status. While a checkpoint is being written the previous time
 * stays; after a failure the time shown is still the last one that actually committed.
 */
export const getDraftStatus = ({
  formatTime,
  isCloudDocument,
  isDirty,
  isUnavailable,
  lastKeptAt,
  t,
  writeState,
}: {
  formatTime: (time: number) => string;
  isCloudDocument: boolean;
  isDirty: boolean;
  isUnavailable: boolean;
  lastKeptAt: null | number;
  t: ILang['browser_copies'];
  writeState: WriteState;
}): DraftStatus | null => {
  const kept = lastKeptAt ? sprintf(t.kept_at, formatTime(lastKeptAt)) : null;
  const lastKept = lastKeptAt ? sprintf(t.last_kept_at, formatTime(lastKeptAt)) : t.none_kept;

  if (isUnavailable) return isDirty ? { isProblem: true, text: t.unavailable } : null;

  if (isCloudDocument) return isDirty ? { isProblem: false, text: t.cloud_project } : null;

  return match(writeState)
    .returnType<DraftStatus | null>()
    .with('writing', () => ({ isProblem: false, text: kept ?? t.keeping }))
    .with('kept', () => (kept ? { isProblem: false, text: kept } : null))
    .with('failed', () => ({ isProblem: true, text: `${t.write_failed} ${lastKept}` }))
    .with('oversize', () => ({ isProblem: true, text: `${t.oversize} ${lastKept}` }))
    .with('quota', () => ({ isProblem: true, text: `${t.quota} ${lastKept}` }))
    .with('idle', () => null)
    .exhaustive();
};
