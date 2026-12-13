jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  setHasUnsavedChange: jest.fn(),
  updateTitle: jest.fn(),
}));
// the web dispatch of the dirty flag, as auto-save-helper does it
jest.mock('@core/helpers/auto-save-helper', () => ({
  toggleAutoSave: (start: boolean) => jest.requireActual('./signals').notifyDirtyChange(start),
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: unknown[]) => mockOpenNonstopProgress(...args),
  popById: (...args: unknown[]) => mockPopById(...args),
}));

const mockReadBeam = jest.fn();

jest.mock('@core/helpers/beam-file-helper', () => ({ readBeam: (...args: unknown[]) => mockReadBeam(...args) }));

const mockToggleUnsavedChangedDialog = jest.fn();

jest.mock('@core/helpers/file/export/utils/common', () => ({
  toggleUnsavedChangedDialog: () => mockToggleUnsavedChangedDialog(),
}));
jest.mock('@core/helpers/file/export/utils/beam', () => ({ generateBeamBuffer: jest.fn() }));

import currentFileManager from '@core/app/svgedit/currentFileManager';
import { isFreshDocument, markFreshDocument } from '@core/app/svgedit/freshDocumentStore';

import { computeDigest, readBlobBytes } from './bytes';
import { getWriterSnapshot, initDraftWriter, resetDraftWriterForTesting } from './draftWriter';
import { recordLocalSave } from './localFiles';
import { createMemoryBackend } from './memoryBackend';
import type { MemoryBackend } from './memoryBackend';
import { openBrowserCopy } from './openCopy';
import { createRepository } from './repository';
import { chooseRetention, getRepository, loadBrowserCopies, setBackendForTesting } from './service';
import { markDiscardIntent, subscribeDocumentSignals } from './signals';
import { useBrowserCopiesStore } from './store';

const bytes = new Uint8Array([66, 101, 97, 109, 2, 7, 7]);

