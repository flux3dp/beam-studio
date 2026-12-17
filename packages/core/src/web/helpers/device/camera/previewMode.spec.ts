import DeviceConstants from '@core/app/constants/device-constants';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import storage from '@core/implementations/storage';

import { handlePreviewClick, setupPreviewMode } from './previewMode';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({
  clearBoundary: jest.fn(),
  resetBoundary: jest.fn(),
}));

const mockController = {
  checkDevice: jest.fn(),
  end: jest.fn(),
  isDrawing: false,
  isFullArea: false,
  isPreviewMode: false,
  isStarting: false,
  previewFullWorkarea: jest.fn(),
  previewManager: null,
  start: jest.fn(),
  switchPreviewMode: jest.fn(),
};

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({
  get checkDevice() {
    return mockController.checkDevice;
  },
  get isDrawing() {
    return mockController.isDrawing;
  },
  get isPreviewMode() {
    return mockController.isPreviewMode;
  },
  get isStarting() {
    return mockController.isStarting;
  },
  get start() {
    return mockController.start;
  },
}));

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({ useSelectTool: jest.fn() }));

const mockGetWideAngleCameraData = jest.fn();

jest.mock('@core/app/actions/camera/preview-helper/getWideAngleCameraData', () => ({
  getWideAngleCameraData: (...args: any[]) => mockGetWideAngleCameraData(...args),
}));

const mockHandlePreviewSetupError = jest.fn();

jest.mock(
  '@core/app/actions/camera/preview-helper/handlePreviewSetupError',
  () =>
    (...args: any[]) =>
      mockHandlePreviewSetupError(...args),
);

jest.mock('@core/app/components/tutorials/tutorialController', () => ({
  getNextStepRequirement: () => null,
  handleNextStep: jest.fn(),
}));

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: { subscribe: jest.fn() },
}));

const mockSetMouseMode = jest.fn();

jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({
  setMouseMode: (...args: any[]) => mockSetMouseMode(...args),
}));

const mockGetLatestDeviceInfo = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { getLatestDeviceInfo: (...args: any[]) => mockGetLatestDeviceInfo(...args) },
}));

jest.mock('@core/helpers/device/fit-device-workarea-alert', () => jest.fn());

const mockGetDevice = jest.fn();

jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args: any[]) =>
      mockGetDevice(...args),
);

jest.mock('@core/helpers/device-master', () => ({ getDeviceSetting: jest.fn() }));

jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: () => false }));

const mockDashboard = jest.fn();

jest.mock(
  './openDashboard',
  () =>
    (...args: any[]) =>
      mockDashboard(...args),
);

const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));

const { status } = DeviceConstants;
const makeDevice = (model: string, stId: number) =>
  ({ model, name: 'My Machine', st_id: stId, uuid: `uuid-${model}` }) as any;

/** answer the job notice with its button at `index` (0 OK, 1 Open Dashboard), or Esc when index is null */
const answerNotice = (index: null | number) => {
  mockPopUp.mockImplementationOnce((args) => {
    if (index === null) args.onClose();
    else args.buttons[index].onClick();
  });
};

