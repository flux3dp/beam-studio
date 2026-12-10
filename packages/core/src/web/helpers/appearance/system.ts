import { APPEARANCE_DEV_STORAGE_KEY, SYSTEM_DARK_QUERY } from './constants';

/** The development setting (see constants.ts); false when storage cannot be read */
export const isAppearanceDevEnabled = (): boolean => {
  try {
    return window.localStorage.getItem(APPEARANCE_DEV_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

const getQuery = (): MediaQueryList | undefined => {
  try {
    return window.matchMedia?.(SYSTEM_DARK_QUERY) ?? undefined;
  } catch {
    return undefined;
  }
};

/** Whether the OS (or Electron's nativeTheme) asks for dark; undefined when there is no signal */
export const getSystemPrefersDark = (): boolean | undefined => getQuery()?.matches;

/** Calls back on every OS appearance change; returns the unsubscribe */
export const watchSystemAppearance = (listener: (prefersDark: boolean) => void): (() => void) => {
  const query = getQuery();

  if (!query) return () => {};

  const handler = (event: MediaQueryListEvent) => listener(event.matches);

  if (query.addEventListener) {
    query.addEventListener('change', handler);

    return () => query.removeEventListener('change', handler);
  }

  // Safari before 14
  query.addListener?.(handler);

  return () => query.removeListener?.(handler);
};
