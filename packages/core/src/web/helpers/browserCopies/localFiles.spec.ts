let mockUuid = 0;

jest.mock('uuid', () => ({ v4: () => `uuid-${(mockUuid += 1)}` }));
jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  setHasUnsavedChange: jest.fn(),
  updateTitle: jest.fn(),
}));
jest.mock('@core/helpers/auto-save-helper', () => ({
  toggleAutoSave: (dirty: boolean) => jest.requireActual('./signals').notifyDirtyChange(dirty),
}));
jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: jest.fn() }));
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/actions/dialog-caller', () => ({ saveToCloud: async () => ({ fileName: 'Uploaded' }) }));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (globalSVG: unknown) => void) =>
    callback({
      Canvas: { getStarted: () => false, pathActions: { hasDrawingPath: () => false }, removeUnusedDefs: jest.fn() },
    }),
}));

const mockGenerateBeamBuffer = jest.fn();

jest.mock('@core/helpers/file/export/utils/beam', () => ({
  generateBeamBuffer: (...args: unknown[]) => mockGenerateBeamBuffer(...args),
}));

const mockReadBeamFileInfo = jest.fn();

jest.mock('@core/helpers/beam-file-helper', () => ({
  readBeamFileInfo: (...args: unknown[]) => mockReadBeamFileInfo(...args),
}));

import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { axiosFluxId, getCurrentUser } from '@core/helpers/api/flux-id';
import { saveToCloud } from '@core/helpers/file/export/handlers/cloud';

import { readBlobBytes } from './bytes';
import { getWriterSnapshot, initDraftWriter, resetDraftWriterForTesting } from './draftWriter';
import {
  captureCloudDraft,
  captureLocalFile,
  recordLocalOpen,
  recordLocalSave,
  retireAfterCloudSave,
} from './localFiles';
import { createMemoryBackend } from './memoryBackend';
import type { MemoryBackend } from './memoryBackend';
import { chooseRetention, loadBrowserCopies, setBackendForTesting } from './service';
import { notifyDirtyChange, notifyDocumentReplaced } from './signals';
import { getInitialBrowserCopiesState, useBrowserCopiesStore } from './store';

const beam = (...rest: number[]) => new Uint8Array([66, 101, 97, 109, 2, ...rest]);