describe('test previewMode job-in-progress notice', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockController.isPreviewMode = false;
    mockController.isStarting = false;
    mockController.isDrawing = false;
    mockGetLatestDeviceInfo.mockReturnValue(null);
    mockGetWideAngleCameraData.mockResolvedValue({ canPreview: false, hasWideAngleCamera: false });
    mockController.checkDevice.mockResolvedValue(false);
    useCameraPreviewStore.setState({ pendingPreviewMode: undefined });
  });

  test.each([
    ['RUNNING', status.RUNNING],
    ['PAUSED_FROM_RUNNING', status.PAUSED_FROM_RUNNING],
    ['PAUSING_FROM_STARTING', status.PAUSING_FROM_STARTING],
  ])('handlePreviewClick shows the notice and stops when %s', async (_, stId) => {
    const device = makeDevice('fbm1', stId);

    mockGetDevice.mockResolvedValue({ device, isWorkareaMatched: true });
    useCameraPreviewStore.setState({ pendingPreviewMode: 1 });
    answerNotice(0);

    expect(await handlePreviewClick()).toBe(false);
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const { buttons, caption, message } = mockPopUp.mock.calls[0][0];

    expect(caption).toBe('Camera Preview');
    expect(message).toBe('Camera Preview is unavailable while a job is running or paused.');
    expect(buttons.map(({ label }) => label)).toEqual(['OK', 'Open Dashboard']);
    expect(buttons[0]).toMatchObject({ autoFocus: true, isDismiss: true, type: 'primary' });
    expect(mockGetWideAngleCameraData).not.toHaveBeenCalled();
    expect(mockController.checkDevice).not.toHaveBeenCalled();
    expect(mockController.start).not.toHaveBeenCalled();
    expect(mockDashboard).not.toHaveBeenCalled();
    expect(mockSetMouseMode).toHaveBeenCalledWith('select');
    expect(useCameraPreviewStore.getState().pendingPreviewMode).toBeUndefined();
  });

  test('also blocks when only the device report says a job is active', async () => {
    const device = makeDevice('fbm1', status.RUNNING);

    mockGetDevice.mockResolvedValue({ device, isWorkareaMatched: true });
    mockGetLatestDeviceInfo.mockReturnValue({ ...device, st_id: status.IDLE });
    answerNotice(0);

    expect(await handlePreviewClick()).toBe(false);
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockGetWideAngleCameraData).not.toHaveBeenCalled();
  });

  test('uses the latest discovery status of the device', async () => {
    const device = makeDevice('fbm1', status.IDLE);

    mockGetDevice.mockResolvedValue({ device, isWorkareaMatched: true });
    mockGetLatestDeviceInfo.mockReturnValue({ ...device, st_id: status.PAUSED });
    answerNotice(null);

    expect(await handlePreviewClick()).toBe(false);
    expect(mockGetLatestDeviceInfo).toHaveBeenCalledWith('uuid-fbm1');
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockGetWideAngleCameraData).not.toHaveBeenCalled();
  });

  test('Open Dashboard opens the dashboard for the device and takes no photo', async () => {
    const device = makeDevice('fbm2', status.RUNNING);

    mockGetDevice.mockResolvedValue({ device, isWorkareaMatched: true });
    answerNotice(1);

    expect(await handlePreviewClick()).toBe(false);
    expect(mockDashboard).toHaveBeenCalledWith(device);
    expect(mockController.checkDevice).not.toHaveBeenCalled();
    expect(mockController.start).not.toHaveBeenCalled();
  });

  test('an idle region-first machine proceeds as before', async () => {
    const device = makeDevice('fbm1', status.IDLE);

    mockGetDevice.mockResolvedValue({ device, isWorkareaMatched: true });

    expect(await handlePreviewClick()).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockGetWideAngleCameraData).toHaveBeenCalledWith(device);
    expect(mockSetMouseMode).toHaveBeenCalledWith('pre_preview');
  });

  test('setupPreviewMode from a canvas gesture is blocked while a job runs', async () => {
    const device = makeDevice('fbm1', status.RUNNING);
    const callback = jest.fn();

    mockGetDevice.mockResolvedValue({ device, isWorkareaMatched: true });
    answerNotice(0);

    await setupPreviewMode({ callback, fromCanvas: true });
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockController.checkDevice).not.toHaveBeenCalled();
    expect(callback).not.toHaveBeenCalled();
    expect(mockSetMouseMode).toHaveBeenCalledWith('select');

    // the guard was released: the next request runs again
    mockGetDevice.mockResolvedValue({ device: makeDevice('fbm1', status.IDLE), isWorkareaMatched: true });
    await setupPreviewMode({ fromCanvas: true });
    expect(mockController.checkDevice).toHaveBeenCalledTimes(1);
  });

  test('a cancelled point gesture cannot start the camera after device checks', async () => {
    const device = makeDevice('fbm1', status.IDLE);
    const isCurrent = jest.fn().mockReturnValue(false);

    mockGetDevice.mockResolvedValue({ device, isWorkareaMatched: true });
    mockController.checkDevice.mockResolvedValue(true);

    await setupPreviewMode({ fromCanvas: true, isCurrent });
    expect(isCurrent).toHaveBeenCalledWith(device);
    expect(mockController.start).not.toHaveBeenCalled();

    await setupPreviewMode({ fromCanvas: true });
    expect(mockController.start).toHaveBeenCalledTimes(1);
  });

  test('a point cancelled during selection cannot reset the new tool or open a job notice', async () => {
    mockGetDevice.mockResolvedValue({ device: makeDevice('fbm1', status.RUNNING), isWorkareaMatched: true });
    answerNotice(0);

    await setupPreviewMode({ fromCanvas: true, isCurrent: () => false });
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockSetMouseMode).not.toHaveBeenCalled();
    mockPopUp.mockReset();
  });

  test('a failed device check releases setup for the next request', async () => {
    const device = makeDevice('fbm1', status.IDLE);
    const failure = new Error('check failed');

    mockGetDevice.mockResolvedValue({ device, isWorkareaMatched: true });
    mockController.checkDevice.mockRejectedValueOnce(failure);
    await setupPreviewMode();
    expect(mockHandlePreviewSetupError).toHaveBeenCalledWith(device, failure);
    await setupPreviewMode();
    expect(mockController.checkDevice).toHaveBeenCalledTimes(2);
  });

  test('setupPreviewMode without fromCanvas keeps its current behaviour', async () => {
    const device = makeDevice('fbm1', status.RUNNING);

    mockGetDevice.mockResolvedValue({ device, isWorkareaMatched: true });

    await setupPreviewMode();
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockController.checkDevice).toHaveBeenCalledWith(device);
  });
});

