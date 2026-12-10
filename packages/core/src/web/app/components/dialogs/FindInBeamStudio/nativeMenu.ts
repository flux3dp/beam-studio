import { MenuEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';
import menu from '@core/implementations/menu';

import type { MenuEntry, NativeFindEntryData } from './types';

export const toMenuEntries = (snapshot: NativeFindEntryData[]): MenuEntry[] =>
  snapshot.map((entry, order) => ({ ...entry, order }));

/**
 * The desktop app's native menu, as the focused tab sees it, from the main process. Batched
 * enable/disable changes are applied first, so the snapshot matches what the menu shows.
 */
export const fetchNativeMenuEntries = async (): Promise<MenuEntry[]> => {
  menu.flushPendingChanges?.();

  const snapshot: unknown = await communicator.invoke(MenuEvents.FindMenuSnapshot);

  if (!Array.isArray(snapshot)) throw new Error('The native menu snapshot is not available');

  return toMenuEntries(snapshot as NativeFindEntryData[]);
};

/** Asks the main process to run one entry of the last snapshot; false when it refused. */
export const activateNativeMenuEntry = async (token: string): Promise<boolean> => {
  menu.flushPendingChanges?.();

  return Boolean(await communicator.invoke(MenuEvents.FindMenuActivate, token));
};