describe('openBrowserCopy', () => {
  let backend: MemoryBackend;
  let repo: ReturnType<typeof createRepository>;
  let generation: number;

  const putDraft = async (overrides = {}) =>
    repo.putDraft({
      blob: new Blob([bytes]),
      generation,
      meta: {
        byteCount: bytes.length,
        digest: await computeDigest(bytes),
        id: 'draft-1',
        name: 'Tags',
        parentRecentId: null,
        revision: 3,
        updatedAt: 1,
        workarea: 'fbm1',
        ...overrides,
      },
    });

  beforeEach(async () => {
    jest.clearAllMocks();
    mockReadBeam.mockResolvedValue(true);
    mockToggleUnsavedChangedDialog.mockResolvedValue(true);
    backend = createMemoryBackend();
    repo = createRepository(backend, { newId: () => 'recent-1', now: () => 5000 });
    setBackendForTesting(backend, () => 'recent-1');
    resetDraftWriterForTesting();
    initDraftWriter();
    await chooseRetention('keep');
    ({ clearGeneration: generation } = useBrowserCopiesStore.getState());
    currentFileManager.clear();
    currentFileManager.setFileName('previous');
    currentFileManager.setHasUnsavedChanges(true);
    markFreshDocument();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    resetDraftWriterForTesting();
  });

  it('restores a draft as a local, dirty document named after it, and keeps the source until it is replaced', async () => {
    await putDraft();
    await loadBrowserCopies();

    await expect(openBrowserCopy({ id: 'draft-1', kind: 'draft', revision: 3 })).resolves.toBe(true);

    expect(mockToggleUnsavedChangedDialog).toHaveBeenCalledTimes(1);
    expect(await readBlobBytes(mockReadBeam.mock.calls[0][0])).toEqual(bytes);
    expect(mockOpenNonstopProgress).toHaveBeenCalledWith(expect.objectContaining({ id: 'loading_image' }));
    expect(mockPopById).toHaveBeenCalledWith('loading_image');
    expect(currentFileManager.getName()).toBe('Tags');
    expect(currentFileManager.getPath()).toBeNull();
    expect(currentFileManager.isCloudFile).toBe(false);
    expect(currentFileManager.hasConfirmedLocalName).toBe(false);
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    expect(isFreshDocument()).toBe(false);
    expect(getWriterSnapshot()).toMatchObject({ draftId: null, transfer: { id: 'draft-1', revision: 3 } });
    expect(useBrowserCopiesStore.getState().drafts.map(({ id }) => id)).toEqual(['draft-1']);
  });

  it.each([1, undefined])('forks a restored draft based on revision %s after another tab saved v2', async (base) => {
    setBackendForTesting(backend, () => 'forked');

    const recent = {
      blob: new Blob([bytes]),
      byteCount: bytes.length,
      digest: await computeDigest(bytes),
      name: 'Tags',
      thumbnail: null,
      workarea: 'fbm1',
    };
    const { id } = await repo.saveRecent({ generation, recent });

    await putDraft({ parentRecentId: id, parentRecentRevision: base });
    await repo.saveRecent({ generation, recent: { ...recent, baseRevision: 1, id } });
    await loadBrowserCopies();
    await openBrowserCopy({ id: 'draft-1', kind: 'draft' });
    await recordLocalSave({ blob: new Blob([bytes, bytes]), isRenamed: false, name: 'Tags', revision: 1 });

    expect((await repo.loadSnapshot()).recents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ byteCount: bytes.length, id, revision: 2 }),
        expect.objectContaining({ byteCount: bytes.length * 2, id: 'forked', revision: 1 }),
      ]),
    );
  });

  it('runs once when Restore is activated again while it is opening', async () => {
    await putDraft();
    await loadBrowserCopies();

    const first = openBrowserCopy({ id: 'draft-1', kind: 'draft', revision: 3 });
    const second = openBrowserCopy({ id: 'draft-1', kind: 'draft', revision: 3 });

    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
    expect(mockToggleUnsavedChangedDialog).toHaveBeenCalledTimes(1);
    expect(mockReadBeam).toHaveBeenCalledTimes(1);

    // once it has finished, a later Restore opens again
    await openBrowserCopy({ id: 'draft-1', kind: 'draft', revision: 3 });
    expect(mockReadBeam).toHaveBeenCalledTimes(2);
  });

  it('restores an untitled draft as Untitled', async () => {
    await putDraft({ name: null });
    await openBrowserCopy({ id: 'draft-1', kind: 'draft' });

    expect(currentFileManager.getName()).toBeNull();
  });

  it('opens a recent copy clean, as its own identity, and marks it used', async () => {
    const { id } = await repo.saveRecent({
      generation,
      recent: {
        blob: new Blob([bytes]),
        byteCount: bytes.length,
        digest: await computeDigest(bytes),
        name: 'Coaster',
        thumbnail: null,
        workarea: 'ado1',
      },
    });

    await loadBrowserCopies();
    await expect(openBrowserCopy({ id, kind: 'recent' }, { askUnsaved: false })).resolves.toBe(true);

    expect(mockToggleUnsavedChangedDialog).not.toHaveBeenCalled();
    expect(currentFileManager.getName()).toBe('Coaster');
    expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
    expect(getWriterSnapshot()).toMatchObject({ recentBaseRevision: 1, recentId: id });
    expect(useBrowserCopiesStore.getState().recents[0].lastUsedAt).toBe(5000);
  });

  it('changes nothing when the unsaved changes question is cancelled', async () => {
    await putDraft();
    mockToggleUnsavedChangedDialog.mockResolvedValue(false);

    await expect(openBrowserCopy({ id: 'draft-1', kind: 'draft' })).resolves.toBe(false);

    expect(mockReadBeam).not.toHaveBeenCalled();
    expect(currentFileManager.getName()).toBe('previous');
  });

  it.each([true, false])('keeps edits made during the copy read (askUnsaved: %s)', async (askUnsaved) => {
    await putDraft();

    const repository = await getRepository();

    jest.spyOn(repository!, 'readCopy').mockImplementationOnce(async (kind, id) => {
      currentFileManager.setHasUnsavedChanges(true);

      return repo.readCopy(kind, id);
    });

    await expect(openBrowserCopy({ id: 'draft-1', kind: 'draft' }, { askUnsaved })).resolves.toBe(false);
    expect(mockReadBeam).not.toHaveBeenCalled();
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(currentFileManager.getName()).toBe('previous');
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    expect(getWriterSnapshot().revision).toBe(2);
    expect(backend.tables().drafts.has('draft-1')).toBe(true);
    await expect(openBrowserCopy({ id: 'draft-1', kind: 'draft' })).resolves.toBe(true);
  });

  it('cancels a stale discard decision if a rename happens while progress opens', async () => {
    await putDraft();
    markDiscardIntent();
    mockOpenNonstopProgress.mockImplementationOnce(async () => {
      currentFileManager.setFileName('renamed');
    });

    await expect(openBrowserCopy({ id: 'draft-1', kind: 'draft' })).resolves.toBe(false);
    expect(mockPopById).toHaveBeenCalledWith('loading_image');
    expect(mockReadBeam).not.toHaveBeenCalled();
    expect(currentFileManager.getName()).toBe('renamed');

    const listener = jest.fn();
    const unsubscribe = subscribeDocumentSignals(listener);

    currentFileManager.clear();
    unsubscribe();
    expect(listener).toHaveBeenCalledWith({ discarded: false, type: 'replaced' });
  });

  it('reports a copy removed meanwhile without touching the canvas', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(openBrowserCopy({ id: 'gone', kind: 'draft' }, { askUnsaved: false })).resolves.toBe(false);

    expect(mockReadBeam).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledWith(
      expect.objectContaining({ caption: "Couldn't open this copy.", id: 'browser-copy-open-failed' }),
    );
    // nothing left to remove
    expect(mockPopUp.mock.calls[0][0].buttons).toHaveLength(1);
  });

  it('offers to remove an unreadable copy, and leaves it otherwise', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await putDraft({ digest: 'fnv1a:00000000' });

    await expect(openBrowserCopy({ id: 'draft-1', kind: 'draft' }, { askUnsaved: false })).resolves.toBe(false);

    expect(mockReadBeam).not.toHaveBeenCalled();
    expect(currentFileManager.getName()).toBe('previous');

    const { buttons } = mockPopUp.mock.calls[0][0];

    expect(buttons.map(({ label }: { label: string }) => label)).toEqual(['Discard', 'Close']);
    expect(backend.tables().drafts.has('draft-1')).toBe(true);

    buttons[0].onClick();
    await new Promise((resolve) => setTimeout(resolve));
    expect(backend.tables().drafts.has('draft-1')).toBe(false);
  });

  it('keeps the prior drawing, the stored bytes and an earlier Don’t Save’s draft when the load fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await putDraft();
    mockReadBeam.mockRejectedValueOnce(new Error('bad block'));

    const replaced = jest.fn();
    const off = subscribeDocumentSignals((signal) => signal.type === 'replaced' && replaced(signal));

    markDiscardIntent();
    await expect(openBrowserCopy({ id: 'draft-1', kind: 'draft' }, { askUnsaved: false })).resolves.toBe(false);
    off();

    expect(mockPopById).toHaveBeenCalledWith('loading_image');
    expect(currentFileManager.getName()).toBe('previous');
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    expect(replaced).not.toHaveBeenCalled();
    expect(backend.tables().drafts.has('draft-1')).toBe(true);

    // the next completed replacement is not a discard any more
    currentFileManager.clear();
    expect(backend.tables().drafts.has('draft-1')).toBe(true);
  });
});
