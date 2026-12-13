const mockSelect = jest.fn();
const mockConnectCamera = jest.fn();
const mockDisconnectCamera = jest.fn();
const mockKick = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  connectCamera: (...args: any[]) => mockConnectCamera(...args),
  currentControlMode: '',
  disconnectCamera: (...args: any[]) => mockDisconnectCamera(...args),
  kick: (...args: any[]) => mockKick(...args),
  select: (...args: any[]) => mockSelect(...args),
}));

const mockHandlePreviewSetupError = jest.fn();

jest.mock(
  './handlePreviewSetupError',
  () =>
    (...args: any[]) =>
      mockHandlePreviewSetupError(...args),
);
jest.mock('./callWithRetry', () => (fn: () => unknown) => fn());
jest.mock('./FisheyePreviewManagerV4', () => jest.fn());
jest.mock('./DoorChecker', () => jest.fn().mockImplementation(() => ({ destroy: jest.fn() })));

const mockGetCameraCanvasUrl = jest.fn();
const mockSetCanvasUrl = jest.fn();

jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({
  getCameraCanvasUrl: () => mockGetCameraCanvasUrl(),
  isClean: () => false,
  setCanvasUrl: (...args: unknown[]) => mockSetCanvasUrl(...args),
}));
jest.mock('@core/app/svgedit/canvasBackground', () => ({ clearBackgroundImage: jest.fn(), setMaskImage: jest.fn() }));
jest.mock('@core/helpers/device/camera/cameraExposure', () => ({ setExposure: jest.fn() }));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { closeMessage: jest.fn(), openMessage: jest.fn() },
  MessageLevel: { LOADING: 'loading' },
}));
jest.mock('@core/app/actions/alert-caller', () => ({}));
jest.mock('@core/helpers/api/alert-config', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({}));

import MessageCaller from '@core/app/actions/message-caller';
import { PreviewMode } from '@core/app/constants/cameraConstants';
import { clearBackgroundImage } from '@core/app/svgedit/canvasBackground';

import Beamo2PreviewManager from './Beamo2PreviewManager';

const device = { model: 'fbm2', name: 'beamo II', serial: 'S' } as any;

describe('Beamo2PreviewManager setup failure', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSelect.mockResolvedValue({ success: true });
    // e.g. RESOURCE_BUSY: another computer's auto preview took `task raw` first
    mockConnectCamera.mockRejectedValue(new Error('RESOURCE_BUSY'));
  });

  test('a silent (background) capture never kicks the client that holds the machine', async () => {
    expect(await new Beamo2PreviewManager(device).setup({ silent: true })).toBe(false);
    expect(mockDisconnectCamera).toHaveBeenCalled();
    expect(mockKick).not.toHaveBeenCalled();
    expect(mockHandlePreviewSetupError).not.toHaveBeenCalled();
  });

  test('a user-started preview still releases the machine with kick', async () => {
    expect(await new Beamo2PreviewManager(device).setup()).toBe(false);
    expect(mockKick).toHaveBeenCalledTimes(1);
    expect(mockHandlePreviewSetupError).toHaveBeenCalled();
  });
});

describe('Beamo2PreviewManager switching to region', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('a rejected mask closes the switching message and leaves the full photo intact', async () => {
    mockGetCameraCanvasUrl.mockRejectedValueOnce(new Error('mask failed'));

    const manager = new Beamo2PreviewManager(device);

    await expect(manager.switchPreviewMode(PreviewMode.REGION)).rejects.toThrow('mask failed');
    expect(manager.previewMode).toBe(PreviewMode.FULL_AREA);
    expect(MessageCaller.closeMessage).toHaveBeenCalled();
    expect(clearBackgroundImage).not.toHaveBeenCalled();
    expect(mockSetCanvasUrl).not.toHaveBeenCalled();
  });

  test('persists the merged photo to the canvas that subsequent tiles will use', async () => {
    mockGetCameraCanvasUrl.mockResolvedValueOnce('blob:merged');

    const manager = new Beamo2PreviewManager(device);

    await expect(manager.switchPreviewMode(PreviewMode.REGION)).resolves.toBe(PreviewMode.REGION);
    expect(mockSetCanvasUrl).toHaveBeenCalledWith('blob:merged', { loadToCanvas: true });
  });
});
