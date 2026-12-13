let mockUuid = 0;

jest.mock('uuid', () => ({ v4: () => `uuid-${(mockUuid += 1)}` }));
jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('./constants', () => ({ ...jest.requireActual('./constants'), MAX_PAYLOAD_BYTES: 64 }));

const mockFile = { isCloudFile: false, name: null as null | string };

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getName: () => mockFile.name,
  get isCloudFile() {
    return mockFile.isCloudFile;
  },
}));

const mockGenerateBeamBuffer = jest.fn();

jest.mock('@core/helpers/file/export/utils/beam', () => ({
  generateBeamBuffer: (...args: unknown[]) => mockGenerateBeamBuffer(...args),
}));

const mockEditor = { isDrawingPath: false, isPressed: false };

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (globalSVG: unknown) => void) =>
    callback({
      Canvas: {
        getStarted: () => mockEditor.isPressed,
        pathActions: { hasDrawingPath: () => mockEditor.isDrawingPath },
      },
    }),
}));

import {
  adoptRecent,
  adoptRestoredDraft,
  flushDraft,
  getWriterRevision,
  initDraftWriter,
  resetDraftWriterForTesting,
} from './draftWriter';
import { createMemoryBackend } from './memoryBackend';
import type { MemoryBackend } from './memoryBackend';
import { createRepository } from './repository';
import { chooseRetention, loadBrowserCopies, setBackendForTesting } from './service';
import { markDiscardIntent, notifyDirtyChange, notifyDocumentReplaced, pauseCapture } from './signals';
import { useBrowserCopiesStore } from './store';

const beamBytes = (length = 8) => {
  const bytes = Buffer.alloc(length);

  bytes.set([66, 101, 97, 109, 2]);

  return bytes;
};

const drafts = () => useBrowserCopiesStore.getState().drafts;

