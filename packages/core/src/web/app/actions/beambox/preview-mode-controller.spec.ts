const mockSetup = jest.fn();
const mockEnd = jest.fn();
const mockCapture = jest.fn();
const mockSwitch = jest.fn();
const mockSelect = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: jest.fn() }));
jest.mock('@core/app/actions/beambox/export/showFirmwareTooOldAlert', () => ({}));
jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({
  clearBoundary: jest.fn(),
  end: jest.fn(),
  start: jest.fn(),
}));
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/helpers/check-device-status', () => jest.fn());
jest.mock('@core/helpers/device/checkOldFirmware', () => jest.fn());
jest.mock('@core/helpers/device-master', () => ({
  disconnectCamera: jest.fn(),
  select: () => mockSelect(),
  setDeviceControlDefaultCloseListener: jest.fn(),
  setDeviceControlReconnectOnClose: jest.fn(),
}));
jest.mock('@core/helpers/error-report/consent', () => ({ withErrorReportConsent: jest.fn() }));
jest.mock('@core/helpers/version-checker', () => jest.fn());
jest.mock('../camera/preview-helper/AdorPreviewManager', () => jest.fn());
jest.mock('../camera/preview-helper/Bb2Hx2PreviewManager', () => jest.fn());
jest.mock('../camera/preview-helper/Beamo2PreviewManager', () => jest.fn());
jest.mock('../camera/preview-helper/BeamPreviewManager', () =>
  jest.fn(() => ({
    end: mockEnd,
    preview: mockCapture,
    previewFullWorkarea: mockCapture,
    previewRegion: mockCapture,
    setup: mockSetup,
    supportedPreviewModes: [1],
    switchPreviewMode: mockSwitch,
  })),
);
jest.mock('../camera/preview-helper/handlePreviewSetupError', () => ({}));
jest.mock('../camera/preview-helper/PromarkPreviewManager', () => jest.fn());

import drawer from '@core/app/actions/beambox/preview-mode-background-drawer';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import controller from './preview-mode-controller';

const device = { model: 'fbm1', uuid: 'first' } as IDeviceInfo;

beforeEach(() => {
  jest.clearAllMocks();
  mockSelect.mockResolvedValue({ success: true });
  mockSetup.mockResolvedValue(true);
});

afterEach(async () => {
  await controller.end();
});

it('propagates a setup error after releasing the manager and allows the next preview', async () => {
  const failure = new Error('camera unavailable');

  mockSetup.mockRejectedValueOnce(failure);
  await expect(controller.start(device)).rejects.toBe(failure);
  expect(mockEnd).toHaveBeenCalledTimes(1);
  expect(controller.isStarting).toBe(false);
  expect(controller.previewManager).toBeNull();
  await controller.start(device);
  expect(controller.isPreviewMode).toBe(true);
});

it('releases the starting flag when device selection rejects', async () => {
  const failure = new Error('selection cancelled');

  mockSelect.mockRejectedValueOnce(failure);
  await expect(controller.start(device)).rejects.toBe(failure);
  expect(controller.isStarting).toBe(false);
  expect(controller.startPromise).toBeNull();
  expect(mockSetup).not.toHaveBeenCalled();
});

it('ending during setup never publishes a late preview or tears down twice', async () => {
  let finish!: (success: boolean) => void;
  const ready = new Promise<boolean>((resolve) => {
    finish = resolve;
  });

  mockSetup.mockReturnValueOnce(ready);

  const start = controller.start(device);

  await Promise.resolve();
  expect(mockSetup).toHaveBeenCalledTimes(1);

  const stop = controller.end();

  finish(true);
  await Promise.all([start, stop]);
  expect(drawer.start).not.toHaveBeenCalled();
  expect(controller.isPreviewMode).toBe(false);
  expect(mockEnd).toHaveBeenCalledTimes(1);
});

it.each([
  ['point', () => controller.preview(1, 1)],
  ['region', () => controller.previewRegion(1, 1, 2, 2)],
  ['full area', () => controller.previewFullWorkarea()],
] as const)('ignores a late %s failure after a new session starts', async (_, capture) => {
  let reject!: (error: Error) => void;

  mockCapture.mockReturnValueOnce(
    new Promise((_, fail) => {
      reject = fail;
    }),
  );
  await controller.start(device);

  const pending = capture();

  await controller.end();
  await controller.start(device);
  reject(new Error('previous session'));
  await expect(pending).resolves.toBe(false);
  expect(controller.isPreviewMode).toBe(true);
  expect(mockEnd).toHaveBeenCalledTimes(1);
});

it('releases a cancelled capture so the user can try again', async () => {
  mockCapture.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await controller.start(device);
  await expect(controller.preview(1, 1)).resolves.toBe(false);
  expect(controller.isDrawing).toBe(false);
  await expect(controller.preview(1, 1)).resolves.toBe(true);
});

it('ignores a mode switch that finishes after stopping preview', async () => {
  let finish!: (mode: number) => void;

  mockSwitch.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  await controller.start(device);

  const pending = controller.switchPreviewMode(1);

  await controller.end();
  finish(1);
  await expect(pending).resolves.toBeUndefined();
});
