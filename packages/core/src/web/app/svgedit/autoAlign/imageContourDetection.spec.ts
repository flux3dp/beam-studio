import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import i18n from '@core/helpers/i18n';
import { mockSubscribe } from '@mocks/@core/app/stores/globalPreferenceStore';

const mockGetCanvasCrop = jest.fn();
const mockIsPolygonCutByPreviewEdge = jest.fn();
const mockDetectContours = jest.fn();
const mockOpenMessage = jest.fn();
const mockCloseMessage = jest.fn();
let mockIsOnnxAvailable = true;

jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({
  getCanvasCrop: (...args: unknown[]) => mockGetCanvasCrop(...args),
  isPolygonCutByPreviewEdge: (...args: unknown[]) => mockIsPolygonCutByPreviewEdge(...args),
}));
jest.mock('@core/helpers/contour/detectContours', () => ({
  detectWithOnnx: (...args: unknown[]) => mockDetectContours(...args),
  isOnnxAvailable: () => mockIsOnnxAvailable,
}));

const swiftrayListeners: Record<string, () => void> = {};

jest.mock('@core/helpers/api/swiftray-client', () => ({
  swiftrayClient: { on: (event: string, listener: () => void) => (swiftrayListeners[event] = listener) },
}));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: {
    closeMessage: (...args: unknown[]) => mockCloseMessage(...args),
    openMessage: (...args: unknown[]) => mockOpenMessage(...args),
  },
  MessageLevel: { INFO: 'info', LOADING: 'loading', SUCCESS: 'success', WARNING: 'warning' },
}));
jest.mock('@core/app/svgedit/workarea', () => ({ modelHeight: 3000, width: 4000, zoomRatio: 1 }));

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { ImageContourDetector } from './imageContourDetection';

const canvasEventEmitter = eventEmitterFactory.createEventEmitter('canvas');
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** a 100x100 part at (100, 200) in a half-scale (ratio 0.5) crop */
const part = {
  angle: 0,
  bbox: [50, 100, 50, 50],
  center: [75, 125],
  contour: [
    [50, 100],
    [100, 100],
    [100, 150],
    [50, 150],
  ],
};
/** spans 95% of the 4000 px workarea at ratio 0.5 */
const rail = {
  angle: 0,
  bbox: [0, 340, 1900, 40],
  center: [950, 360],
  contour: [
    [0, 340],
    [1900, 340],
    [1900, 380],
    [0, 380],
  ],
};

const endBatch = async () => {
  useCameraPreviewStore.setState({ isDrawing: true });
  useCameraPreviewStore.setState({ isDrawing: false });
  await flush();
  await flush();
};