describe('draft writer', () => {
  let backend: MemoryBackend;
  let otherTab: ReturnType<typeof createRepository>;

  const settle = async (ms = 0) => {
    await jest.advanceTimersByTimeAsync(ms);
    // the store refresh after a commit
    await loadBrowserCopies();
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockFile.isCloudFile = false;
    mockFile.name = null;
    mockEditor.isDrawingPath = false;
    mockEditor.isPressed = false;
    window.sessionStorage.clear();
    mockGenerateBeamBuffer.mockImplementation(async () => beamBytes());
    mockUuid = 0;
    backend = createMemoryBackend();
    otherTab = createRepository(backend, { newId: () => 'other' });
    setBackendForTesting(backend, () => 'recent');
    resetDraftWriterForTesting();
    initDraftWriter();
  });

  afterEach(() => {
    resetDraftWriterForTesting();
    jest.useRealTimers();
  });

  const optIn = async () => {
    await chooseRetention('keep');
  };

  it('keeps nothing before the user opts in, and asks at the first committed change', async () => {
    await loadBrowserCopies();
    notifyDirtyChange(true);
    await settle(60000);

    expect(mockGenerateBeamBuffer).not.toHaveBeenCalled();
    expect(useBrowserCopiesStore.getState().askRetention).toBe(true);
  });

  it('opting in keeps the work already on the canvas', async () => {
    await loadBrowserCopies();
    notifyDirtyChange(true);
    await optIn();
    await settle(2000);

    expect(drafts()).toHaveLength(1);
  });

  it('checkpoints 2 s after the last committed change, without the preview block', async () => {
    await optIn();
    mockFile.name = 'Coaster';
    notifyDirtyChange(true);
    await settle(1999);
    expect(drafts()).toHaveLength(0);
    expect(useBrowserCopiesStore.getState().writeState).toBe('idle');

    await settle(1);

    // a background capture: the pen and node editing are left as they are
    expect(mockGenerateBeamBuffer).toHaveBeenCalledWith({ keepEditing: true, thumbnail: false });
    expect(drafts()).toEqual([expect.objectContaining({ byteCount: 8, id: 'uuid-1', name: 'Coaster', revision: 1 })]);
    expect(useBrowserCopiesStore.getState()).toMatchObject({ currentDraftId: 'uuid-1', writeState: 'kept' });
    expect(useBrowserCopiesStore.getState().lastKeptAt).toEqual(expect.any(Number));
    // the hint lets a reload of this tab prefer its own draft
    expect(window.sessionStorage.getItem('beam-studio-browser-copies-last-draft')).toBe('uuid-1');
  });

  it('still checkpoints every 30 s during sustained editing', async () => {
    await optIn();

    for (let second = 0; second < 30; second += 1) {
      notifyDirtyChange(true);
      await jest.advanceTimersByTimeAsync(1000);
    }

    await settle();
    expect(drafts()).toEqual([expect.objectContaining({ revision: 30 })]);
  });

  it.each([
    ['the pen is drawing a path', 'isDrawingPath'],
    ['a press is held', 'isPressed'],
  ] as const)('waits while %s, then checkpoints', async (_, state) => {
    await optIn();
    notifyDirtyChange(true);
    mockEditor[state] = true;
    await settle(30000);

    expect(mockGenerateBeamBuffer).not.toHaveBeenCalled();

    mockEditor[state] = false;
    await settle(2000);

    expect(drafts()).toEqual([expect.objectContaining({ revision: 1 })]);
  });

  it('writes nothing for a pristine document or once it is clean again', async () => {
    await optIn();
    await settle(60000);
    notifyDirtyChange(true);
    notifyDirtyChange(false);
    await settle(60000);

    expect(mockGenerateBeamBuffer).not.toHaveBeenCalled();
  });

  it('flushes early when the page is hidden', async () => {
    await optIn();
    notifyDirtyChange(true);

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await settle();

    expect(drafts()).toHaveLength(1);
  });

  it('serializes one revision at a time and then writes the latest one', async () => {
    await optIn();

    let release: () => void = () => {};

    mockGenerateBeamBuffer.mockImplementationOnce(
      () => new Promise((resolve) => (release = () => resolve(beamBytes()))),
    );
    notifyDirtyChange(true);
    await jest.advanceTimersByTimeAsync(2000);
    notifyDirtyChange(true);
    notifyDirtyChange(true);
    void flushDraft();
    expect(mockGenerateBeamBuffer).toHaveBeenCalledTimes(1);

    release();
    await settle(2000);

    expect(mockGenerateBeamBuffer).toHaveBeenCalledTimes(2);
    expect(drafts()).toEqual([expect.objectContaining({ revision: 3 })]);
  });

  it('drops a checkpoint whose document was replaced while it serialized', async () => {
    await optIn();

    let release: () => void = () => {};

    mockGenerateBeamBuffer.mockImplementationOnce(
      () => new Promise((resolve) => (release = () => resolve(beamBytes()))),
    );
    notifyDirtyChange(true);
    await jest.advanceTimersByTimeAsync(2000);
    notifyDocumentReplaced();
    release();
    await settle(5000);

    expect(drafts()).toEqual([]);
    expect(useBrowserCopiesStore.getState().writeState).toBe('idle');
  });

  it.each(['resolve', 'reject'])('retries an interrupted capture after a scene load (%s)', async (outcome) => {
    await optIn();

    let release: () => void = () => {};

    mockGenerateBeamBuffer.mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          release = () => (outcome === 'resolve' ? resolve(beamBytes()) : reject(new Error('interrupted')));
        }),
    );
    notifyDirtyChange(true);
    await jest.advanceTimersByTimeAsync(2000);

    const resume = pauseCapture();

    release();
    await settle();
    resume();

    expect(drafts()).toEqual([]);
    await settle(2000);
    expect(drafts()).toEqual([expect.objectContaining({ revision: 1 })]);
  });

  it('resumes an overdue checkpoint after the outermost load fails without requiring another edit', async () => {
    await optIn();
    notifyDirtyChange(true);
    await settle(2000);
    notifyDirtyChange(true);
    await settle(1900);

    const outer = pauseCapture();
    const inner = pauseCapture();

    await settle(200);
    inner();
    await settle(30000);
    expect(drafts()).toEqual([expect.objectContaining({ revision: 1 })]);
    outer();
    await settle(2000);
    expect(drafts()).toEqual([expect.objectContaining({ revision: 2 })]);
    expect(mockGenerateBeamBuffer).toHaveBeenCalledTimes(2);
  });

  it('does not publish the replacement under a pending checkpoint identity', async () => {
    await optIn();
    notifyDirtyChange(true);

    const resume = pauseCapture();

    await settle(2000);
    resume();
    notifyDocumentReplaced();
    await settle(30000);
    expect(mockGenerateBeamBuffer).not.toHaveBeenCalled();
    expect(drafts()).toEqual([]);
  });

  it('a failed write never advances the kept time', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await optIn();
    notifyDirtyChange(true);
    await settle(2000);

    const { lastKeptAt } = useBrowserCopiesStore.getState();

    jest.setSystemTime(Date.now() + 60000);
    backend.failNextWrite(new Error('aborted'));
    notifyDirtyChange(true);
    await settle(2000);

    expect(useBrowserCopiesStore.getState()).toMatchObject({ lastKeptAt, writeState: 'failed' });
    expect(drafts()).toEqual([expect.objectContaining({ revision: 1 })]);
  });

  it('reports a project over the per-file limit and a full store', async () => {
    await optIn();
    mockGenerateBeamBuffer.mockImplementation(async () => beamBytes(65));
    notifyDirtyChange(true);
    await settle(2000);
    expect(useBrowserCopiesStore.getState().writeState).toBe('oversize');

    mockGenerateBeamBuffer.mockImplementation(async () => beamBytes());
    backend.failNextWrite(new DOMException('full', 'QuotaExceededError'));
    notifyDirtyChange(true);
    await settle(2000);
    expect(useBrowserCopiesStore.getState().writeState).toBe('quota');
  });

  it('does not retry a revision that could not be kept until a newer one comes', async () => {
    await optIn();
    mockGenerateBeamBuffer.mockImplementation(async () => beamBytes(65));
    notifyDirtyChange(true);
    await settle(2000);
    expect(useBrowserCopiesStore.getState().writeState).toBe('oversize');
    expect(mockGenerateBeamBuffer).toHaveBeenCalledTimes(1);

    // no edit: the same oversize scene is not serialized again every 2 s
    const resume = pauseCapture();

    resume();
    await settle(10000);
    expect(mockGenerateBeamBuffer).toHaveBeenCalledTimes(1);

    mockGenerateBeamBuffer.mockImplementation(async () => beamBytes());
    notifyDirtyChange(true);
    await settle(2000);
    expect(mockGenerateBeamBuffer).toHaveBeenCalledTimes(2);
    expect(useBrowserCopiesStore.getState().writeState).toBe('kept');
  });

  it('stores the original recent revision with every checkpoint', async () => {
    await optIn();
    adoptRecent({ id: 'original', revision: 4 });
    notifyDirtyChange(true);
    await settle(2000);

    expect(drafts()[0]).toMatchObject({ parentRecentId: 'original', parentRecentRevision: 4 });
  });

  it.each([true, false])('drops a delayed checkpoint across clear and re-enable (missed Skip: %s)', async (missed) => {
    await optIn();

    let release!: (value: Buffer) => void;

    mockGenerateBeamBuffer.mockReturnValueOnce(new Promise<Buffer>((resolve) => (release = resolve)));
    notifyDirtyChange(true);
    await settle(2000);
    expect(mockGenerateBeamBuffer).toHaveBeenCalledTimes(1);
    notifyDirtyChange(true);
    await otherTab.turnOffAndClear();

    if (!missed) await loadBrowserCopies();

    await otherTab.chooseRetention('keep');
    await loadBrowserCopies();
    release(beamBytes());
    await settle(60000);

    expect(drafts()).toEqual([]);
    expect(mockGenerateBeamBuffer).toHaveBeenCalledTimes(1);
    notifyDirtyChange(true);
    await settle(2000);
    expect(drafts()).toEqual([expect.objectContaining({ revision: 3 })]);
  });

  it('stops writing once another tab turned the copies off and cleared them', async () => {
    await optIn();
    notifyDirtyChange(true);
    await settle(2000);

    await otherTab.turnOffAndClear();
    notifyDirtyChange(true);
    await settle(2000);

    expect(useBrowserCopiesStore.getState()).toMatchObject({ drafts: [], retention: 'skip', writeState: 'idle' });

    notifyDirtyChange(true);
    await settle(60000);
    expect(backend.tables().drafts.size).toBe(0);
  });

  it('never brings back a draft discarded in another tab; a later change starts a new one', async () => {
    await optIn();
    notifyDirtyChange(true);
    await settle(2000);
    await otherTab.discardDraft('uuid-1');

    notifyDirtyChange(true);
    await settle(2000);
    expect(drafts()).toEqual([]);

    notifyDirtyChange(true);
    await settle(2000);
    expect(drafts()).toEqual([expect.objectContaining({ id: 'uuid-2' })]);
  });

  it('Don’t Save followed by a completed replacement retires that session’s draft', async () => {
    await optIn();
    notifyDirtyChange(true);
    await settle(2000);

    markDiscardIntent();
    notifyDocumentReplaced();
    await settle();

    expect(drafts()).toEqual([]);
    expect(getWriterRevision()).toBe(0);
  });

  it('an ordinary replacement keeps the previous draft and starts a new identity', async () => {
    await optIn();
    notifyDirtyChange(true);
    await settle(2000);

    notifyDocumentReplaced();
    notifyDirtyChange(true);
    await settle(2000);

    expect(
      drafts()
        .map(({ id }) => id)
        .sort(),
    ).toEqual(['uuid-1', 'uuid-2']);
  });

  it('does not draft a cloud document', async () => {
    await optIn();
    mockFile.isCloudFile = true;
    notifyDirtyChange(true);
    await settle(60000);

    expect(mockGenerateBeamBuffer).not.toHaveBeenCalled();
  });

  it('a restored document retires its source draft when its own first checkpoint commits', async () => {
    await optIn();

    const { clearGeneration } = useBrowserCopiesStore.getState();
    const source = {
      byteCount: 8,
      digest: 'x',
      id: 'source',
      name: 'Tags',
      parentRecentId: null,
      revision: 4,
      updatedAt: 1,
      workarea: null,
    };

    await otherTab.putDraft({ blob: new Blob(['Beam']), generation: clearGeneration, meta: source });
    await loadBrowserCopies();

    adoptRestoredDraft(source);
    notifyDirtyChange(true);
    expect(drafts().map(({ id }) => id)).toEqual(['source']);

    await settle(2000);
    expect(drafts().map(({ id }) => id)).toEqual(['uuid-1']);
  });
});
