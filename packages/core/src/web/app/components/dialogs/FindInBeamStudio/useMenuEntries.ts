import { useMemo } from 'react';

import useI18n from '@core/helpers/useI18n';

import { useFindMenuSnapshotStore } from './menuSnapshotStore';
import type { MenuEntry } from './types';
import { getWebMenuEntries } from './utils/menuEntries';

export type MenuEntriesStatus = 'error' | 'loading' | 'ready';

export interface MenuEntriesState {
  entries: MenuEntry[];
  retry: () => void;
  status: MenuEntriesStatus;
}

const noop = () => {};

/** The menu leaves of the web top bar, rebuilt whenever the mounted menu re-renders. */
export const useMenuEntries = (): MenuEntriesState => {
  const lang = useI18n();
  const nodes = useFindMenuSnapshotStore((state) => state.nodes);
  const entries = useMemo(() => (nodes ? getWebMenuEntries(nodes, lang) : []), [nodes, lang]);

  return { entries, retry: noop, status: 'ready' };
};
