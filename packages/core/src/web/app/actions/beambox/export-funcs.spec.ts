const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();
const mockGetSvgString = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
  popUpError: (...args: unknown[]) => mockPopUpError(...args),
}));

const mockFetchTaskCodeSwiftray = jest.fn();

jest.mock('@core/app/actions/beambox/export-funcs-swiftray', () => ({
  fetchTaskCodeSwiftray: (...args: any[]) => mockFetchTaskCodeSwiftray(...args),
}));

const mockShowMonitor = jest.fn();

jest.mock('@core/app/actions/monitor-controller', () => ({
  showMonitor: (...args: any[]) => mockShowMonitor(...args),
}));

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  openSteppingProgress: jest.fn(),
  popById: jest.fn(),
  update: jest.fn(),
}));

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: jest.fn(),
}));

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getName: () => 'file-name',
  getPath: () => undefined,
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getAllLayers: () => [] }));

jest.mock('@core/app/svgedit/workarea', () => ({
  model: 'fbm1',
}));

const mockUploadToSvgeditorAPI = jest.fn();
const mockGetTaskCode = jest.fn();

const mockDispose = jest.fn();
const mockInterrupt = jest.fn();
const mockGetExportOpt = jest.fn();
const mockLoadSVG = jest.fn();
const mockConvert = jest.fn();
const mockInterruptSwift = jest.fn();
let mockGhostSession: { onClose?: () => void; onOpen?: () => void };

jest.mock('@core/helpers/api/svg-laser-parser', () => ({
  __esModule: true,
  default: (options: typeof mockGhostSession) => {
    mockGhostSession = options;

    return {
      dispose: mockDispose,
      getTaskCode: (...args: unknown[]) => mockGetTaskCode(...args),
      interruptCalculation: mockInterrupt,
      uploadToSvgeditorAPI: (...args: unknown[]) => mockUploadToSvgeditorAPI(...args),
    };
  },
  getExportOpt: (...args: unknown[]) => mockGetExportOpt(...args),
}));

jest.mock('@core/helpers/api/swiftray-client', () => ({
  hasSwiftray: true,
  swiftrayClient: {
    convert: (...args: unknown[]) => mockConvert(...args),
    interruptCalculation: () => mockInterruptSwift(),
    loadSVG: (...args: unknown[]) => mockLoadSVG(...args),
    readyState: 1,
  },
}));

jest.mock('@core/app/svgedit/warp/bitmap', () => ({ renderBitmap: jest.fn() }));
jest.mock('@core/app/svgedit/stl/photoPlane', () => ({ preparePhotoPlaneElementsForExport: () => jest.fn() }));
jest.mock('@core/app/svgedit/stl/photoTo3d', () => ({}));
jest.mock('@core/app/svgedit/stl/photoTo3d/runPhotoTo3d', () => ({}));
jest.mock('@core/helpers/layer/convertBitmapToInfilledRect', () => jest.fn());
jest.mock('@core/helpers/layer/convertClipPath', () => jest.fn(() => jest.fn()));
jest.mock('./export/getPointCloudObjects', () => jest.fn());
jest.mock('./export/getStlObjects', () => jest.fn());

jest.mock('@core/helpers/device/promark/lens-profiles', () => ({
  getDocumentLensProfile: () => ({ key: 'lens-key' }),
}));

const mockSelect = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  select: (...args: any[]) => mockSelect(...args),
}));

const mockWithErrorReportConsent = jest.fn((args: any, _options: any) => args);

jest.mock('@core/helpers/error-report/consent', () => ({
  withErrorReportConsent: (args: any, options: any) => mockWithErrorReportConsent(args, options),
}));

jest.mock('@core/helpers/image/updateImagesResolution', () => jest.fn(() => jest.fn()));
jest.mock('@core/helpers/layer/annotatePrintingColor', () => jest.fn(() => jest.fn()));
jest.mock('@core/helpers/layer/convertShapeToBitmap', () => jest.fn(() => jest.fn()));
jest.mock('@core/helpers/layer/full-color/splitFullColorLayer', () => ({
  tempSplitFullColorLayers: jest.fn(() => jest.fn()),
}));
jest.mock('@core/helpers/log-memory', () => jest.fn());

const mockRevertText = jest.fn();

jest.mock('@core/helpers/path/convertToPath', () => ({
  convertAllTextToPath: jest.fn(() => ({ revert: mockRevertText, success: true })),
}));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) =>
    cb({ Canvas: { getSvgString: (...args: unknown[]) => mockGetSvgString(...args), removeUnusedDefs: jest.fn() } }),
}));

jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbolForAll: jest.fn() }));

jest.mock('@core/helpers/variableText', () => ({
  extractVariableText: jest.fn(),
  hasVariableText: jest.fn(() => false),
  withVariableTextOnly: jest.fn(),
  withVariableTextRemoved: (fn: () => any) => fn(),
}));

jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: () => true }));
jest.mock('@core/implementations/dialog', () => ({ writeFileDialog: jest.fn() }));
jest.mock('./export/ador-utils', () => ({ getAdorPaddingAccel: jest.fn() }));
jest.mock('./export/annotateCurveEngravingZSpeed', () => ({
  annotateCurveEngravingZSpeed: jest.fn(),
  removeCurveEngravingZSpeedAnnotation: jest.fn(),
}));
jest.mock('./export/annotateLayerBBox', () => ({ annotateLayerBBox: jest.fn(() => jest.fn()) }));
jest.mock('./export/annotateLayerDpmm', () => ({ annotateLayerDpmm: jest.fn() }));
jest.mock('./export/generate-thumbnail', () => jest.fn(() => ({ thumbnail: 'thumb', thumbnailBlobURL: 'blob:thumb' })));

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import Progress from '@core/app/actions/progress-caller';
import { RotaryType } from '@core/app/constants/addOn';
import { Mode } from '@core/app/constants/monitor-constants';
import { expandGeneratedScene } from '@core/app/svgedit/dashes/jobScene';
import { defaults } from '@core/app/svgedit/rotary/geometry';
import { RotaryJobError } from '@core/app/svgedit/rotary/prepare';
import { defaultRing } from '@core/app/svgedit/rotary/ring';
import type { PrepareJobScene } from '@core/interfaces/ISVGCanvas';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { KerfError } from '@core/app/svgedit/kerf/error';
import workareaManager from '@core/app/svgedit/workarea';
import { recentOperations } from '@core/helpers/bug-report/trace';
import { crc32 } from '@core/helpers/fcode/crc32';
import i18n from '@core/helpers/i18n';
import updateImagesResolution from '@core/helpers/image/updateImagesResolution';
import { convertAllTextToPath } from '@core/helpers/path/convertToPath';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import { extractVariableText, hasVariableText, withVariableTextOnly } from '@core/helpers/variableText';
import dialog from '@core/implementations/dialog';

