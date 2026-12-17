const mockRender = jest.fn();

jest.mock('./renderCanvasThumbnail', () => ({
  renderCanvasThumbnail: (...args: any[]) => mockRender(...args),
}));

const mockDocumentLayers: any[] = [];

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getDocumentLayers: () => mockDocumentLayers,
  getLayerCanvasId: (group: Element) => group.getAttribute('data-canvas-id') || 'c0',
}));

import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';

import {
  invalidateCanvasThumbnails,
  setCanvasRowVisible,
  startCanvasThumbnails,
  THUMBNAIL_DEBOUNCE_MS,
  useCanvasThumbnailStore,
} from './thumbnailService';

const canvases = [
  { id: 'c0', name: 'Front' },
  { id: 'c-back', name: 'Back' },
  { id: 'c-side', name: 'Side' },
];

describe('canvas thumbnail service', () => {
  beforeAll(() => {
    URL.revokeObjectURL = jest.fn();
  });

  beforeEach(() => {
    jest.useFakeTimers();
    mockRender.mockReset();
    mockRender.mockImplementation(async (id: string) => (id === 'c-side' ? null : `blob:${id}`));
    useCanvasesStore.setState({ activeCanvasId: 'c-back', canvases });
  });

  afterEach(() => {
    mockDocumentLayers.length = 0;
    ['c0', 'c-back', 'c-side'].forEach((id) => setCanvasRowVisible(id, false));
    jest.useRealTimers();
  });

  test('renders visible rows one at a time after the debounce, the active canvas first', async () => {
    setCanvasRowVisible('c0', true);
    setCanvasRowVisible('c-back', true);
    setCanvasRowVisible('c-side', true);

    await jest.advanceTimersByTimeAsync(THUMBNAIL_DEBOUNCE_MS - 10);
    expect(mockRender).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(100);
    expect(mockRender.mock.calls.map(([id]) => id)).toEqual(['c-back', 'c0', 'c-side']);
    expect(useCanvasThumbnailStore.getState().thumbnails).toMatchObject({
      c0: { status: 'ready', url: 'blob:c0' },
      'c-back': { status: 'ready', url: 'blob:c-back' },
      'c-side': { status: 'empty', url: null },
    });
  });

  test('an edit refreshes the active canvas only, and rows off screen render nothing', async () => {
    setCanvasRowVisible('c0', true);
    setCanvasRowVisible('c-back', true);
    await jest.advanceTimersByTimeAsync(1000);
    mockRender.mockClear();

    startCanvasThumbnails();
    useHistoryStore.setState({ version: useHistoryStore.getState().version + 1 });
    await jest.advanceTimersByTimeAsync(1000);
    expect(mockRender.mock.calls.map(([id]) => id)).toEqual(['c-back']);

    mockRender.mockClear();
    invalidateCanvasThumbnails(['c-side']);
    await jest.advanceTimersByTimeAsync(1000);
    expect(mockRender).not.toHaveBeenCalled();
  });

  test('a layer moved to another canvas refreshes both canvases, and undoing the move does too', async () => {
    const groups = ['c-back', 'c-back'].map((canvasId) => {
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      group.setAttribute('data-canvas-id', canvasId);

      return group;
    });

    mockDocumentLayers.push(
      ...groups.map((group, i) => ({ getGroup: () => group, getName: () => `Layer ${i + 1}`, isVisible: () => true })),
    );
    startCanvasThumbnails();
    ['c0', 'c-back', 'c-side'].forEach((id) => setCanvasRowVisible(id, true));
    useHistoryStore.setState({ version: useHistoryStore.getState().version + 1 });
    await jest.advanceTimersByTimeAsync(1000);
    mockRender.mockClear();

    // as moveLayersToCanvas and undo do: the history changes, then the resync shows the other canvas
    const move = (targetCanvasId: string) => {
      groups[1].setAttribute('data-canvas-id', targetCanvasId);
      useHistoryStore.setState({ version: useHistoryStore.getState().version + 1 });
      useCanvasesStore.setState({
        activeCanvasId: targetCanvasId,
        canvases: canvases.map((canvas) => ({ ...canvas })),
      });
    };

    move('c-side');
    await jest.advanceTimersByTimeAsync(1000);
    expect(mockRender.mock.calls.map(([id]) => id)).toEqual(['c-side', 'c-back']);

    mockRender.mockClear();
    move('c-back');
    await jest.advanceTimersByTimeAsync(1000);
    expect(mockRender.mock.calls.map(([id]) => id)).toEqual(['c-back', 'c-side']);
  });

  test('a failed picture is reported as failed, never blocking the others', async () => {
    mockRender.mockImplementation(async (id: string) => {
      if (id === 'c0') throw new Error('broken');

      return `blob:${id}`;
    });
    setCanvasRowVisible('c0', true);
    setCanvasRowVisible('c-back', true);
    await jest.advanceTimersByTimeAsync(1000);

    expect(useCanvasThumbnailStore.getState().thumbnails.c0).toEqual({ status: 'failed', url: null });
    expect(useCanvasThumbnailStore.getState().thumbnails['c-back']?.status).toBe('ready');
  });

  const requestPicture = async (id: string) => {
    startCanvasThumbnails();
    invalidateCanvasThumbnails([id]);
    setCanvasRowVisible(id, true);
    await jest.advanceTimersByTimeAsync(1000);
  };

  test('retries a transient failure when a canvas row is reopened', async () => {
    mockRender.mockRejectedValueOnce(new Error('Decode interrupted'));
    await requestPicture('c0');
    expect(useCanvasThumbnailStore.getState().thumbnails.c0.status).toBe('failed');
    setCanvasRowVisible('c0', false);
    setCanvasRowVisible('c0', true);
    await jest.advanceTimersByTimeAsync(1000);
    expect(useCanvasThumbnailStore.getState().thumbnails.c0.status).toBe('ready');
  });

  test('drops the late result for a canvas removed during rendering', async () => {
    let finish!: (url: string) => void;

    mockRender.mockReturnValueOnce(
      new Promise<string>((resolve) => {
        finish = resolve;
      }),
    );
    await requestPicture('c0');
    useCanvasesStore.setState({ canvases: canvases.slice(1) });
    finish('blob:deleted');
    await jest.advanceTimersByTimeAsync(1000);
    expect(useCanvasThumbnailStore.getState().thumbnails.c0).toBeUndefined();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:deleted');
  });

  test('a document replacing the same root and canvas ids never shows the previous design', async () => {
    await requestPicture('c0');
    mockRender.mockResolvedValueOnce('blob:new-file');
    notifyDocumentReplaced();
    expect(useCanvasThumbnailStore.getState().thumbnails.c0).toBeUndefined();
    await jest.advanceTimersByTimeAsync(1000);
    expect(useCanvasThumbnailStore.getState().thumbnails.c0.url).toBe('blob:new-file');
  });

  test('resizes the picture of an inactive canvas after changing the shared work area', async () => {
    await requestPicture('c0');
    mockRender.mockClear();
    eventEmitterFactory.createEventEmitter('canvas').emit('canvas-change');
    await jest.advanceTimersByTimeAsync(1000);
    expect(mockRender).toHaveBeenCalledWith('c0');
  });
});