describe('browser copies of local files', () => {
  let backend: MemoryBackend;

  const state = () => useBrowserCopiesStore.getState();

  const writeDraft = async () => {
    notifyDirtyChange(true);
    await jest.advanceTimersByTimeAsync(2000);
    await loadBrowserCopies();
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockUuid = 0;
    mockGenerateBeamBuffer.mockResolvedValue(Buffer.from(beam(9, 9)));
    mockReadBeamFileInfo.mockResolvedValue({ thumbnail: 'data:image/png;base64,AA', workarea: 'fbm1' });
    useDocumentStore.setState({ workarea: 'ado1' });
    backend = createMemoryBackend();
    setBackendForTesting(backend);
    resetDraftWriterForTesting();
    currentFileManager.clear();
    initDraftWriter();
    await loadBrowserCopies();
  });

  afterEach(() => {
    resetDraftWriterForTesting();
    jest.useRealTimers();
  });

  describe('recordLocalOpen', () => {
    it('keeps a completed .beam open as a recent copy of the file itself', async () => {
      await chooseRetention('keep');

      const file = new File([beam(1)], 'Tags.beam');

      await recordLocalOpen({ file, isBvg: false, name: 'Tags' });

      expect(state().recents).toEqual([
        expect.objectContaining({ byteCount: 6, name: 'Tags', revision: 1, workarea: 'ado1' }),
      ]);
      expect(state().recents[0].thumbnailBytes).toBeGreaterThan(0);
      expect(mockGenerateBeamBuffer).not.toHaveBeenCalled();
      // this document is now that recent: a later save updates it
      expect(getWriterSnapshot()).toMatchObject({ recentBaseRevision: 1, recentId: state().recents[0].id });
    });

    it('uses the persisted generation when an explicit open races the first read after a prior clear', async () => {
      await chooseRetention('skip');
      await chooseRetention('keep');
      useBrowserCopiesStore.setState(getInitialBrowserCopiesState());

      const loading = loadBrowserCopies();

      await recordLocalOpen({ file: new File([beam(1)], 'Early.beam'), isBvg: false, name: 'Early' });
      await loading;

      expect(state().recents).toEqual([expect.objectContaining({ name: 'Early' })]);
      expect(getWriterSnapshot().recentId).toBe(state().recents[0].id);
      await recordLocalSave({ blob: new Blob([beam(2)]), isRenamed: false, name: 'Early', revision: 0 });
      expect(state().recents).toEqual([expect.objectContaining({ name: 'Early', revision: 2 })]);
    });

    it('does not adopt a later generation when clearing during a cold BVG open', async () => {
      await chooseRetention('keep');
      useBrowserCopiesStore.setState(getInitialBrowserCopiesState());

      let release!: (value: Buffer) => void;

      mockGenerateBeamBuffer.mockReturnValueOnce(new Promise<Buffer>((resolve) => (release = resolve)));

      const opening = recordLocalOpen({ file: new File(['<svg/>'], 'Private.bvg'), isBvg: true, name: 'Private' });

      await chooseRetention('skip');
      await chooseRetention('keep');
      release(Buffer.from(beam(1)));
      await opening;
      expect(state().recents).toEqual([]);
    });

    it('normalizes a .bvg into a complete .beam after the import', async () => {
      await chooseRetention('keep');
      await recordLocalOpen({ file: new File(['<svg/>'], 'Tags.bvg'), isBvg: true, name: 'Tags' });

      expect(mockGenerateBeamBuffer).toHaveBeenCalledTimes(1);
      expect(mockGenerateBeamBuffer).toHaveBeenCalledWith({ keepEditing: true });
      expect(state().recents).toEqual([expect.objectContaining({ byteCount: 7 })]);
    });

    it('two same-named files opened one after the other are two rows', async () => {
      await chooseRetention('keep');
      await recordLocalOpen({ file: new File([beam(1)], 'Tags.beam'), isBvg: false, name: 'Tags' });
      notifyDocumentReplaced();
      await recordLocalOpen({ file: new File([beam(2, 2)], 'Tags.beam'), isBvg: false, name: 'Tags' });

      expect(
        state()
          .recents.map(({ byteCount }) => byteCount)
          .sort(),
      ).toEqual([6, 7]);
    });

    it('persists nothing before the choice, then keeps the opened file if the user opts in', async () => {
      await recordLocalOpen({ file: new File([beam(1)], 'Tags.beam'), isBvg: false, name: 'Tags' });

      expect(backend.tables().payloads.size).toBe(0);
      expect(state().askRetention).toBe(true);

      // The remembered file is kept in the background, with nothing to await, and jsdom reads a Blob on
      // real ticks that the fake timers do not cover: wait until the list shows it.
      const listed = new Promise<void>((resolve) => {
        const unsubscribe = useBrowserCopiesStore.subscribe(({ recents }) => {
          if (recents.length === 0) return;

          unsubscribe();
          resolve();
        });
      });

      await chooseRetention('keep');
      await listed;

      expect(state().recents).toEqual([expect.objectContaining({ name: 'Tags' })]);
    });

    it('forgets a candidate on Skip even if retention is enabled again in the same document', async () => {
      const file = new File([beam(1)], 'Private.beam');
      const read = jest.spyOn(FileReader.prototype, 'readAsArrayBuffer');

      try {
        await recordLocalOpen({ file, isBvg: false, name: 'Private' });
        await chooseRetention('skip');
        await chooseRetention('keep');

        expect(read).not.toHaveBeenCalled();
        expect(state().recents).toEqual([]);
      } finally {
        read.mockRestore();
      }
    });

    it('drops a BVG conversion that started before clearing and enabling again', async () => {
      await chooseRetention('keep');

      let release!: (value: Buffer) => void;

      mockGenerateBeamBuffer.mockReturnValueOnce(new Promise<Buffer>((resolve) => (release = resolve)));

      const opening = recordLocalOpen({ file: new File(['<svg/>'], 'Private.bvg'), isBvg: true, name: 'Private' });

      await chooseRetention('skip');
      await chooseRetention('keep');
      release(Buffer.from(beam(1)));
      await opening;
      expect(state().recents).toEqual([]);
    });

    it('keeps nothing when skipped, when not a native scene, or when another document took over meanwhile', async () => {
      await chooseRetention('skip');
      await recordLocalOpen({ file: new File([beam(1)], 'Tags.beam'), isBvg: false, name: 'Tags' });

      await chooseRetention('keep');
      await recordLocalOpen({ file: new File(['not a beam'], 'Broken.beam'), isBvg: false, name: 'Broken' });

      let release: (value: Buffer) => void = () => {};

      mockGenerateBeamBuffer.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));

      const opening = recordLocalOpen({ file: new File(['<svg/>'], 'Late.bvg'), isBvg: true, name: 'Late' });

      notifyDocumentReplaced();
      release(Buffer.from(beam(1)));
      await opening;

      expect(state().recents).toEqual([]);
    });
  });

  describe('recordLocalSave', () => {
    it('retains a cold save only when the initial load is still current', async () => {
      await chooseRetention('skip');
      await chooseRetention('keep');
      useBrowserCopiesStore.setState(getInitialBrowserCopiesState());

      const source = captureLocalFile();

      await loadBrowserCopies();
      await recordLocalSave({ blob: new Blob([beam(1)]), isRenamed: false, name: 'Stale', revision: 0, source });
      expect(state().recents).toEqual([]);
      useBrowserCopiesStore.setState(getInitialBrowserCopiesState());
      await recordLocalSave({ blob: new Blob([beam(2)]), isRenamed: false, name: 'Early', revision: 0 });
      expect(state().recents).toEqual([expect.objectContaining({ name: 'Early' })]);
    });

    it('never promotes a download serialized under a prior retention choice', async () => {
      await chooseRetention('keep');

      const source = captureLocalFile();

      await chooseRetention('skip');
      await chooseRetention('keep');
      await recordLocalSave({ blob: new Blob([beam(1)]), isRenamed: false, name: 'Private', revision: 1, source });
      expect(state().recents).toEqual([]);
      expect(getWriterSnapshot().recentId).toBeNull();
    });

    it('an untitled first save creates a recent and retires the draft it covers in one step', async () => {
      await chooseRetention('keep');
      await writeDraft();
      expect(state().drafts).toHaveLength(1);

      await recordLocalSave({ blob: new Blob([beam(3)]), isRenamed: false, name: 'Coaster', revision: 1 });

      expect(state().drafts).toEqual([]);
      expect(state().recents).toEqual([expect.objectContaining({ name: 'Coaster', revision: 1 })]);
      expect(state().writeState).toBe('idle');
    });

    it('the next save replaces that recent’s content; Save As under a new name forks it', async () => {
      await chooseRetention('keep');
      await recordLocalSave({ blob: new Blob([beam(1)]), isRenamed: false, name: 'Coaster', revision: 0 });

      const [first] = state().recents;

      await recordLocalSave({ blob: new Blob([beam(2, 2)]), isRenamed: false, name: 'Coaster', revision: 0 });
      expect(state().recents).toEqual([expect.objectContaining({ byteCount: 7, id: first.id, revision: 2 })]);

      await recordLocalSave({ blob: new Blob([beam(3, 3, 3)]), isRenamed: true, name: 'Coaster v2', revision: 0 });

      const old = state().recents.find(({ id }) => id === first.id)!;

      expect(state().recents).toHaveLength(2);
      expect(old).toMatchObject({ byteCount: 7, name: 'Coaster' });

      // the old row still opens its old content
      const payload = backend.tables().payloads.get(`recent:${first.id}`) as { blob: Blob };

      expect(await readBlobBytes(payload.blob)).toEqual(beam(2, 2));
    });

    it.each([false, true])(
      'keeps the latest handoff when thumbnails finish in reverse (renamed: %s)',
      async (renamed) => {
        await chooseRetention('keep');

        let release!: () => void;
        const reading = new Promise<void>((started) => {
          mockReadBeamFileInfo.mockImplementationOnce(
            () =>
              new Promise((resolve) => {
                release = () => resolve({ thumbnail: null });
                started();
              }),
          );
        });
        const older = recordLocalSave({ blob: new Blob([beam(1)]), isRenamed: false, name: 'A', revision: 1 });

        await reading;
        await recordLocalSave({
          blob: new Blob([beam(2, 2)]),
          isRenamed: renamed,
          name: renamed ? 'B' : 'A',
          revision: 2,
        });

        const latest = state().recents[0];

        release();
        await older;
        expect(
          state()
            .recents.map(({ byteCount }) => byteCount)
            .sort(),
        ).toEqual(renamed ? [6, 7] : [7]);
        expect(getWriterSnapshot().recentId).toBe(latest.id);
      },
    );

    it('promotes a completed save for the original writer and work area after Open', async () => {
      await chooseRetention('keep');
      await writeDraft();
      notifyDirtyChange(false);

      const saving = recordLocalSave({ blob: new Blob([beam(1)]), isRenamed: false, name: 'A', revision: 1 });

      notifyDocumentReplaced();
      useDocumentStore.setState({ workarea: 'fbm1' });
      await saving;
      expect(state().recents).toEqual([expect.objectContaining({ name: 'A', workarea: 'ado1' })]);
      expect(state().drafts).toEqual([]);
      expect(getWriterSnapshot().recentId).toBeNull();
    });

    it('a revision edited after the handoff keeps its draft', async () => {
      await chooseRetention('keep');
      await writeDraft();
      await writeDraft();
      expect(state().drafts[0].revision).toBe(2);

      await recordLocalSave({ blob: new Blob([beam(1)]), isRenamed: false, name: 'Coaster', revision: 1 });

      expect(state().drafts).toHaveLength(1);
      expect(state().recents).toHaveLength(1);
    });

    it('never throws: a full store leaves the draft and the Save as they were', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      await chooseRetention('keep');
      await writeDraft();
      backend.failNextWrite(new DOMException('full', 'QuotaExceededError'));

      await expect(
        recordLocalSave({ blob: new Blob([beam(1)]), isRenamed: false, name: 'Coaster', revision: 1 }),
      ).resolves.toBeUndefined();
      expect(state().drafts).toHaveLength(1);
    });

    it('waits for the first read of the copies when a save comes right after the page opened', async () => {
      await chooseRetention('keep');
      useBrowserCopiesStore.setState({ status: 'idle' });

      await recordLocalSave({ blob: new Blob([beam(1)]), isRenamed: false, name: 'Early', revision: 0 });

      expect(state()).toMatchObject({ recents: [expect.objectContaining({ name: 'Early' })], status: 'ready' });
    });

    it('keeps nothing when the copies are off', async () => {
      await chooseRetention('skip');
      await recordLocalSave({ blob: new Blob([beam(1)]), isRenamed: false, name: 'Coaster', revision: 1 });

      expect(backend.tables().payloads.size).toBe(0);
    });
  });

  it('a successful cloud upload retires the local draft and stops drafting it', async () => {
    await chooseRetention('keep');
    await recordLocalSave({ blob: new Blob([beam(1)]), isRenamed: false, name: 'Coaster', revision: 0 });
    await writeDraft();
    expect(state().drafts).toHaveLength(1);

    await retireAfterCloudSave(captureCloudDraft());

    expect(state().drafts).toEqual([]);
    // earlier local recents stay manageable
    expect(state().recents).toHaveLength(1);
    expect(getWriterSnapshot().draftId).toBeNull();
  });

  it.each(['unchanged', 'edit', 'replacement'])('delayed first cloud upload with %s', async (mode) => {
    await chooseRetention('keep');
    currentFileManager.setFileName('A');
    currentFileManager.setHasUnsavedChanges(true);
    await jest.advanceTimersByTimeAsync(2000);
    await loadBrowserCopies();

    const original = state().drafts[0];

    (getCurrentUser as jest.Mock).mockReturnValue({ email: 'test@example.invalid' });

    let respond!: () => void;
    const sent = new Promise<void>((started) => {
      (axiosFluxId.post as jest.Mock).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            respond = () => resolve({ data: { new_file: 'uuid-A', status: 'ok' }, status: 200 });
            started();
          }),
      );
    });
    const upload = saveToCloud();

    await sent;
    expect(currentFileManager.getName()).toBe('A');

    if (mode === 'replacement') {
      currentFileManager.clear();
      currentFileManager.setFileName('B');
    }

    if (mode !== 'unchanged') {
      mockGenerateBeamBuffer.mockResolvedValue(Buffer.from(beam(1, 2, 3, 4, 5, 6)));
      currentFileManager.setHasUnsavedChanges(true);
      await jest.advanceTimersByTimeAsync(2000);
      await loadBrowserCopies();
      expect(state().drafts).toContainEqual(expect.objectContaining({ byteCount: 11 }));
    }

    const pending = state().drafts;

    respond();
    await expect(upload).resolves.toBe(mode === 'unchanged');
    await jest.advanceTimersByTimeAsync(0);
    await loadBrowserCopies();

    if (mode === 'unchanged') {
      expect(currentFileManager.getName()).toBe('Uploaded');
      expect(currentFileManager.getPath()).toBe('uuid-A');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
      expect(state().drafts).toEqual([]);

      return;
    }

    expect(currentFileManager.getName()).toBe(mode === 'replacement' ? 'B' : 'A');
    expect(currentFileManager.getPath()).toBeNull();
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    expect(state().drafts).toEqual(pending);

    if (mode === 'replacement') expect(state().drafts).toContainEqual(original);

    await writeDraft();
    expect(state().drafts).toContainEqual(
      expect.objectContaining({ byteCount: 11, revision: mode === 'replacement' ? 2 : 3 }),
    );
  });

  it('keeps the active writer when an edit races cloud cleanup after server success', async () => {
    await chooseRetention('keep');
    await writeDraft();

    const cleanup = retireAfterCloudSave(captureCloudDraft());

    notifyDirtyChange(true);
    await cleanup;
    expect(getWriterSnapshot().draftId).toBe(state().drafts[0].id);
    await jest.advanceTimersByTimeAsync(2000);
    await loadBrowserCopies();
    expect(state().drafts).toEqual([expect.objectContaining({ revision: 2 })]);
  });
});