import { getAdorPaddingAccel } from './export/ador-utils';
import generateThumbnail from './export/generate-thumbnail';
import exportFuncs from './export-funcs';

const taskCodeBlob = new Blob(['task']);
const metadata = { key: 'value' } as any;

describe('export-funcs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSvgString.mockReturnValue('<svg />');
    mockFetchTaskCodeSwiftray.mockResolvedValue({
      fileTimeCost: 12,
      metadata,
      taskCodeBlob,
      thumbnail: 'thumbnail',
      thumbnailBlobURL: 'blob:thumbnail',
    });
  });

  describe('temporary scene changes', () => {
    const original = useGlobalPreferenceStore.getState()['path-engine'];

    beforeEach(() => {
      useGlobalPreferenceStore.setState({ 'path-engine': 'fluxghost' });
    });

    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
      useGlobalPreferenceStore.setState({ 'path-engine': original });
    });

    it('undoes text converted before a font substitution was cancelled', async () => {
      jest.mocked(convertAllTextToPath).mockResolvedValueOnce({ revert: mockRevertText, success: false });

      await expect(exportFuncs.getFcode()).resolves.toEqual({ fcodeBlob: undefined, fileTimeCost: 0 });
      expect(mockRevertText).toHaveBeenCalledTimes(1);
      expect(SymbolMaker.switchImageSymbolForAll).toHaveBeenLastCalledWith(true);
      expect(Progress.popById).toHaveBeenCalledWith('fetch-task-code');
      expect(generateThumbnail).not.toHaveBeenCalled();
      expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
    });

    it('restores text, symbols and progress when thumbnail rendering fails', async () => {
      const error = new Error('thumbnail');

      jest.mocked(generateThumbnail).mockRejectedValueOnce(error);
      await expect(exportFuncs.getFcode()).rejects.toBe(error);
      expect(mockRevertText).toHaveBeenCalledTimes(1);
      expect(SymbolMaker.switchImageSymbolForAll).toHaveBeenLastCalledWith(true);
      expect(Progress.popById).toHaveBeenCalledWith('fetch-task-code');
      expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
    });

    it('restores wrapped-scene text on thumbnail failure and skips wrapping on cancellation', async () => {
      const error = new Error('thumbnail');

      jest.mocked(generateThumbnail).mockRejectedValueOnce(error);
      await expect(exportFuncs.prepareFileWrappedFromSvgStringAndThumbnail()).rejects.toBe(error);
      expect(mockRevertText).toHaveBeenCalledTimes(1);

      jest.mocked(convertAllTextToPath).mockResolvedValueOnce({ revert: mockRevertText, success: false });
      await expect(exportFuncs.prepareFileWrappedFromSvgStringAndThumbnail()).resolves.toBeUndefined();
      expect(mockRevertText).toHaveBeenCalledTimes(2);
      expect(generateThumbnail).toHaveBeenCalledTimes(1);
      expect(mockGetSvgString).not.toHaveBeenCalled();
    });

    it('keeps the original error and restores earlier changes if a cleanup throws', async () => {
      const error = new Error('serialization');
      const restoreImages = jest.fn(() => {
        throw new Error('resolution rollback');
      });

      jest.mocked(updateImagesResolution).mockResolvedValueOnce(restoreImages);
      mockGetSvgString.mockImplementationOnce(() => {
        throw error;
      });

      await expect(exportFuncs.getFcode()).rejects.toBe(error);
      expect(restoreImages).toHaveBeenCalledTimes(1);
      expect(mockRevertText).toHaveBeenCalledTimes(1);
      expect(SymbolMaker.switchImageSymbolForAll).toHaveBeenLastCalledWith(true);
      expect(Progress.popById).toHaveBeenCalledWith('fetch-task-code');
      expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
    });

    it('rejects a failed file read and releases the scene instead of waiting for onload', async () => {
      jest.useFakeTimers();
      jest.spyOn(FileReader.prototype, 'readAsArrayBuffer').mockImplementation(function (this: FileReader) {
        this.dispatchEvent(new ProgressEvent('error'));
      });

      const finished = jest.fn();
      const preparation = exportFuncs.getFcode().then(finished, finished);

      await jest.advanceTimersByTimeAsync(0);
      expect(finished).toHaveBeenCalledWith(expect.any(Error));
      await preparation;
      expect(mockRevertText).toHaveBeenCalledTimes(1);
      expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
    });
  });

  it('aborts a Ghost job before upload, restores temporary edits and reports a kerf failure once', async () => {
    const original = useGlobalPreferenceStore.getState()['path-engine'];
    const error = new KerfError();

    useGlobalPreferenceStore.setState({ 'path-engine': 'fluxghost' });
    mockGetSvgString.mockImplementationOnce(() => {
      throw error;
    });
    try {
      await expect(exportFuncs.getFcode()).rejects.toBe(error);
      expect(mockGetSvgString).toHaveBeenCalledWith(expect.objectContaining({ expandDashes: true }));
      expect(mockRevertText).toHaveBeenCalledTimes(1);
      expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
      expect(mockGetTaskCode).not.toHaveBeenCalled();
      expect(mockPopUpError).toHaveBeenCalledTimes(1);
      expect(mockPopUpError).toHaveBeenCalledWith({ message: error.message });
    } finally {
      useGlobalPreferenceStore.setState({ 'path-engine': original });
    }
  });

  test('keeps the whole estimate and extracts the task times from that same conversion', async () => {
    const bytes = readFileSync(join(__dirname, '../../../assets/fcode/ador-ir.fc'));

    mockFetchTaskCodeSwiftray.mockResolvedValueOnce({
      fileTimeCost: 9,
      taskCodeBlob: new Blob([Uint8Array.from(bytes)]),
    });
    await expect(exportFuncs.estimateTime()).resolves.toEqual({
      fileTimeCost: 9,
      layerTimes: [{ color: '#333333', name: '預設圖層', seconds: 4.4 }],
    });
    expect(mockFetchTaskCodeSwiftray).toHaveBeenCalledTimes(1);
  });

  test('a cancelled Swiftray conversion neither opens a dialog nor publishes an invalid time', async () => {
    mockFetchTaskCodeSwiftray.mockResolvedValue({});
    await expect(exportFuncs.exportFcode()).resolves.toBeUndefined();
    await expect(exportFuncs.estimateTime()).rejects.toThrow('estimateTime: No task code blob');
    expect(dialog.writeFileDialog).not.toHaveBeenCalled();
  });

  test('awaits saving the original task bytes and propagates a rejected write', async () => {
    const error = new Error('write failed');

    jest.mocked(dialog.writeFileDialog).mockRejectedValueOnce(error);
    await expect(exportFuncs.exportFcode()).rejects.toBe(error);
    expect(dialog.writeFileDialog).toHaveBeenCalledWith(expect.any(Function), expect.any(String), 'file-name', [
      expect.objectContaining({ extensions: ['fc'] }),
      expect.objectContaining({ extensions: ['*'] }),
    ]);

    const data = await jest.mocked(dialog.writeFileDialog).mock.calls[0][0]();

    expect(data).toBe(taskCodeBlob);
  });

  describe('task code errors', () => {
    const svgString = '<svg />';

    beforeEach(() => {
      mockUploadToSvgeditorAPI.mockResolvedValue({ res: true });
    });

    test('#806 says the job could not be calculated, then shows the backend text literally', async () => {
      mockGetTaskCode.mockImplementation((_names, { onError }) => onError('bad <svg> path_1'));

      const res = await exportFuncs.getFcodeFromSvgString(svgString, 'upload', { onProgress: jest.fn() });

      expect(res).toBeUndefined();
      expect(mockPopUp).toHaveBeenCalledTimes(1);

      const { id, message } = mockPopUp.mock.calls[0][0];
      const [sentence, detail] = message.split('\n');

      expect(id).toBe('get-taskcode-error');
      expect(sentence).toBe(i18n.lang.message.task_calculation_failed);
      expect(sentence).toMatch(/^#806 Beam Studio couldn't calculate this job\. .*Help > Bug Report\.$/);
      expect(detail).toBe('bad &lt;svg&gt; path_1');
      // the error-report consent still asks with the code and the design
      expect(mockWithErrorReportConsent).toHaveBeenCalledWith(
        expect.objectContaining({ message }),
        expect.objectContaining({ device: null, errorCode: '#806', scene: expect.any(Function) }),
      );
    });

    test('#806 shows the sentence alone when the upload fails without text', async () => {
      mockUploadToSvgeditorAPI.mockResolvedValue({ res: false });

      await exportFuncs.getFcodeFromSvgString(svgString, 'upload', { onProgress: jest.fn() });

      expect(mockPopUp).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'get-taskcode-error', message: i18n.lang.message.task_calculation_failed }),
      );
      expect(mockGetTaskCode).not.toHaveBeenCalled();
    });
  });

  describe('short full-job hints', () => {
    const device = { model: 'fbm1', version: '9.9.9' } as Parameters<typeof exportFuncs.uploadFcode>[0];
    const originalEngine = useGlobalPreferenceStore.getState()['path-engine'];
    const encode = (s: string) => new TextEncoder().encode(s);
    const u32 = (n: number) => new Uint8Array(new Uint32Array([n]).buffer);
    const f32 = (n: number) => new Uint8Array(new Float32Array([n]).buffer);
    const laser = 'VERSION=1\0HEAD_TYPE=LASER\0TIME_COST=1.00\0' + '3D_CURVE_TASK=0\0';
    const fixture = (commands: number[] = [], fields = laser) => {
      // Match v1 writer output, including the power limit, S reset and final return home.
      const preamble = [1, 32, ...f32(0), 5, 32, ...f32(-0.15)];
      const travel = (x: number, y: number) => [240, ...f32(7500), ...f32(x), ...f32(y)];
      const reset = [32, ...f32(0), 129, ...f32(0)];
      const script = Uint8Array.from([...preamble, ...travel(10, 10), ...commands, ...reset, ...travel(0, 0)]);
      const chunk = (data: Uint8Array) => [...u32(data.length), ...data, ...u32(crc32(data))];

      return Uint8Array.from([...encode('FCx0001\n'), ...chunk(script), ...chunk(encode(fields)), ...u32(0)]);
    };

    const prepare = (bytes = fixture(), fileTimeCost = 1) => {
      const blob = Object.assign(new Blob([bytes]), { arrayBuffer: jest.fn().mockResolvedValue(bytes.buffer) });

      mockFetchTaskCodeSwiftray.mockResolvedValueOnce({ fileTimeCost, metadata, taskCodeBlob: blob });

      return blob;
    };

    beforeEach(() => {
      useGlobalPreferenceStore.setState({ 'path-engine': 'swiftray' });
      mockSelect.mockResolvedValue({ success: true });
      jest.spyOn(MessageCaller, 'openMessage').mockResolvedValue(undefined);
    });

    afterEach(() => {
      jest.restoreAllMocks();
      useGlobalPreferenceStore.setState({ 'path-engine': originalEngine });
    });

    it.each([0, 1, 2])('hints once for travel at %s seconds with the original auto-start handoff', async (seconds) => {
      const blob = prepare(fixture(), seconds);

      await exportFuncs.uploadFcode(device, true);
      expect(mockFetchTaskCodeSwiftray).toHaveBeenCalledTimes(1);
      expect(mockSelect).toHaveBeenCalledTimes(1);
      expect(mockShowMonitor).toHaveBeenCalledTimes(1);
      expect(mockShowMonitor).toHaveBeenCalledWith(
        device,
        Mode.PREVIEW,
        expect.objectContaining({ fcodeBlob: blob, taskTime: seconds }),
        true,
        undefined,
        undefined,
      );
      expect(MessageCaller.openMessage).toHaveBeenCalledTimes(1);
      expect(MessageCaller.openMessage).toHaveBeenCalledWith({
        content: i18n.lang.support.short_job.travel_only,
        duration: 7,
        key: 'short-job-travel-only',
        level: MessageLevel.INFO,
      });
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    it('uses the unrounded Ghost duration without changing its Dashboard time', async () => {
      const bytes = fixture();
      const blob = Object.assign(new Blob([bytes]), { arrayBuffer: async () => bytes.buffer });

      useGlobalPreferenceStore.setState({ 'path-engine': 'fluxghost' });
      mockUploadToSvgeditorAPI.mockResolvedValueOnce({ res: true });
      mockGetTaskCode.mockImplementationOnce((_names, { onFinished }) => onFinished(blob, 3, metadata, 2));
      await exportFuncs.uploadFcode(device);
      expect(mockShowMonitor.mock.calls[0][2].taskTime).toBe(3);
      expect(MessageCaller.openMessage).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['a tiny cut', fixture([32, ...f32(1), 160, ...f32(10.001)])],
      ['bitmap', fixture([16, 1, 72, 16, 2, ...u32(32), 16, 3, ...u32(1), 16, 4, 16, 5, 160, ...f32(20), 16, 6])],
      ['positive S', fixture([129, ...f32(1)])],
      ['printer command', fixture([17, 4])],
      ['Z move', fixture([136, ...f32(1)])],
      ['curve', fixture([], laser.replace('TASK=0', 'TASK=1'))],
      ['unknown command after travel', fixture([3])],
      ['invalid coordinate', fixture([160, ...f32(Number.NaN)])],
      ['missing metadata', fixture([], '')],
      ['conflicting metadata', fixture([], laser + 'HEAD_TYPE=PRINTER\0')],
      ['long duration in file', fixture([], laser.replace('1.00', '3.50'))],
      ['bad script CRC', fixture().fill(42, 21, 22)],
      ['missing terminator', fixture().slice(0, -1)],
      ['v2', fixture().fill(50, 6, 7)],
    ] as const)('sends %s once without a hint', async (_name, bytes) => {
      prepare(bytes);
      await exportFuncs.uploadFcode(device);
      expect(mockShowMonitor).toHaveBeenCalledTimes(1);
      expect(MessageCaller.openMessage).not.toHaveBeenCalled();
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    it.each([2.001, -1, Number.NaN, Infinity])('skips inspection for %s seconds', async (seconds) => {
      const blob = prepare(fixture(), seconds);

      await exportFuncs.uploadFcode(device);
      expect(blob.arrayBuffer).not.toHaveBeenCalled();
      expect(mockShowMonitor).toHaveBeenCalledTimes(1);
    });

    it('skips rotary, variable text, module machines and oversized jobs before reading any bytes', async () => {
      const rotary = prepare();

      useDocumentStore.setState({ rotary_mode: true });
      try {
        await exportFuncs.uploadFcode(device);
      } finally {
        useDocumentStore.setState({ rotary_mode: false });
      }

      const variable = prepare();

      jest.mocked(hasVariableText).mockReturnValueOnce(true);
      await exportFuncs.uploadFcode(device);

      const moduleJob = prepare();

      await exportFuncs.uploadFcode({ ...device, model: 'ado1' });

      const large = prepare(new Uint8Array(1024 * 1024 + 1));

      await exportFuncs.uploadFcode(device);
      for (const blob of [rotary, variable, moduleJob, large]) expect(blob.arrayBuffer).not.toHaveBeenCalled();
      expect(mockShowMonitor).toHaveBeenCalledTimes(4);
    });

    it('does not wait for a pending inspection or send again when it resolves', async () => {
      let finish!: (buffer: ArrayBuffer) => void;
      const blob = prepare();

      blob.arrayBuffer.mockReturnValueOnce(
        new Promise<ArrayBuffer>((resolve) => {
          finish = resolve;
        }),
      );
      await exportFuncs.uploadFcode(device);
      expect(mockShowMonitor).toHaveBeenCalledTimes(1);
      expect(MessageCaller.openMessage).not.toHaveBeenCalled();
      finish(fixture().buffer);
      await Promise.resolve();
      expect(MessageCaller.openMessage).toHaveBeenCalledTimes(1);
      expect(mockShowMonitor).toHaveBeenCalledTimes(1);
      expect(mockSelect).toHaveBeenCalledTimes(1);
    });

    it('discards a slow result after another handoff', async () => {
      let finish!: (buffer: ArrayBuffer) => void;

      prepare().arrayBuffer.mockReturnValueOnce(
        new Promise<ArrayBuffer>((resolve) => {
          finish = resolve;
        }),
      );
      await exportFuncs.uploadFcode(device);
      prepare(fixture(), 5);
      await exportFuncs.uploadFcode(device);
      finish(fixture().buffer);
      await Promise.resolve();
      expect(MessageCaller.openMessage).not.toHaveBeenCalled();
    });

    it('drops a late read after cancellation and treats read failures as inconclusive', async () => {
      const controller = new AbortController();
      const blob = prepare();

      blob.arrayBuffer.mockImplementationOnce(async () => {
        controller.abort();

        return fixture().buffer;
      });
      await exportFuncs.uploadFcode(device, false, controller.signal);
      prepare().arrayBuffer.mockRejectedValueOnce(new Error('unreadable'));
      await exportFuncs.uploadFcode(device);
      expect(mockShowMonitor).toHaveBeenCalledTimes(2);
      expect(MessageCaller.openMessage).not.toHaveBeenCalled();
      expect(mockPopUp).not.toHaveBeenCalled();
    });
  });

  describe('uploadFcode', () => {
    const device = { model: 'fpm1', serial: 'serial-failed', source: 'swiftray' } as any;

    test('stops when the operator cancels outlining the variable-text thumbnail', async () => {
      jest.mocked(hasVariableText).mockReturnValueOnce(true);
      jest.mocked(convertAllTextToPath).mockResolvedValueOnce({ revert: mockRevertText, success: false });

      await exportFuncs.uploadFcode(device);
      expect(mockRevertText).toHaveBeenCalledTimes(1);
      expect(SymbolMaker.switchImageSymbolForAll).toHaveBeenLastCalledWith(true);
      expect(generateThumbnail).not.toHaveBeenCalled();
      expect(mockSelect).not.toHaveBeenCalled();
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test('does not open the dashboard when the connection fails', async () => {
      mockSelect.mockResolvedValue({ success: false });
      await exportFuncs.uploadFcode(device, true);
      expect(mockSelect).toHaveBeenCalledWith(device);
      expect(mockShowMonitor).not.toHaveBeenCalled();
      expect(exportFuncs.getCachedPromarkTask('serial-failed')).toBeUndefined();
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test('does not open the dashboard when the connection is cancelled', async () => {
      mockSelect.mockResolvedValue({ cancelled: true, success: false });
      await exportFuncs.uploadFcode(device);
      expect(mockShowMonitor).not.toHaveBeenCalled();
      expect(exportFuncs.getCachedPromarkTask('serial-failed')).toBeUndefined();
    });

    test('opens the dashboard with the task when the connection succeeds', async () => {
      const connected = { ...device, serial: 'serial-ok' };

      mockSelect.mockResolvedValue({ success: true });
      await exportFuncs.uploadFcode(connected, true);
      expect(mockShowMonitor).toHaveBeenCalledTimes(1);
      expect(mockShowMonitor).toHaveBeenCalledWith(
        connected,
        Mode.PREVIEW,
        {
          fcodeBlob: taskCodeBlob,
          fileName: 'file-name',
          // job history: what the send records about the prepared job
          jobSource: { kind: 'job', layers: undefined, rotary: undefined, sourceKey: undefined },
          metadata,
          taskImageURL: 'blob:thumbnail',
          taskTime: 12,
        },
        true,
        undefined,
        undefined,
      );
      expect(exportFuncs.getCachedPromarkTask('serial-ok')).toEqual({
        fcodeBlob: taskCodeBlob,
        fileName: '',
        jobSource: expect.objectContaining({ kind: 'job' }),
        lensProfileKey: 'lens-key',
        metadata,
        taskImageURL: 'thumbnail',
        taskTime: 12,
        vtTaskTime: undefined,
      });
    });

    test('preserves the prepared rotary source through selection and cached reruns', async () => {
      useDocumentStore.setState({ rotary_mode: true });
      mockSelect.mockImplementationOnce(async () => {
        useDocumentStore.setState({ rotary_mode: false });

        return { success: true };
      });
      await exportFuncs.uploadFcode({ ...device, serial: 'rotary' });

      const cached = exportFuncs.getCachedPromarkTask('rotary');

      expect(cached?.jobSource).toBe(mockShowMonitor.mock.calls[0][2].jobSource);
      expect(cached?.jobSource?.rotary).toBe(true);
    });

    test('shows an exception while opening the dashboard literally as #807', async () => {
      mockSelect.mockResolvedValue({ success: true });
      mockShowMonitor.mockRejectedValueOnce(new Error('<broken>'));
      await exportFuncs.uploadFcode({ ...device, serial: 'serial-error' });
      expect(mockPopUp).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'menu-item',
          message: `${i18n.lang.message.task_open_failed}\nError: &lt;broken&gt;`,
        }),
      );
      expect(i18n.lang.message.task_open_failed).toMatch(/^#807 Beam Studio couldn't open the job in the Dashboard\./);
      expect(mockWithErrorReportConsent).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ errorCode: '#807' }),
      );
    });
  });

  test('a remaining path from Path Preview is labeled as such for job history', async () => {
    const device = { model: 'fbb2', serial: 'serial-remaining' } as any;

    await exportFuncs.openTaskInDeviceMonitor(
      device,
      { blob: taskCodeBlob, taskTime: 30, thumbnailUrl: 'blob:remaining' },
      { jobKind: 'remaining-path' },
    );

    expect(mockShowMonitor).toHaveBeenCalledWith(
      device,
      Mode.PREVIEW,
      expect.objectContaining({
        fcodeBlob: taskCodeBlob,
        jobSource: expect.objectContaining({ kind: 'remaining-path' }),
      }),
      false,
      undefined,
      undefined,
    );
  });

  test('a job from a multi-canvas document names its canvas beside the document', async () => {
    useCanvasesStore.setState({
      activeCanvasId: 'c-back',
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'c-back', name: 'Back' },
      ],
    });

    await exportFuncs.openTaskInDeviceMonitor({ model: 'fbb2', serial: 's' } as any, {
      blob: taskCodeBlob,
      taskTime: 30,
      thumbnailUrl: 'blob:back',
    });

    expect(mockShowMonitor.mock.lastCall[2]).toMatchObject({ fileName: 'file-name – Back' });
  });
});

