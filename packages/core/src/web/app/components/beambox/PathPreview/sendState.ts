import { PlayState } from './playState';

/**
 * Where "Send to Machine…" stands: it is enabled only for `whole` (timeline at either endpoint, the
 * whole job) and `from` (a point inside the job, the rest of the job).
 */
export type SendState = 'empty' | 'end' | 'from' | 'loading' | 'playing' | 'sending' | 'whole';

export const isSendEnabled = (state: SendState): boolean => state === 'whole' || state === 'from';

/**
 * @param endMargin sim time before `simTimeMax` from which the timeline counts as the end; the
 *   same cutoff `handleStartHere` uses to decide whether there is anything left to slice
 */
export const getSendState = ({
  endMargin,
  hasPath,
  isLoaded,
  isSending,
  playState,
  simTime,
  simTimeMax,
}: {
  endMargin: number;
  hasPath: boolean;
  isLoaded: boolean;
  isSending: boolean;
  playState: PlayState;
  simTime: number;
  simTimeMax: number;
}): SendState => {
  if (!isLoaded) return 'loading';

  if (!hasPath) return 'empty';

  if (isSending) return 'sending';

  if (playState === PlayState.PLAY) return 'playing';

  if (simTime === 0 || simTime >= simTimeMax) return 'whole';

  if (simTime >= simTimeMax - endMargin) return 'end';

  return 'from';
};
