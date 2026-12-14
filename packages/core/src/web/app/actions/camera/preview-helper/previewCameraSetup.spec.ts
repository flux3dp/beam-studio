import deviceMaster from '@core/helpers/device-master';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import AdorPreviewManager from './AdorPreviewManager';
import Bb2Hx2PreviewManager from './Bb2Hx2PreviewManager';
import handlePreviewSetupError from './handlePreviewSetupError';

jest.mock('@core/helpers/device-master', () => ({
  connectCamera: jest.fn(),
  currentControlMode: '',
  currentDevice: {},
  disconnectCamera: jest.fn(),
  fetchFisheyeParams: async () => ({ v: 2 }),
  select: jest.fn(),
  setCamera: async () => true,
}));
jest.mock('@core/helpers/device/camera/previewMode', () => ({
  checkCameraOblique: async () => false,
  getSupportedPreviewModes: () => [],
}));
jest.mock('@core/app/actions/alert-caller', () => ({}));
jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({}));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { closeMessage: jest.fn(), openMessage: jest.fn() },
  MessageLevel: { LOADING: 'loading' },
}));
jest.mock('@core/app/svgedit/workarea', () => ({ model: 'ado1' }));
jest.mock('@core/helpers/api/alert-config', () => ({}));
jest.mock('./getWideAngleCameraData', () => ({
  getWideAngleCameraData: async () => ({ canPreview: true, hasWideAngleCamera: true, parameters: { v: 4 } }),
}));
jest.mock('./handlePreviewSetupError', () => jest.fn());

const mockSetup = jest.fn();

jest.mock('./FisheyePreviewManagerV1', () => jest.fn());
jest.mock('./FisheyePreviewManagerV2', () => jest.fn(() => ({ setupFisheyePreview: mockSetup })));
jest.mock('./FisheyePreviewManagerV4', () => jest.fn(() => ({ setupFisheyePreview: mockSetup })));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  Object.assign(deviceMaster.currentDevice!, { camera: null });
  (deviceMaster.connectCamera as jest.Mock).mockImplementation(async () => {
    const camera = {};

    Object.assign(deviceMaster.currentDevice!, { camera });

    return camera;
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe.each(['ado1', 'fbb2', 'fhx2rf'])('%s full-area setup', (model) => {
  const device = { model } as IDeviceInfo;
  const setup = () => (model === 'ado1' ? new AdorPreviewManager(device) : new Bb2Hx2PreviewManager(device)).setup();

  test('releases the open preview camera on a later setup error', async () => {
    const error = new Error('Camera WS closed');

    mockSetup.mockRejectedValueOnce(error);
    await expect(setup()).resolves.toBe(false);
    expect(handlePreviewSetupError).toHaveBeenCalledWith(device, error);
    expect(deviceMaster.disconnectCamera).toHaveBeenCalledTimes(1);
  });

  test('keeps a successful setup and leaves a replacement session alone', async () => {
    mockSetup.mockResolvedValueOnce(true).mockImplementationOnce(async () => {
      Object.assign(deviceMaster.currentDevice!, { camera: {} });

      return false;
    });
    await expect(setup()).resolves.toBe(true);
    await expect(setup()).resolves.toBe(false);
    expect(deviceMaster.disconnectCamera).not.toHaveBeenCalled();
  });
});

test.each(['ado1', 'fbb2', 'fhx2rf'])(
  '%s connect retries keep the first cause without starting raw cleanup',
  async (model) => {
    jest.useFakeTimers();
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    const device = { model } as IDeviceInfo;
    const first = new Error('Camera WS refused');

    (deviceMaster.connectCamera as jest.Mock).mockRejectedValueOnce(first).mockRejectedValue(new Error('timeout'));

    const pending = (model === 'ado1' ? new AdorPreviewManager(device) : new Bb2Hx2PreviewManager(device)).setup();

    await jest.advanceTimersByTimeAsync(2000);
    await expect(pending).resolves.toBe(false);
    expect(deviceMaster.connectCamera).toHaveBeenCalledTimes(3);
    expect(deviceMaster.select).not.toHaveBeenCalled();
    expect(handlePreviewSetupError).toHaveBeenCalledWith(
      device,
      expect.objectContaining({ cause: first, report: expect.objectContaining({ reason: 'connect', reconnects: 2 }) }),
    );
  },
);
