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

jest.mock('@core/app/svgedit/workarea', () => ({
  model: 'fbm1',
}));

const mockUploadToSvgeditorAPI = jest.fn();
const mockGetTaskCode = jest.fn();

jest.mock('@core/helpers/api/svg-laser-parser', () => () => ({
  getTaskCode: (...args: any[]) => mockGetTaskCode(...args),
  interruptCalculation: jest.fn(),
  uploadToSvgeditorAPI: (...args: any[]) => mockUploadToSvgeditorAPI(...args),
}));

jest.mock('@core/helpers/api/swiftray-client', () => ({
  hasSwiftray: true,
  swiftrayClient: { readyState: 1 },
}));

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
  convertAllTextToPath: () => ({ revert: mockRevertText, success: true }),
}));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) =>
    cb({ Canvas: { getSvgString: (...args: unknown[]) => mockGetSvgString(...args), removeUnusedDefs: jest.fn() } }),
}));

jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbolForAll: jest.fn() }));

jest.mock('@core/helpers/variableText', () => ({
  extractVariableText: jest.fn(),
  hasVariableText: () => false,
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

import { Mode } from '@core/app/constants/monitor-constants';
import i18n from '@core/helpers/i18n';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { KerfError } from '@core/app/svgedit/kerf/error';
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

  describe('uploadFcode', () => {
    const device = { model: 'fpm1', serial: 'serial-failed', source: 'swiftray' } as any;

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
