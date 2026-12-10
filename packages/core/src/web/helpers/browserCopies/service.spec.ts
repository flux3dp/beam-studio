const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockGetLiveDraftIds = jest.fn();

jest.mock('./liveDrafts', () => ({ getLiveDraftIds: () => mockGetLiveDraftIds() }));

import { createMemoryBackend } from './memoryBackend';
import type { MemoryBackend } from './memoryBackend';
import { createRepository } from './repository';
import {
  chooseRetention,
  discardDraft,
  dismissSuggestion,
  eraseForReset,
  getRepository,
  loadBrowserCopies,
  removeRecent,
  setBackendForTesting,
  turnOffAndClear,
} from './service';
import { useBrowserCopiesStore } from './store';
import type { DraftMeta } from './types';

const draftMeta = (id: string): DraftMeta => ({
  byteCount: 4,
  digest: 'fnv1a:0',
  id,
  name: null,
  parentRecentId: null,
  revision: 1,
  updatedAt: 1,
  workarea: null,
});

describe('browser copies service', () => {
  let backend: MemoryBackend;
  let ids = 0;
  const newId = () => `id-${(ids += 1)}`;
  const postMessage = jest.spyOn(BroadcastChannel.prototype, 'postMessage');

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(true);
    mockGetLiveDraftIds.mockResolvedValue([]);
    backend = createMemoryBackend();
    setBackendForTesting(backend, newId);
  });

  it('reads the settings and metadata lists into the store', async () => {
    const repo = createRepository(backend, { newId });
    const { clearGeneration } = await repo.chooseRetention('keep');

    await repo.putDraft({ blob: new Blob(['Beam']), generation: clearGeneration, meta: draftMeta('d1') });
    mockGetLiveDraftIds.mockResolvedValue(['d1']);

    await loadBrowserCopies();

    expect(useBrowserCopiesStore.getState()).toMatchObject({
      drafts: [draftMeta('d1')],
      liveDraftIds: ['d1'],
      retention: 'keep',
      status: 'ready',
    });
  });

  it('reports unavailable storage instead of falling back to anything else', async () => {
    setBackendForTesting(null);
    await loadBrowserCopies();
    expect(useBrowserCopiesStore.getState().status).toBe('unavailable');

    // no IndexedDB in this environment: the probe never runs and nothing is kept
    setBackendForTesting(undefined);
    await expect(getRepository()).resolves.toBeNull();
  });

  it('is never available in the desktop app', async () => {
    mockIsWeb.mockReturnValue(false);
    setBackendForTesting(undefined);
    await expect(getRepository()).resolves.toBeNull();
  });

  it('reports a failed read as an error that can be retried', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(backend, 'run').mockRejectedValueOnce(new Error('read failed'));

    await loadBrowserCopies();
    expect(useBrowserCopiesStore.getState().status).toBe('error');

    await loadBrowserCopies();
    expect(useBrowserCopiesStore.getState().status).toBe('ready');
  });

  it('stores the choice and tells the other tabs', async () => {
    await expect(chooseRetention('keep')).resolves.toBe(true);

    expect(useBrowserCopiesStore.getState()).toMatchObject({ askRetention: false, retention: 'keep', status: 'ready' });
    expect(postMessage).toHaveBeenCalledWith({ type: 'changed' });
  });

  it('Turn off and clear empties the lists and moves the clear generation on', async () => {
    await chooseRetention('keep');

    const repo = createRepository(backend, { newId });

    await repo.putDraft({
      blob: new Blob(['Beam']),
      generation: useBrowserCopiesStore.getState().clearGeneration,
      meta: draftMeta('d1'),
    });
    await loadBrowserCopies();
    expect(useBrowserCopiesStore.getState().drafts).toHaveLength(1);

    await expect(turnOffAndClear()).resolves.toBe(true);

    expect(useBrowserCopiesStore.getState()).toMatchObject({ clearGeneration: 1, drafts: [], retention: 'skip' });
  });

  it('reports a failed erasure so Retry can stay visible', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    backend.failNextWrite(new Error('blocked'));

    await expect(turnOffAndClear()).resolves.toBe(false);
    backend.failNextWrite(new Error('blocked'));
    await expect(eraseForReset()).resolves.toBe(false);
    await expect(eraseForReset()).resolves.toBe(true);
  });

  it('removes one copy and refreshes the list', async () => {
    await chooseRetention('keep');

    const repo = createRepository(backend, { newId });
    const { clearGeneration } = useBrowserCopiesStore.getState();
    const { id } = await repo.saveRecent({
      generation: clearGeneration,
      recent: { blob: new Blob(['Beam']), byteCount: 4, digest: 'x', name: 'Tags', thumbnail: null, workarea: null },
    });

    await repo.putDraft({ blob: new Blob(['Beam']), generation: clearGeneration, meta: draftMeta('d1') });
    await loadBrowserCopies();

    await discardDraft('d1');
    await removeRecent(id);

    expect(useBrowserCopiesStore.getState()).toMatchObject({ drafts: [], recents: [] });
  });

  it('Later hides the recovery offer for this visit only', () => {
    dismissSuggestion();
    expect(useBrowserCopiesStore.getState().suggestionDismissed).toBe(true);
  });
});