describe('Swiftray recovery through the export entry points', () => {
  const originalRevoke = URL.revokeObjectURL;
  const swiftTask = new Blob(['swift']);
  const device = { model: 'fbm1', version: '9.9.9' } as Parameters<typeof exportFuncs.uploadFcode>[0];
  const config = { hardware_name: 'beamo', job_origin: [1, 2], model: 'fbm1' };

  beforeEach(() => {
    jest.clearAllMocks();
    URL.revokeObjectURL = jest.fn();
    useGlobalPreferenceStore.setState({ fast_gradient: true, 'path-engine': 'swiftray' });
    mockGetSvgString.mockReturnValue('<svg>圖層</svg>');
    mockFetchTaskCodeSwiftray.mockImplementation(jest.requireActual('./export-funcs-swiftray').fetchTaskCodeSwiftray);
    mockLoadSVG.mockResolvedValue({ success: true });
    mockGetExportOpt.mockResolvedValue({ config });
    mockConvert.mockImplementation((_type, { onFinished }) => onFinished(swiftTask, 3, {}));
    mockUploadToSvgeditorAPI.mockResolvedValue({ res: true });
    mockGetTaskCode.mockImplementation((_names, { codeType, onFinished }) =>
      onFinished(taskCodeBlob, codeType === 'gcode' ? 1 : 42, metadata),
    );
    mockSelect.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    URL.revokeObjectURL = originalRevoke;
    Object.assign(workareaManager, { model: 'fbm1' });
  });

  it.each(['swiftray', 'fluxghost'] as const)(
    'awaits dash segmentation before the %s upload even without clipping or rotary mapping',
    async (engine) => {
      const source = '<svg xmlns="http://www.w3.org/2000/svg"><line x2="60" stroke-dasharray="20 10"/></svg>';
      const { signal } = new AbortController();

      useGlobalPreferenceStore.setState({ 'path-engine': engine });
      mockGetSvgString.mockImplementationOnce(({ expandDashes }) =>
        expandDashes ? expandGeneratedScene(source) : source,
      );

      await expect(exportFuncs.getFcode(signal)).resolves.toMatchObject({ engine });
      expect(mockGetSvgString).toHaveBeenCalledWith(expect.objectContaining({ expandDashes: true, signal }));

      const xml =
        engine === 'swiftray'
          ? mockLoadSVG.mock.calls[0][0].data
          : new TextDecoder().decode(mockUploadToSvgeditorAPI.mock.calls[0][0].data);

      expect(xml).toContain('d="M0 0L20 0M30 0L50 0"');
      expect(xml).not.toContain('stroke-dasharray');
    },
  );

  it.each(['swiftray', 'fluxghost', 'retry'] as const)(
    'reports Paths progress inline on %s, including upload and conversion',
    async (engine) => {
      const report = jest.fn();

      if (engine === 'fluxghost') useGlobalPreferenceStore.setState({ 'path-engine': engine });

      if (engine === 'retry') mockLoadSVG.mockRejectedValueOnce(new Error('offline'));

      mockConvert.mockImplementation((_type, { onFinished, onProgressing }) => {
        onProgressing({ message: 'Converting', percentage: 0.48 });
        onFinished(swiftTask, 3, {});
      });
      mockGetTaskCode.mockImplementation((_names, { onFinished, onProgressing }) => {
        onProgressing({ message: 'Converting', percentage: 0.48 });
        onFinished(taskCodeBlob, 42, metadata);
      });

      await expect(exportFuncs.getFcode(new AbortController().signal, report)).resolves.toMatchObject({
        engine: engine === 'retry' ? 'fluxghost' : engine,
      });
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:thumb');
      expect(report).toHaveBeenCalledWith('upload');
      expect(report).toHaveBeenCalledWith('plan', 48);
      expect(Progress.openNonstopProgress).not.toHaveBeenCalled();
      expect(Progress.openSteppingProgress).not.toHaveBeenCalled();
      expect(Progress.popById).not.toHaveBeenCalled();
      expect(SymbolMaker.switchImageSymbolForAll).toHaveBeenLastCalledWith(true, false);
    },
  );

  it.each([
    ['swiftray', 'cone', 0],
    ['fluxghost', 'cone', 0],
    ['swiftray', 'sphere', 0],
    ['fluxghost', 'sphere', 0],
    ['swiftray', 'ring', 0],
    ['fluxghost', 'ring', 0],
    ['swiftray', 'cone', 10],
    ['fluxghost', 'cone', 10],
    ['swiftray', 'sphere', -15],
    ['fluxghost', 'sphere', -15],
    ['swiftray', 'ring', 1],
    ['fluxghost', 'ring', 1],
  ] as const)('keeps %s output centred for a %s at preview X = %d mm', async (engine, shape, offsetX) => {
    const previous = useDocumentStore.getState();
    const original = DOMMatrix.fromMatrix;
    const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    const width = shape === 'ring' ? 40 : 1200;

    root.id = 'svgcontent';
    root.innerHTML = '<g class="layer"><rect x="200" y="300" width="' + width + '" height="200" fill="black"/></g>';
    document.body.appendChild(root);
    Object.assign(root, { getCTM: () => ({ inverse: () => ({ multiply: () => new DOMMatrix() }) }) });
    Object.assign(root.querySelector('rect')!, {
      getBBox: () => ({ height: 200, width, x: 200, y: 300 }),
      getCTM: () => new DOMMatrix(),
    });
    DOMMatrix.fromMatrix = () => Object.assign(new DOMMatrix(), { transformPoint: (point: DOMPoint) => point });
    Object.assign(workareaManager, { height: 3000, minY: 0, model: 'ado1', width: 4300 });

    try {
      useGlobalPreferenceStore.setState({ 'path-engine': engine });
      useDocumentStore.setState({
        'rotary-chuck-obj-d': shape === 'sphere' ? 200 : 80,
        'rotary-object': {
          ...defaults,
          length: 120,
          offsetX,
          rightDiameter: 40,
          ring: { ...defaultRing, offsetX, tilt: 30 },
          shape,
        },
        'rotary-type': RotaryType.Chuck,
        rotary_mode: true,
        workarea: 'ado1',
      });
      mockGetSvgString.mockImplementationOnce(async ({ prepareJobScene }: { prepareJobScene: PrepareJobScene }) => {
        const scene = root.cloneNode(true) as Element;

        await prepareJobScene(scene);

        return scene.outerHTML;
      });

      await expect(exportFuncs.getFcode()).resolves.toMatchObject({ engine });

      const xml =
        engine === 'swiftray'
          ? mockLoadSVG.mock.calls[0][0].data
          : new TextDecoder().decode(mockUploadToSvgeditorAPI.mock.calls[0][0].data);

      if (shape === 'ring') {
        const matrix = xml
          .match(/matrix\(([^)]+)\)/)?.[1]
          .split(' ')
          .map(Number);

        expect(matrix).toHaveLength(6);
        expect(matrix[0] * width).toBeCloseTo(34.641);
        expect(matrix[3]).toBe(-1);
        expect(matrix[4] + matrix[0] * 220).toBeCloseTo(220);
        expect(matrix[5]).toBe(800);
        expect(root.querySelector('rect')!.hasAttribute('transform')).toBe(false);
      } else {
        expect(xml).toContain(shape === 'sphere' ? 'M200 275' : 'M200 300');
        expect(xml).toContain(shape === 'sphere' ? 'L1400 525' : 'L1400 600');
      }

      expect(mockGetSvgString).toHaveBeenCalledTimes(1);
      expect(useDocumentStore.getState()['rotary-object']).toMatchObject({ offsetX, ring: { offsetX } });
      expect(root.querySelector('rect')!.getAttribute('height')).toBe('200');
      expect(root.querySelector('path')).toBeNull();
    } finally {
      root.remove();
      DOMMatrix.fromMatrix = original;
      useDocumentStore.setState(previous, true);
      for (const key of ['height', 'minY', 'width']) Reflect.deleteProperty(workareaManager, key);
    }
  });

  it.each(['swiftray', 'fluxghost'] as const)(
    'reports rotary placement once without a parser error on %s',
    async (engine) => {
      const error = new RotaryJobError('ring_outside');

      useGlobalPreferenceStore.setState({ 'path-engine': engine });
      mockGetSvgString.mockImplementationOnce(() => {
        throw error;
      });

      await expect(exportFuncs.getFcode()).resolves.toMatchObject({ fcodeBlob: undefined });
      expect(mockPopUpError).toHaveBeenCalledTimes(1);
      expect(mockPopUpError).toHaveBeenCalledWith({ message: error.message });
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockWithErrorReportConsent).not.toHaveBeenCalled();
      expect(mockLoadSVG).not.toHaveBeenCalled();
      expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
      expect(mockRevertText).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['swiftray', 'fluxghost'] as const)(
    'cancels during scene preparation without reporting a %s failure',
    async (engine) => {
      const controller = new AbortController();

      useGlobalPreferenceStore.setState({ 'path-engine': engine });
      mockGetSvgString.mockImplementationOnce(() => {
        controller.abort();
        throw controller.signal.reason;
      });

      await expect(exportFuncs.getFcode(controller.signal)).resolves.toMatchObject({ fcodeBlob: undefined });
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockPopUpError).not.toHaveBeenCalled();
      expect(mockLoadSVG).not.toHaveBeenCalled();
      expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
      expect(mockRevertText).toHaveBeenCalledTimes(1);
    },
  );

  it('uses the original bytes, records both engines and retains the preference after a disconnect', async () => {
    mockLoadSVG.mockRejectedValueOnce(new Error('Swiftray disconnected'));
    await expect(exportFuncs.getFcode()).resolves.toMatchObject({
      engine: 'fluxghost',
      fcodeBlob: taskCodeBlob,
      fileTimeCost: 42,
    });
    expect(mockConvert).not.toHaveBeenCalled();
    expect(mockGetSvgString).toHaveBeenCalledTimes(1);
    expect(generateThumbnail).toHaveBeenCalledTimes(1);
    expect(mockUploadToSvgeditorAPI).toHaveBeenCalledTimes(1);

    const file = mockUploadToSvgeditorAPI.mock.calls[0][0];

    expect(file.thumbnailSize).toBe(5);
    expect(new TextDecoder().decode(file.data)).toBe('thumb<svg>圖層</svg>');
    expect(Progress.openSteppingProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        caption: i18n.lang.message.task_calculation_retry,
        id: 'upload-scene',
      }),
    );
    expect(
      recentOperations()
        .slice(-4)
        .map(({ engine, stage, status }) => [engine, stage, status]),
    ).toEqual([
      ['swiftray', 'upload', 'failed'],
      ['fluxghost', 'fallback/swiftray', 'ok'],
      ['fluxghost', 'upload', 'ok'],
      ['fluxghost', 'convert/fcode', 'ok'],
    ]);
    expect(mockDispose).toHaveBeenCalledTimes(1);
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockWithErrorReportConsent).not.toHaveBeenCalled();
    expect(useGlobalPreferenceStore.getState()['path-engine']).toBe('swiftray');
    await expect(exportFuncs.estimateTime()).resolves.toEqual({ fileTimeCost: 3, layerTimes: undefined });
    expect(mockLoadSVG).toHaveBeenCalledTimes(2);
    expect(mockUploadToSvgeditorAPI).toHaveBeenCalledTimes(1);
  });

  it('opens the dashboard once with the successful bytes and the same target and settings', async () => {
    mockConvert.mockImplementationOnce((_type, handlers) => {
      handlers.onError('conversion failed');
      handlers.onFinished(swiftTask, 3, {});

      return Promise.reject(new Error('duplicate'));
    });
    await exportFuncs.uploadFcode(device, true);
    expect(getAdorPaddingAccel).toHaveBeenCalledTimes(1);
    expect(mockGetExportOpt).toHaveBeenCalledTimes(1);
    expect(mockGetTaskCode).toHaveBeenCalledWith([], expect.objectContaining({ device, preparedConfig: config }));
    expect(mockSelect).toHaveBeenCalledTimes(1);
    expect(mockShowMonitor).toHaveBeenCalledTimes(1);
    expect(mockShowMonitor).toHaveBeenCalledWith(
      device,
      Mode.PREVIEW,
      expect.objectContaining({ fcodeBlob: taskCodeBlob, metadata, taskImageURL: 'blob:thumb', taskTime: 42 }),
      true,
      undefined,
      undefined,
    );
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('discards partial GCode on preview failure and recalculates the timing pass with the same engine', async () => {
    mockGetExportOpt.mockResolvedValueOnce({ config: { ...config, mfg: true } });
    mockConvert
      .mockImplementationOnce((_type, { onFinished }) => onFinished(swiftTask, 3, {}))
      .mockRejectedValueOnce(new Error('preview failed'));
    await expect(exportFuncs.getGcode()).resolves.toEqual({
      fileTimeCost: 42,
      gcodeBlob: taskCodeBlob,
      useSwiftray: false,
    });
    expect(mockGetTaskCode.mock.calls.map(([, opts]) => [opts.codeType, opts.preparedConfig])).toEqual([
      ['gcode', { ...config, gc: true, mfg: true }],
      ['fcode', { ...config, fg: true }],
    ]);
    expect(mockUploadToSvgeditorAPI).toHaveBeenCalledTimes(1);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('retries empty bytes and preserves fast-gradient GCode without a second timing pass', async () => {
    mockConvert.mockImplementationOnce((_type, { onFinished }) => onFinished(new Blob(), 0, {}));
    await expect(exportFuncs.getFastGradientGcode()).resolves.toBe(taskCodeBlob);
    expect(mockGetTaskCode).toHaveBeenCalledTimes(1);
    expect(mockGetTaskCode).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        codeType: 'gcode',
        shouldMockFastGradient: false,
        shouldUseFastGradient: true,
      }),
    );
  });

  it.each(['upload', 'convert', 'empty', 'disconnect'])(
    'reports a single final #806 after a Ghost %s failure',
    async (stage) => {
      mockLoadSVG.mockImplementationOnce((_file, { onError }) => onError('parser failure'));

      if (stage === 'upload') mockUploadToSvgeditorAPI.mockResolvedValueOnce({ message: '<broken>', res: false });

      if (stage === 'convert') mockGetTaskCode.mockRejectedValueOnce(new Error('convert failed'));

      if (stage === 'empty') {
        mockGetTaskCode.mockImplementationOnce((_names, { onFinished }) => onFinished(new Blob(), 0, {}));
      }

      if (stage === 'disconnect') mockGetTaskCode.mockImplementationOnce(() => mockGhostSession.onClose?.());

      await exportFuncs.exportFcode(device);
      expect(mockLoadSVG).toHaveBeenCalledTimes(1);
      expect(mockUploadToSvgeditorAPI).toHaveBeenCalledTimes(1);
      expect(mockDispose).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockWithErrorReportConsent).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ errorCode: '#806' }),
      );

      if (stage === 'upload') expect(mockPopUp.mock.calls[0][0].message).toContain('&lt;broken&gt;');

      expect(dialog.writeFileDialog).not.toHaveBeenCalled();
      expect(mockShowMonitor).not.toHaveBeenCalled();
      expect(recentOperations().at(-1)?.status).toBe('failed');
    },
  );

  describe('isolated Ghost connection deadline', () => {
    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      mockLoadSVG.mockRejectedValueOnce(new Error('offline'));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it.each(['timeout', 'cancel', 'open'])('settles the initial handshake on %s', async (outcome) => {
      const controller = new AbortController();
      const started = new Promise<void>((resolve) => {
        mockUploadToSvgeditorAPI.mockImplementationOnce(() => {
          resolve();

          return new Promise((finish) => setTimeout(() => finish({ res: true }), 65_000));
        });
      });

      mockGetTaskCode.mockImplementation((_names, { onFinished }) => {
        setTimeout(() => onFinished(taskCodeBlob, 42, metadata), 35_000);
      });

      const task = exportFuncs.getFcode(controller.signal);

      await started;
      await jest.advanceTimersByTimeAsync(29_999);
      expect(mockDispose).not.toHaveBeenCalled();

      if (outcome === 'open') mockGhostSession.onOpen?.();

      if (outcome === 'cancel') controller.abort();

      await jest.advanceTimersByTimeAsync(1);
      expect(mockDispose).toHaveBeenCalledTimes(outcome === 'open' ? 0 : 1);

      // A late open or upload completion cannot start a conversion after cancellation or timeout.
      if (outcome !== 'open') mockGhostSession.onOpen?.();

      await jest.advanceTimersByTimeAsync(70_000);

      const result = await task;

      expect(result.fcodeBlob).toBe(outcome === 'open' ? taskCodeBlob : undefined);
      expect(mockGetTaskCode).toHaveBeenCalledTimes(outcome === 'open' ? 1 : 0);
      expect(mockDispose).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenCalledTimes(outcome === 'timeout' ? 1 : 0);

      if (outcome === 'timeout') {
        expect(mockPopUp.mock.calls[0][0].message).toMatch(/^#806 .*\nFLUXGhost connection timed out$/);
      }
    });
  });

  it.each(['swiftray', 'ghost'])(
    'settles on %s cancellation without a backend acknowledgement or late effects',
    async (engine) => {
      const cancel = () => jest.mocked(Progress.openSteppingProgress).mock.lastCall![0].onCancel!();

      if (engine === 'swiftray') {
        mockConvert.mockImplementationOnce(() => cancel());
      } else {
        mockConvert.mockRejectedValueOnce(new Error('offline'));
        mockGetTaskCode.mockImplementationOnce(() => cancel());
      }

      await exportFuncs.uploadFcode(device);

      const callbacks = engine === 'swiftray' ? mockConvert.mock.calls[0][1] : mockGetTaskCode.mock.calls[0][1];
      const updates = jest.mocked(Progress.update).mock.calls.length;

      callbacks.onProgressing({ message: 'late', percentage: 0.5 });
      callbacks.onFinished(taskCodeBlob, 42, {});
      callbacks.onError('late');
      expect(Progress.update).toHaveBeenCalledTimes(updates);
      expect(mockUploadToSvgeditorAPI).toHaveBeenCalledTimes(engine === 'ghost' ? 1 : 0);
      expect(engine === 'swiftray' ? mockInterruptSwift : mockInterrupt).toHaveBeenCalledTimes(1);
      expect(mockSelect).not.toHaveBeenCalled();
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(recentOperations().at(-1)?.status).toBe('cancelled');
    },
  );

  it.each(['cancel', 'cancelled', 'The backend is currently busy.'])('does not retry %s', async (error) => {
    mockLoadSVG.mockImplementationOnce((_file, { onError }) => onError(error));
    await exportFuncs.exportFcode();
    expect(mockPopUp).toHaveBeenCalledTimes(error.includes('busy') ? 1 : 0);
    expect(mockWithErrorReportConsent).not.toHaveBeenCalled();
    expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
  });

  it.each(['fpm1', 'flv1', 'unknown'])('never sends %s to Ghost after a parser failure', async (model) => {
    Object.assign(workareaManager, { model });
    mockLoadSVG.mockRejectedValueOnce(new Error('offline'));
    await exportFuncs.getFcode();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
  });

  it('skips unsupported data, Swiftray devices and pinned preview continuations', async () => {
    mockLoadSVG.mockRejectedValue(new Error('offline'));
    mockGetSvgString.mockReturnValueOnce('<svg><rect data-stl="1"/></svg>');
    await exportFuncs.getFcode();
    await exportFuncs.uploadFcode({ ...device, source: 'swiftray' });
    await exportFuncs.getGcode('swiftray');
    expect(mockPopUp).toHaveBeenCalledTimes(3);
    expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it('does not mix settings changed after preparing the original upload', async () => {
    mockLoadSVG.mockImplementationOnce(() => {
      useGlobalPreferenceStore.setState({ fast_gradient: false });
      throw new Error('disconnect');
    });
    await exportFuncs.getFcode();
    expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });

  it('honors preview cancellation before a rejected upload can trigger the fallback', async () => {
    const controller = new AbortController();

    mockLoadSVG.mockImplementationOnce(() => {
      controller.abort();
      throw new Error('disconnect');
    });
    await exportFuncs.getFcode(controller.signal);
    expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it.each(['static', 'variable'])('stops a whole-job send when preview closes during %s conversion', async (part) => {
    const controller = new AbortController();

    if (part === 'variable') {
      jest.mocked(hasVariableText).mockReturnValueOnce(true);
      jest.mocked(extractVariableText).mockReturnValueOnce({ extract: jest.fn(), revert: jest.fn() });
      jest.mocked(withVariableTextOnly).mockImplementationOnce(async (_handler, prepare) => prepare());
      mockConvert.mockImplementationOnce((_type, { onFinished }) => onFinished(swiftTask, 3, {}));
    }

    mockConvert.mockImplementationOnce(() => {
      controller.abort();

      return Promise.reject(new Error('late failure'));
    });
    await exportFuncs.uploadFcode(device, undefined, controller.signal);
    expect(mockInterruptSwift).toHaveBeenCalledTimes(1);
    expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockShowMonitor).not.toHaveBeenCalled();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('does not open the dashboard when preview closes during selection after recovery', async () => {
    const controller = new AbortController();

    mockConvert.mockRejectedValueOnce(new Error('offline'));
    mockSelect.mockImplementationOnce(async () => {
      controller.abort();

      return { success: true };
    });
    await exportFuncs.uploadFcode(device, undefined, controller.signal);
    expect(mockUploadToSvgeditorAPI).toHaveBeenCalledTimes(1);
    expect(mockSelect).toHaveBeenCalledTimes(1);
    expect(mockShowMonitor).not.toHaveBeenCalled();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('does not retry a device configuration failure, a cancelled selection or a rejected save', async () => {
    mockGetExportOpt.mockRejectedValueOnce(new Error('device read'));
    await expect(exportFuncs.uploadFcode(device)).rejects.toThrow('device read');
    mockSelect.mockResolvedValueOnce({ success: false });
    await exportFuncs.uploadFcode(device);
    jest.mocked(dialog.writeFileDialog).mockRejectedValueOnce(new Error('save'));
    await expect(exportFuncs.exportFcode(device)).rejects.toThrow('save');
    expect(mockUploadToSvgeditorAPI).not.toHaveBeenCalled();
    expect(mockShowMonitor).not.toHaveBeenCalled();
  });
});
