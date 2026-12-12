import { alignByCamera } from './alignByCamera';

jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: jest.fn() }));
jest.mock('@core/app/actions/message-caller', () => ({ MessageLevel: { SUCCESS: 'success' }, openMessage: jest.fn() }));
jest.mock('@core/app/svgedit/workarea', () => ({ modelHeight: 4000, width: 4300 }));

const mockGetDevice = jest.fn();

jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args: any[]) =>
      mockGetDevice(...args),
);

const mockDeviceMaster: { currentDevice: any } = { currentDevice: null };

jest.mock('@core/helpers/device-master', () => ({
  get currentDevice() {
    return mockDeviceMaster.currentDevice;
  },
}));

const mockFetchPncOffset = jest.fn();

jest.mock('../../calibration/offsetStore', () => ({
  fetchPncOffset: (...args: any[]) => mockFetchPncOffset(...args),
}));

const mockState = {
  contourSource: 'outline',
  fullBBox: { height: 100, width: 100, x: 0, y: 0 },
  gridColumns: 1,
  gridGapMm: 10,
  gridRows: 1,
  markPositions: [
    { cx: 0, cy: 0 },
    { cx: 200, cy: 0 },
    { cx: 200, cy: 100 },
    { cx: 0, cy: 100 },
  ],
  offsetDistance: 2,
  orientation: 'portrait',
  paperKey: 'fit',
  setAlignmentFit: jest.fn(),
  setCameraImageUrl: jest.fn(),
  setDetectedMarkCenters: jest.fn(),
  setIsRefineFailed: jest.fn(),
};

jest.mock('../../store', () => ({ usePrintAndCutStore: { getState: () => mockState } }));
jest.mock('@core/helpers/api/open-cv', () => ({ checkOpenCvSupport: jest.fn(async () => true) }));

jest.mock('./alignLog', () => ({
  fitSummary: jest.fn(),
  logAlign: jest.fn(),
  logAlignError: jest.fn(),
  mm: (value: number) => value,
  pointMm: (value: unknown) => value,
  saveFailureImage: jest.fn(),
}));
jest.mock('./alignProgress', () => ({ reportAlignProgress: jest.fn() }));

const mockCaptureWorkareaImage = jest.fn();

jest.mock('./capture', () => ({
  captureWorkareaImage: (...args: any[]) => mockCaptureWorkareaImage(...args),
}));
jest.mock('./detectMarks', () => ({ detectFromBackground: jest.fn() }));

const mockEndPreviewMode = jest.fn();

jest.mock('./previewSession', () => ({ endPreviewMode: (...args: any[]) => mockEndPreviewMode(...args) }));
jest.mock('./refineMarkPatches', () => ({ refineMarkPatches: jest.fn() }));

describe('test alignByCamera', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // deviceMaster still points at the machine used before
    mockDeviceMaster.currentDevice = { info: { model: 'fbm2', serial: 'OLD', version: '6.0.0' } };
    mockFetchPncOffset.mockResolvedValue({ x: 0, y: 0 });
    // stop right after the capture: the device handling is what is under test
    mockCaptureWorkareaImage.mockResolvedValue(null);
  });

  it('fetches the offset of the machine chosen by the selection, before the capture', async () => {
    mockGetDevice.mockResolvedValue({ device: { model: 'fbm2', serial: 'CHOSEN', uuid: 'uuid' } });

    await alignByCamera();

    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockFetchPncOffset).toHaveBeenCalledTimes(1);
    expect(mockFetchPncOffset).toHaveBeenCalledWith('CHOSEN');
    expect(mockFetchPncOffset.mock.invocationCallOrder[0]).toBeGreaterThan(mockGetDevice.mock.invocationCallOrder[0]);
    expect(mockCaptureWorkareaImage.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockFetchPncOffset.mock.invocationCallOrder[0],
    );
  });

  it('captures nothing when no machine is chosen', async () => {
    const onNoDevice = jest.fn();

    mockGetDevice.mockResolvedValue({ device: null });

    expect(await alignByCamera({ onNoDevice })).toBeNull();
    expect(onNoDevice).toHaveBeenCalledTimes(1);
    expect(mockFetchPncOffset).not.toHaveBeenCalled();
    expect(mockCaptureWorkareaImage).not.toHaveBeenCalled();
  });

  it('leaves the machine to the calibration dialog when the offset is not applied', async () => {
    await alignByCamera({ applyCalibration: false });

    expect(mockGetDevice).not.toHaveBeenCalled();
    expect(mockFetchPncOffset).not.toHaveBeenCalled();
    expect(mockCaptureWorkareaImage).toHaveBeenCalledTimes(1);
  });
});