describe('ImageContourDetector', () => {
  let detector: ImageContourDetector;

  beforeEach(() => {
    jest.clearAllMocks();
    canvasEventEmitter.removeAllListeners();
    useGlobalPreferenceStore.getState().set('snap_to_object_center', true);
    mockIsOnnxAvailable = true;
    useCameraPreviewStore.setState({ isClean: false, isDrawing: false, isLiveMode: false });
    mockGetCanvasCrop.mockResolvedValue({ blob: new Blob(), ratio: 0.5, x: 0, y: 0 });
    mockIsPolygonCutByPreviewEdge.mockReturnValue(false);
    mockDetectContours.mockResolvedValue([part]);
    detector = new ImageContourDetector();
    detector.init();
  });

  it('detects a draw outside a batch at once (auto full-area preview)', async () => {
    canvasEventEmitter.emit('preview-background-updated');
    await flush();
    await flush();

    expect(mockDetectContours).toHaveBeenCalledTimes(1);
    expect(detector.contours).toHaveLength(1);
  });

  it('detects the whole canvas once a batch ends and maps results by the crop ratio', async () => {
    useCameraPreviewStore.setState({ isDrawing: true });
    canvasEventEmitter.emit('preview-background-updated');
    canvasEventEmitter.emit('preview-background-updated');
    expect(mockDetectContours).not.toHaveBeenCalled();

    await endBatch();

    expect(mockGetCanvasCrop).toHaveBeenCalledWith(0, 0, 4000, 3000);
    expect(mockDetectContours).toHaveBeenCalledTimes(1);
    expect(detector.contours).toHaveLength(1);
    expect(detector.contours[0].bbox).toEqual([100, 200, 100, 100]);
    expect(detector.contours[0].center).toEqual([150, 250]);
    expect(detector.contours[0].rect.width).toBeCloseTo(100);
    expect(detector.contours[0].rect.rectangularity).toBeCloseTo(1);
    expect(mockOpenMessage.mock.calls.map(([{ level }]) => level)).toEqual(['loading', 'success']);
  });

  it('does not run while drawing or in live mode, and runs when live mode ends', async () => {
    useCameraPreviewStore.setState({ isDrawing: true });
    canvasEventEmitter.emit('preview-background-updated');
    useCameraPreviewStore.setState({ isLiveMode: true });
    useCameraPreviewStore.setState({ isDrawing: false });
    await flush();
    expect(mockDetectContours).not.toHaveBeenCalled();

    useCameraPreviewStore.setState({ isLiveMode: false });
    await flush();
    await flush();
    expect(mockDetectContours).toHaveBeenCalledTimes(1);
  });

  it('drains a batch that lands during a run without a second trigger', async () => {
    let finishFirst!: (value: unknown[]) => void;

    mockDetectContours.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)));
    canvasEventEmitter.emit('preview-background-updated');
    useCameraPreviewStore.setState({ isDrawing: true });
    useCameraPreviewStore.setState({ isDrawing: false });
    await flush();
    expect(mockDetectContours).toHaveBeenCalledTimes(1);

    canvasEventEmitter.emit('preview-background-updated'); // lands mid-run
    finishFirst([]);
    await flush();
    await flush();
    expect(mockDetectContours).toHaveBeenCalledTimes(2);
    expect(detector.contours).toHaveLength(1);
  });

  it('keeps a batch that lands during a run for the resume when paused meanwhile', async () => {
    let finishFirst!: (value: unknown[]) => void;

    mockDetectContours.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)));
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    expect(mockDetectContours).toHaveBeenCalledTimes(1);

    detector.setPaused(true);
    canvasEventEmitter.emit('preview-background-updated'); // a Print and Cut tile, mid-run
    finishFirst([]);
    await flush();
    await flush();
    expect(mockDetectContours).toHaveBeenCalledTimes(1);

    detector.setPaused(false);
    await flush();
    expect(mockDetectContours).toHaveBeenCalledTimes(2);
  });

  it('drops objects spanning 90% or more of the workarea', async () => {
    mockDetectContours.mockResolvedValue([part, rail]);
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();

    expect(detector.contours.map((c) => c.bbox[2])).toEqual([100]);
  });

  it('drops objects cut off by the edge of the previewed area, probing the mapped polygon', async () => {
    mockIsPolygonCutByPreviewEdge.mockReturnValue(true);
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();

    expect(mockIsPolygonCutByPreviewEdge).toHaveBeenCalledWith([
      [100, 200],
      [200, 200],
      [200, 300],
      [100, 300],
    ]);
    expect(detector.contours).toEqual([]);
    // zero results: silent, only the loading toast is closed
    expect(mockOpenMessage.mock.calls.at(-1)[0].level).toBe('loading');
    expect(mockCloseMessage).toHaveBeenCalledWith('snap-to-object-center');
  });

  it('is off, with no detection and no toast, while Swiftray cannot host the model', async () => {
    mockIsOnnxAvailable = false;
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    expect(detector.isEnabled()).toBe(false);
    expect(mockDetectContours).not.toHaveBeenCalled();
    expect(mockOpenMessage).not.toHaveBeenCalled();

    // the tile stays dirty: once Swiftray is back, the next batch end detects it
    mockIsOnnxAvailable = true;
    await endBatch();
    expect(mockDetectContours).toHaveBeenCalledTimes(1);
  });

  it('clears on Swiftray disconnect without a second error toast; the next batch detects again', async () => {
    let rejectInFlight: (error: Error) => void = () => {};

    // the client rejects the in-flight request when the socket closes
    mockDetectContours.mockReturnValueOnce(new Promise((_resolve, reject) => (rejectInFlight = reject)));
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    detector.contours = [{ bbox: [0, 0, 1, 1], center: [0, 0], contour: [], id: 'x', rect: {} as never }];

    mockIsOnnxAvailable = false;
    swiftrayListeners.disconnected();
    rejectInFlight(new Error('Swiftray disconnected'));
    await flush();
    expect(detector.contours).toEqual([]);
    expect(mockCloseMessage).toHaveBeenCalledWith('snap-to-object-center');
    expect(mockOpenMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ content: i18n.lang.message.object_detection_failed }),
    );

    mockIsOnnxAvailable = true;
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    expect(mockDetectContours).toHaveBeenCalledTimes(2);
    expect(detector.contours).toHaveLength(1);
  });

  it('shows decoder progress on the loading toast, but not after the preview was cleared', async () => {
    let onProgress: (done: number, total: number) => void = () => {};

    mockDetectContours.mockImplementationOnce((_blob, opts) => {
      onProgress = opts.onProgress;

      return new Promise(() => {});
    });
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();

    onProgress(30, 75);
    expect(mockOpenMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ content: `${i18n.lang.message.detecting_objects} 40%`, level: 'loading' }),
    );

    detector.clear();
    mockOpenMessage.mockClear();
    onProgress(60, 75);
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  it('ignores previews while the preference is off and clears when it turns off', async () => {
    useGlobalPreferenceStore.getState().set('snap_to_object_center', false);
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    expect(mockDetectContours).not.toHaveBeenCalled();

    useGlobalPreferenceStore.getState().set('snap_to_object_center', true);
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    expect(detector.contours).toHaveLength(1);

    const prefListener = mockSubscribe.mock.calls.find(
      ([selector]) => selector({ snap_to_object_center: 'X' }) === 'X',
    )[1];

    prefListener(false);
    expect(detector.contours).toEqual([]);
    expect(mockCloseMessage).toHaveBeenCalledWith('snap-to-object-center');
  });

  it.each([
    ['isClean', () => useCameraPreviewStore.setState({ isClean: true })],
    ['model-changed', () => canvasEventEmitter.emit('model-changed')],
  ])('clears on %s', async (_, trigger) => {
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    expect(detector.contours).toHaveLength(1);

    trigger();
    expect(detector.contours).toEqual([]);
  });

  it('discards a result that lands after the preview was cleared', async () => {
    let finish!: (value: unknown[]) => void;

    mockDetectContours.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    expect(mockDetectContours).toHaveBeenCalledTimes(1);

    useCameraPreviewStore.setState({ isClean: true }); // preview cleared mid-run
    finish([part]);
    await flush();
    await flush();
    expect(detector.contours).toEqual([]);

    useCameraPreviewStore.setState({ isClean: false });
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    expect(detector.contours).toHaveLength(1);
  });

  it('does not keep snapping to the previous photo when the new detection fails', async () => {
    canvasEventEmitter.emit('preview-background-updated');
    await flush();
    expect(detector.contours).toHaveLength(1);

    mockDetectContours.mockRejectedValueOnce(new Error('decoding failed'));
    canvasEventEmitter.emit('preview-background-updated');
    await flush();
    expect(detector.contours).toEqual([]);
  });

  it('closes the loading indicator after an unavailable crop or a second failed attempt', async () => {
    mockGetCanvasCrop.mockResolvedValueOnce(null);
    canvasEventEmitter.emit('preview-background-updated');
    await flush();
    expect(mockCloseMessage).toHaveBeenCalledWith('snap-to-object-center');

    mockDetectContours.mockRejectedValueOnce(new Error('first')).mockRejectedValueOnce(new Error('second'));
    canvasEventEmitter.emit('preview-background-updated');
    await flush();
    mockCloseMessage.mockClear();
    canvasEventEmitter.emit('preview-background-updated');
    await flush();
    expect(mockCloseMessage).toHaveBeenCalledWith('snap-to-object-center');
  });

  it.each(['isDrawing', 'isLiveMode'] as const)('waits if %s starts during detection', async (mode) => {
    const pending = Promise.withResolvers<unknown[]>();

    mockDetectContours.mockReturnValueOnce(pending.promise);
    canvasEventEmitter.emit('preview-background-updated');
    await flush();
    useCameraPreviewStore.setState({ [mode]: true });
    canvasEventEmitter.emit('preview-background-updated');
    pending.resolve([part]);
    await flush();
    expect(mockDetectContours).toHaveBeenCalledTimes(1);
    expect(detector.contours).toEqual([]);
    useCameraPreviewStore.setState({ [mode]: false });
    await flush();
    expect(mockDetectContours).toHaveBeenCalledTimes(2);
    expect(detector.contours).toHaveLength(1);
  });

  it('still processes a completed second capture if the older request rejects', async () => {
    const pending = Promise.withResolvers<unknown[]>();

    mockDetectContours.mockReturnValueOnce(pending.promise);
    canvasEventEmitter.emit('preview-background-updated');
    await flush();
    canvasEventEmitter.emit('preview-background-updated');
    pending.reject(new Error('old frame failed'));
    await flush();
    expect(mockDetectContours).toHaveBeenCalledTimes(2);
    expect(detector.contours).toHaveLength(1);
  });

  it('warns once on failure and recovers on the next batch', async () => {
    mockDetectContours.mockRejectedValueOnce(new Error('boom')).mockRejectedValueOnce(new Error('boom'));
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    expect(mockOpenMessage.mock.calls.filter(([{ level }]) => level === 'warning')).toHaveLength(1);

    canvasEventEmitter.emit('preview-background-updated');
    await endBatch();
    expect(detector.contours).toHaveLength(1);
  });
});
