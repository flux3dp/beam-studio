import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';

export { formatShortDate } from './formatShortDate';
export { formatDueReasons, formatRunningTime, formatUsageTotals } from './formatUsage';

/** A machine the checklist can be shown for: a connected device, a previously-seen one, or a bare model. */
export interface Selection {
  key: string;
  model: WorkAreaModel;
  nickname?: string;
  /** Only a discovered machine can be connected for guided maintenance. */
  uuid?: string;
}

/** Key prefix of a bare model entry: a schedule with no physical machine behind it. */
export const MODEL_KEY_PREFIX = 'model:';

export const isBareModelKey = (key: string): boolean => key.startsWith(MODEL_KEY_PREFIX);

/** Last characters of the serial or UUID, shown beside a machine name that another machine shares. */
export const keySuffix = (key: string): string => key.slice(-4);

/** Human-readable model name, e.g. 'Beambox II'. */
export const modelLabel = (model: WorkAreaModel): string => getWorkarea(model).label;