describe('test previewMode motion notice', () => {
  const MOTION_KEY = 'camera-preview-motion-acknowledged';
  const fbm2 = makeDevice('fbm2', status.IDLE);

  /** answer the motion notice: 0 Cancel, 1 Start Preview, null Esc */
  const answerMotion = (index: null | number, beforeAnswer?: () => void) => {
    mockPopUp.mockImplementationOnce((args) => {
      beforeAnswer?.();

      if (index === null) args.onClose();
      else args.buttons[index].onClick();
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    mockController.isPreviewMode = false;
    mockController.isStarting = false;
    mockController.isDrawing = false;
    mockGetLatestDeviceInfo.mockReturnValue(null);
    mockGetWideAngleCameraData.mockResolvedValue({ canPreview: false, hasWideAngleCamera: false });
    mockController.checkDevice.mockResolvedValue(false);
    mockGetDevice.mockResolvedValue({ device: fbm2, isWorkareaMatched: true });
    mockGetSelectedDevice.mockReturnValue(fbm2);
  });

  test('an unseen immediate machine shows the notice and starts only after Start', async () => {
    answerMotion(1, () => expect(mockController.checkDevice).not.toHaveBeenCalled());

    expect(await handlePreviewClick()).toBe(false);
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const { buttons, caption, message } = mockPopUp.mock.calls[0][0];

    expect(caption).toBe('Camera Preview');
    expect(message).toBe(
      'Starting Camera Preview on My Machine will move the laser head to prepare for a photo. Keep your hands clear of the work area.',
    );
    expect(buttons.map(({ label }) => label)).toEqual(['Cancel', 'Start Preview']);
    expect(buttons[0]).toMatchObject({ autoFocus: true, isDismiss: true });
    expect(buttons[1]).toMatchObject({ type: 'primary' });
    expect(storage.get(MOTION_KEY)).toEqual({ 'uuid-fbm2': true });
    expect(mockGetDevice).toHaveBeenCalledTimes(2);
    expect(mockController.checkDevice).toHaveBeenCalledTimes(1);
  });

  test('a machine accepted before skips the notice', async () => {
    storage.set(MOTION_KEY, { 'uuid-fbm2': true });

    expect(await handlePreviewClick()).toBe(false);
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockController.checkDevice).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['Cancel', 0],
    ['Esc', null],
  ])('%s writes nothing and starts nothing', async (_, index) => {
    useCameraPreviewStore.setState({ pendingPreviewMode: undefined });
    answerMotion(index);

    expect(await handlePreviewClick()).toBe(false);
    expect(storage.get(MOTION_KEY)).toBeUndefined();
    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockController.checkDevice).not.toHaveBeenCalled();
    expect(mockSetMouseMode).not.toHaveBeenCalled();
  });

  test('further clicks while the notice is open do nothing; setup runs once', async () => {
    let answer: () => void = () => {};

    mockPopUp.mockImplementationOnce((args) => {
      answer = () => args.buttons[1].onClick();
    });

    const first = handlePreviewClick();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(await handlePreviewClick()).toBe(false);
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    answer();
    expect(await first).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockController.checkDevice).toHaveBeenCalledTimes(1);
  });

  test('Start does nothing when the selected machine changed meanwhile', async () => {
    answerMotion(1, () => mockGetSelectedDevice.mockReturnValue(makeDevice('fbb2', status.IDLE)));

    expect(await handlePreviewClick()).toBe(false);
    expect(storage.get(MOTION_KEY)).toBeUndefined();
    expect(mockController.checkDevice).not.toHaveBeenCalled();
  });

  test('a job started while the notice was open shows the job notice instead', async () => {
    answerMotion(1, () => mockGetLatestDeviceInfo.mockReturnValue({ ...fbm2, st_id: status.RUNNING }));
    answerNotice(0);

    expect(await handlePreviewClick()).toBe(false);
    expect(mockPopUp).toHaveBeenCalledTimes(2);
    expect(mockPopUp.mock.calls[1][0].message).toBe('Camera Preview is unavailable while a job is running or paused.');
    expect(mockController.checkDevice).not.toHaveBeenCalled();
  });

  test('a running machine shows only the job notice', async () => {
    mockGetDevice.mockResolvedValue({ device: makeDevice('fbm2', status.RUNNING), isWorkareaMatched: true });
    answerNotice(0);

    expect(await handlePreviewClick()).toBe(false);
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp.mock.calls[0][0].message).toBe('Camera Preview is unavailable while a job is running or paused.');
  });

  test('a region-first machine never shows it', async () => {
    mockGetDevice.mockResolvedValue({ device: makeDevice('fbm1', status.IDLE), isWorkareaMatched: true });

    expect(await handlePreviewClick()).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockSetMouseMode).toHaveBeenCalledWith('pre_preview');
  });
});
