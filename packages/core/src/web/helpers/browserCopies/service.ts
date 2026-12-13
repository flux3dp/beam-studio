import { v4 } from 'uuid';

import isWeb from '@core/helpers/is-web';

import type { Backend } from './backend';
import { openIdbBackend, probeBackend } from './backend';
import { CHANNEL_NAME } from './constants';
import { getLiveDraftIds } from './liveDrafts';
import type { Repository } from './repository';
import { createRepository } from './repository';
import { useBrowserCopiesStore } from './store';
import type { Retention } from './types';

let repositoryPromise: null | Promise<null | Repository> = null;
let channel: BroadcastChannel | null = null;
let loadTicket = 0;
let currentLoad: null | Promise<void> = null;

const openDefaultRepository = async (): Promise<null | Repository> => {
  if (!isWeb()) return null;

  const factory = globalThis.indexedDB;

  if (!factory) return null;

  try {
    const backend = await openIdbBackend(factory);

    await probeBackend(backend);

    return createRepository(backend, { newId: v4 });
  } catch (error) {
    console.warn('Browser copies: IndexedDB is not usable', error);

    return null;
  }
};

/** Null when this browser has no usable IndexedDB (or this is the desktop app) */
export const getRepository = (): Promise<null | Repository> => {
  repositoryPromise ??= openDefaultRepository();

  return repositoryPromise;
};

/** Specs: run against `backend` (null: storage unavailable); undefined opens IndexedDB again */
export const setBackendForTesting = (backend: Backend | null | undefined, newId: () => string = v4): void => {
  loadTicket += 1;
  repositoryPromise =
    backend === undefined ? null : Promise.resolve(backend ? createRepository(backend, { newId }) : null);
};

const getChannel = (): BroadcastChannel | null => {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;

  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
    // another tab wrote, removed or cleared something: read the lists (and the clear generation) again
    channel.onmessage = () => {
      void loadBrowserCopies();
    };
  } catch {
    channel = null;
  }

  return channel;
};

/** Tell the other tabs of this browser profile that the copies changed */
export const announceChange = (): void => {
  try {
    getChannel()?.postMessage({ type: 'changed' });
  } catch (error) {
    console.warn('Browser copies: could not notify other tabs', error);
  }
};

/** Read the settings and the metadata lists (never the project bytes) into the store */
export const loadBrowserCopies = (): Promise<void> => {
  currentLoad = readIntoStore();

  return currentLoad;
};

const readIntoStore = async (): Promise<void> => {
  const ticket = ++loadTicket;
  const { setState } = useBrowserCopiesStore;

  getChannel();

  if (useBrowserCopiesStore.getState().status === 'idle') setState({ status: 'loading' });

  const repository = await getRepository();

  if (ticket !== loadTicket) return;

  if (!repository) {
    setState({ status: 'unavailable' });

    return;
  }

  try {
    const [{ drafts, recents, settings }, liveDraftIds] = await Promise.all([
      repository.loadSnapshot(),
      getLiveDraftIds(),
    ]);

    if (ticket !== loadTicket) return;

    setState({
      clearGeneration: settings.clearGeneration,
      drafts,
      liveDraftIds,
      recents,
      retention: settings.retention,
      status: 'ready',
    });
  } catch (error) {
    console.error('Browser copies: could not read the copies', error);

    if (ticket === loadTicket) setState({ status: 'error' });
  }
};

/** Loads once per page; a call during the first read waits for it, later calls return at once */
export const ensureBrowserCopiesLoaded = async (): Promise<void> => {
  const { status } = useBrowserCopiesStore.getState();

  if (status === 'idle') await loadBrowserCopies();
  else if (status === 'loading' && currentLoad) await currentLoad;
};

/** Pin startup work to the first read. A later refresh (including a clear in another tab)
 * must not lend its generation to a file already being serialized. */
export const captureClearGeneration = async (): Promise<null | number> => {
  const initial = useBrowserCopiesStore.getState();

  if (initial.status === 'ready') return initial.retention === 'skip' ? null : initial.clearGeneration;

  const loading = ensureBrowserCopiesLoaded();
  const ticket = loadTicket;

  await loading;

  const { clearGeneration, retention, status } = useBrowserCopiesStore.getState();

  return ticket === loadTicket && status === 'ready' && retention !== 'skip' ? clearGeneration : null;
};

const afterChange = async (): Promise<void> => {
  announceChange();
  await loadBrowserCopies();
};

export const chooseRetention = async (retention: Retention): Promise<boolean> => {
  const repository = await getRepository();

  if (!repository) return false;

  try {
    const settings = await repository.chooseRetention(retention);

    useBrowserCopiesStore.setState({
      askRetention: false,
      clearGeneration: settings.clearGeneration,
      retention: settings.retention,
      ...(retention === 'skip' ? { drafts: [], recents: [] } : {}),
    });
    await afterChange();

    return true;
  } catch (error) {
    console.error('Browser copies: could not store the choice', error);

    return false;
  }
};

/** Retention off, every draft and recent copy of this browser profile erased */
export const turnOffAndClear = async (): Promise<boolean> => chooseRetention('skip');

/** App reset: the copies and the choice go. False when the erasure failed (offer Retry). */
export const eraseForReset = async (): Promise<boolean> => {
  const repository = await getRepository();

  // nothing to erase where nothing can be kept
  if (!repository) return true;

  try {
    await repository.resetAll();
    announceChange();

    return true;
  } catch (error) {
    console.error('Browser copies: could not erase the copies', error);

    return false;
  }
};

export const discardDraft = async (id: string): Promise<boolean> => {
  const repository = await getRepository();

  if (!repository) return false;

  try {
    await repository.discardDraft(id);
    await afterChange();

    return true;
  } catch (error) {
    console.error('Browser copies: could not discard the draft', error);

    return false;
  }
};

export const removeRecent = async (id: string): Promise<boolean> => {
  const repository = await getRepository();

  if (!repository) return false;

  try {
    await repository.removeRecent(id);
    await afterChange();

    return true;
  } catch (error) {
    console.error('Browser copies: could not remove the copy', error);

    return false;
  }
};

export const readThumbnail = async (id: string): Promise<null | string> => {
  const repository = await getRepository();

  if (!repository) return null;

  try {
    return await repository.readThumbnail(id);
  } catch {
    return null;
  }
};

/** Later: no unsolicited recovery offer for the rest of this visit */
export const dismissSuggestion = (): void => useBrowserCopiesStore.setState({ suggestionDismissed: true });
