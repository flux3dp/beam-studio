import type { RefObject } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { MenuEvents, TabEvents } from '@core/app/constants/ipcEvents';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import communicator from '@core/implementations/communicator';

import { useFindMenuSnapshotStore } from './menuSnapshotStore';
import { fetchNativeMenuEntries } from './nativeMenu';
import type { MenuEntry } from './types';
import { getWebMenuEntries } from './utils/menuEntries';

export type MenuEntriesStatus = 'error' | 'loading' | 'ready';

export interface MenuEntriesState {
  entries: MenuEntry[];
  retry: () => void;
  status: MenuEntriesStatus;
}

const noop = () => {};

/** Web: the leaves of the top bar menu, rebuilt whenever the mounted menu re-renders. */
const useWebMenuEntries = (): MenuEntriesState => {
  const lang = useI18n();
  const nodes = useFindMenuSnapshotStore((state) => state.nodes);
  const entries = useMemo(() => (nodes ? getWebMenuEntries(nodes, lang) : []), [nodes, lang]);

  return { entries, retry: noop, status: 'ready' };
};

/**
 * Desktop: the native menu snapshot, asked for when the palette opens and again when the menu is
 * rebuilt or the tab gets the focus back. Settings and articles stay searchable while it loads.
 * Once a command is chosen (`frozenRef`) no new snapshot is asked for: each one replaces the main
 * process's tokens, which would turn the chosen command away as unavailable while the palette closes.
 */
const useNativeMenuEntries = (enabled: boolean, frozenRef?: RefObject<boolean>): MenuEntriesState => {
  const [state, setState] = useState<Omit<MenuEntriesState, 'retry'>>({
    entries: [],
    status: enabled ? 'loading' : 'ready',
  });
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    requestRef.current += 1;

    const request = requestRef.current;

    setState((previous) => (previous.status === 'error' ? { entries: [], status: 'loading' } : previous));

    try {
      const entries = await fetchNativeMenuEntries();

      // an older answer never replaces a newer one
      if (request === requestRef.current) setState({ entries, status: 'ready' });
    } catch {
      if (request === requestRef.current) setState({ entries: [], status: 'error' });
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    const reload = () => {
      if (!frozenRef?.current) void load();
    };

    reload();
    communicator.on(MenuEvents.UpdateMenu, reload);
    communicator.on(TabEvents.TabFocused, reload);

    return () => {
      // answers that arrive after the palette closed are dropped
      requestRef.current += 1;
      communicator.off(MenuEvents.UpdateMenu, reload);
      communicator.off(TabEvents.TabFocused, reload);
    };
  }, [enabled, frozenRef, load]);

  return { ...state, retry: () => void load() };
};

export const useMenuEntries = (frozenRef?: RefObject<boolean>): MenuEntriesState => {
  const web = isWeb();
  const webState = useWebMenuEntries();
  const nativeState = useNativeMenuEntries(!web, frozenRef);

  return web ? webState : nativeState;
};
