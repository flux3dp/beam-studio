import { getStorage, setStorage, useStorageStore } from '@core/app/stores/storageStore';

/**
 * The base disc printed under each alignment mark: keeps the black mark
 * detectable on transparent material cut over a dark bed. A setting of the
 * user's printer rather than of one sheet (some UV printers print nothing for
 * pure white), so it lives in the app storage and the next run starts with it.
 */
export interface MarkBase {
  /** `#rrggbb`; kept while disabled so the switch brings it back */
  color: string;
  enabled: boolean;
}

const DEFAULT_MARK_BASE: MarkBase = { color: '#ffffff', enabled: true };

export const useMarkBase = (): MarkBase => useStorageStore((state) => state['pnc-mark-base']) ?? DEFAULT_MARK_BASE;

export const setMarkBase = (markBase: MarkBase): void => setStorage('pnc-mark-base', markBase);

/** Color of the disc to draw, null when the base is off */
export const getMarkBaseColor = (): null | string => {
  const { color, enabled } = getStorage('pnc-mark-base') ?? DEFAULT_MARK_BASE;

  return enabled ? color : null;
};
