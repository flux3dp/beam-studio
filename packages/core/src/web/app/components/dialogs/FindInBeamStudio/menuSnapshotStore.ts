import { useEffect } from 'react';

import { create } from 'zustand';

import type { MenuNode } from '@core/app/components/beambox/TopBar/useMenuData';

interface FindMenuSnapshotState {
  /** the tree the mounted web menu renders, null while no web menu is mounted */
  nodes: MenuNode[] | null;
}

export const useFindMenuSnapshotStore = create<FindMenuSnapshotState>(() => ({ nodes: null }));

/**
 * Called by the web menu's data hook with the tree it returns, so the palette reads the very nodes
 * the menu shows (labels, disabled and hidden state, machines) instead of building a second tree with
 * a second discovery listener.
 */
export const usePublishFindMenuSnapshot = (nodes: MenuNode[]): void => {
  useEffect(() => {
    useFindMenuSnapshotStore.setState({ nodes });
  });

  useEffect(() => () => useFindMenuSnapshotStore.setState({ nodes: null }), []);
};
