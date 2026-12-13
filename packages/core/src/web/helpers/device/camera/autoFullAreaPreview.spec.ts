import { CanvasMode } from '@core/app/constants/canvasMode';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import type { BackgroundContext } from '@core/helpers/device/background/types';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockSetup = jest.fn();
const mockPreviewFullWorkarea = jest.fn();
const mockEnd = jest.fn();
const mockCancel = jest.fn();

jest.mock('@core/app/actions/camera/preview-helper/Beamo2PreviewManager', () =>
  jest.fn().mockImplementation(() => ({
    cancel: (...args) => mockCancel(...args),
    end: (...args) => mockEnd(...args),
    previewFullWorkarea: (...args) => mockPreviewFullWorkarea(...args),
    setup: (...args) => mockSetup(...args),
  })),
);

const mockDrawFullWorkarea = jest.fn(async (_url: string, _opts: { capturedAt: number }) => true);

jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({
  drawFullWorkarea: (...args: Parameters<typeof mockDrawFullWorkarea>) => mockDrawFullWorkarea(...args),
}));

const mockGetWideAngleCameraData = jest.fn();

jest.mock('@core/app/actions/camera/preview-helper/getWideAngleCameraData', () => ({
  getWideAngleCameraData: (...args) => mockGetWideAngleCameraData(...args),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args) => mockOpenMessage(...args) },
  MessageLevel: { SUCCESS: 'success' },
}));

const mockCanvas = { mouseMode: 'select' };

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: { getState: () => mockCanvas },
}));

const mockIsCurrent = jest.fn();
const mockRegister = jest.fn();

jest.mock('@core/helpers/device/background', () => ({
  isCurrent: (...args) => mockIsCurrent(...args),
  refresh: jest.fn(),
  register: (...args) => mockRegister(...args),
}));

const mockCanTouchMachine = jest.fn();

jest.mock(
  '@core/helpers/device/background/canTouchMachine',
  () =>
    (...args) =>
      mockCanTouchMachine(...args),
);

const mockGetDoorOpen = jest.fn();
const mockDisconnectCamera = jest.fn();
const mockConnectCamera = jest.fn();
const mockSetCamera = jest.fn();
const mockSetFisheyeParam = jest.fn();
const mockSetPoseCheck = jest.fn();
const mockSetFisheyeObjectHeight = jest.fn();
const mockTakeOnePicture = jest.fn();
const mockDeviceMaster = { currentControlMode: '' as null | string };

jest.mock('@core/helpers/device-master', () => ({
  connectCamera: (...args) => mockConnectCamera(...args),
  get currentControlMode() {
    return mockDeviceMaster.currentControlMode;
  },
  disconnectCamera: (...args) => mockDisconnectCamera(...args),
  getDoorOpen: (...args) => mockGetDoorOpen(...args),
  setCamera: (...args) => mockSetCamera(...args),
  setFisheyeObjectHeight: (...args) => mockSetFisheyeObjectHeight(...args),
  setFisheyeParam: (...args) => mockSetFisheyeParam(...args),
  setPoseCheck: (...args) => mockSetPoseCheck(...args),
  takeOnePicture: (...args) => mockTakeOnePicture(...args),
}));

import autoFullAreaPreview, { pickPhoto, registerAutoFullAreaPreview } from './autoFullAreaPreview';

const fbm2 = { model: 'fbm2' } as IDeviceInfo;
const fhx2rf = { model: 'fhx2rf' } as IDeviceInfo;
const door = (isOpen: boolean) => mockGetDoorOpen.mockResolvedValue({ value: isOpen ? '1' : '0' });
const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);

describe('autoFullAreaPreview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    useGlobalPreferenceStore.getState().set('auto-full-area-preview', true);
    useDocumentStore.getState().set('enable-job-origin', false);
    mockCanvas.mouseMode = 'select';
    mockDeviceMaster.currentControlMode = '';
    mockIsCurrent.mockReturnValue(true);
    mockCanTouchMachine.mockResolvedValue(true);
    mockSetup.mockResolvedValue(true);
    mockPreviewFullWorkarea.mockResolvedValue(true);
  });

  afterEach(() => {
    autoFullAreaPreview.stop();
    jest.useRealTimers();
  });

  test('registerAutoFullAreaPreview registers the task', () => {
    registerAutoFullAreaPreview();
    expect(mockRegister).toHaveBeenCalledWith(autoFullAreaPreview);
  });

  describe('isEnabled', () => {
    const ctx: BackgroundContext = { device: fbm2, mode: CanvasMode.Draw, tabFocused: true, workarea: 'fbm2' };

    test('on in Draw mode with a matching workarea', () => {
      expect(autoFullAreaPreview.isEnabled(ctx)).toBe(true);
    });

    test('off for each failing requirement', () => {
      expect(autoFullAreaPreview.isEnabled({ ...ctx, mode: CanvasMode.PathPreview })).toBe(false);
      expect(autoFullAreaPreview.isEnabled({ ...ctx, workarea: 'fbb2' })).toBe(false);
      useDocumentStore.getState().set('enable-job-origin', true);
      expect(autoFullAreaPreview.isEnabled(ctx)).toBe(false);
      useDocumentStore.getState().set('enable-job-origin', false);
      useGlobalPreferenceStore.getState().set('auto-full-area-preview', false);
      expect(autoFullAreaPreview.isEnabled(ctx)).toBe(false);
    });
  });

  describe('fbm2 door cycle', () => {
    // Ticks every 500 ms: open seen from t = 500, close seen at t = 500 + openMs + 500, capture 1000 ms later
    const cycle = async (openMs: number, afterMs: number) => {
      autoFullAreaPreview.start(fbm2);
      door(true);
      await wait(500 + openMs);
      door(false);
      await wait(afterMs);
    };

    test('captures 1 s after a close that followed a 2 s open', async () => {
      await cycle(2000, 500);
      expect(mockSetup).not.toHaveBeenCalled();
      await wait(1000);
      expect(mockSetup).toHaveBeenCalledWith({ messagePrefix: i18n.lang.message.auto_preview.prefix, silent: true });
      expect(mockPreviewFullWorkarea).toHaveBeenCalledTimes(1);
      expect(mockEnd).toHaveBeenCalledTimes(1);
      expect(autoFullAreaPreview.isBusy()).toBe(false);
    });

    test('ignores a short open', async () => {
      await cycle(1000, 3000);
      expect(mockSetup).not.toHaveBeenCalled();
    });

    test('reopening during the close delay disarms', async () => {
      await cycle(2000, 500);
      door(true);
      await wait(500);
      door(false);
      await wait(3000);
      expect(mockSetup).not.toHaveBeenCalled();
    });

    test('skips ticks while not current, in a sub-task or without a control socket', async () => {
      mockIsCurrent.mockReturnValue(false);
      await cycle(2000, 2000);
      mockIsCurrent.mockReturnValue(true);
      mockDeviceMaster.currentControlMode = 'raw';
      await wait(2000);
      mockDeviceMaster.currentControlMode = null;
      await wait(2000);
      expect(mockGetDoorOpen).not.toHaveBeenCalled();
    });

    test('logs a run of poll failures once, then the recovery', async () => {
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
      const logged = (text: string) => logSpy.mock.calls.filter(([, msg]) => String(msg).startsWith(text)).length;

      autoFullAreaPreview.start(fbm2);
      mockGetDoorOpen.mockRejectedValue(new Error('error:2'));
      await wait(2000);
      door(false);
      await wait(500);
      expect(logged('getDoorOpen failed')).toBe(1);
      expect(logSpy).toHaveBeenCalledWith('[autoFullAreaPreview]', 'getDoorOpen recovered after 4 failures');
      logSpy.mockRestore();
    });

    test('skips the capture when the machine is not free', async () => {
      mockCanTouchMachine.mockResolvedValue(false);
      await cycle(2000, 1500);
      expect(mockCanTouchMachine).toHaveBeenCalledTimes(1);
      expect(mockSetup).not.toHaveBeenCalled();
    });

    test('skips the capture in preview mouse mode', async () => {
      mockCanvas.mouseMode = 'pre_preview';
      await cycle(2000, 1500);
      expect(mockSetup).not.toHaveBeenCalled();
    });

    test('setup that failed with an error (already ended) only releases the camera', async () => {
      mockSetup.mockResolvedValue(false);
      await cycle(2000, 1500);
      expect(mockPreviewFullWorkarea).not.toHaveBeenCalled();
      expect(mockEnd).not.toHaveBeenCalled();
      expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
    });

    test('setup that stopped on an open door (still raw) ends the manager', async () => {
      mockSetup.mockImplementation(async () => {
        mockDeviceMaster.currentControlMode = 'raw';

        return false;
      });
      await cycle(2000, 1500);
      expect(mockPreviewFullWorkarea).not.toHaveBeenCalled();
      expect(mockEnd).toHaveBeenCalledTimes(1);
    });

    test('kicked mid-capture: no end(), camera disconnected', async () => {
      mockPreviewFullWorkarea.mockImplementation(async () => {
        mockDeviceMaster.currentControlMode = null;
        throw new Error('KICKED');
      });
      await cycle(2000, 1500);
      expect(mockEnd).not.toHaveBeenCalled();
      expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
    });

    test('abort during the pre-flight starts nothing', async () => {
      let finishPreflight: (ok: boolean) => void = () => {};

      mockCanTouchMachine.mockReturnValue(new Promise((resolve) => (finishPreflight = resolve)));
      await cycle(2000, 1500);
      expect(autoFullAreaPreview.isBusy()).toBe(true);

      const aborting = autoFullAreaPreview.abort();

      finishPreflight(true);
      await aborting;
      expect(mockSetup).not.toHaveBeenCalled();
      expect(mockEnd).not.toHaveBeenCalled();
      expect(autoFullAreaPreview.isBusy()).toBe(false);
    });

    test('abort during setup skips the photo and ends', async () => {
      let finishSetup: (ok: boolean) => void = () => {};

      mockSetup.mockReturnValue(new Promise((resolve) => (finishSetup = resolve)));
      await cycle(2000, 1500);
      expect(autoFullAreaPreview.isBusy()).toBe(true);

      // fbm2 does not poll the door during its capture: a poll beside the (queued) setup commands is useless
      const pollsBefore = mockGetDoorOpen.mock.calls.length;

      await wait(2000);
      expect(mockGetDoorOpen).toHaveBeenCalledTimes(pollsBefore);

      const aborting = autoFullAreaPreview.abort();

      finishSetup(true);
      await aborting;
      expect(mockPreviewFullWorkarea).not.toHaveBeenCalled();
      expect(mockEnd).toHaveBeenCalledTimes(1);
      expect(autoFullAreaPreview.isBusy()).toBe(false);
    });

    test('abort during the photo cancels the manager, then ends', async () => {
      let finishPhoto: (ok: boolean) => void = () => {};

      mockPreviewFullWorkarea.mockReturnValue(new Promise((resolve) => (finishPhoto = resolve)));
      await cycle(2000, 1500);

      const aborting = autoFullAreaPreview.abort();

      expect(mockCancel).toHaveBeenCalledTimes(1);
      expect(mockEnd).not.toHaveBeenCalled();
      finishPhoto(false);
      await aborting;
      expect(mockEnd).toHaveBeenCalledTimes(1);
      expect(autoFullAreaPreview.isBusy()).toBe(false);
    });
  });

  test('pickPhoto: newest pose-OK photo finished while the door still read open, else none', () => {
    const photos = [
      { finishedAt: 1000, poseOk: true, url: 'u1000' },
      { finishedAt: 2000, poseOk: true, url: 'u2000' },
      { finishedAt: 3000, poseOk: false, url: 'u3000' }, // lid on its way down
      { finishedAt: 3500, poseOk: true, url: 'u3500' }, // in flight at the close
    ];

    expect(pickPhoto(photos, 3200)?.url).toBe('u2000');
    expect(pickPhoto(photos, 3600)?.url).toBe('u3500');
    expect(pickPhoto(photos, 1500)?.url).toBe('u1000');
    expect(pickPhoto(photos, 500)).toBeUndefined();
    // every photo rejected: nothing, never a best effort
    expect(
      pickPhoto(
        photos.map((p) => ({ ...p, poseOk: false })),
        4000,
      ),
    ).toBeUndefined();
    expect(pickPhoto([], 2500)).toBeUndefined();
  });

  describe('fbb2/fhx2rf open-lid loop', () => {
    let shots = 0;

    beforeEach(() => {
      shots = 0;
      global.URL.createObjectURL = jest.fn(() => `url${(shots += 1)}`);
      global.URL.revokeObjectURL = jest.fn();
      mockGetWideAngleCameraData.mockResolvedValue({ hasWideAngleCamera: true, parameters: { k: [], offset: [1, 2] } });
      mockSetCamera.mockResolvedValue(true);
      mockSetPoseCheck.mockResolvedValue(true);
      // each photo takes 500 ms, lid at its stop
      mockTakeOnePicture.mockImplementation(() =>
        sleepFake(500).then(() => ({ imgBlob: 'blob', pose: { left: 2, ok: true, right: -2 } })),
      );
    });

    const sleepFake = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    test('a poll answered after stop/start is dropped, not read as the new machine', async () => {
      let answer!: (res: { value: string }) => void;

      mockGetDoorOpen.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
      autoFullAreaPreview.start(fhx2rf);
      // tick 500: poll for machine A in flight
      await wait(500);
      door(false);
      autoFullAreaPreview.start({ model: 'fhx2rf', serial: 'B' } as IDeviceInfo);
      answer({ value: '1' });
      await wait(1000);

      expect(mockGetWideAngleCameraData).not.toHaveBeenCalled();
    });

    test('fast close: the photo in flight at the close is never drawn', async () => {
      autoFullAreaPreview.start(fhx2rf);
      door(true);
      // tick 500: open, loop starts; photo 1 done ~1000; photo 2 starts ~1200
      await wait(1300);
      door(false);
      // tick 1500: closed; photo 2 finishes ~1700, after the last open poll
      await wait(1500);

      expect(mockDrawFullWorkarea).toHaveBeenCalledTimes(1);
      expect(mockDrawFullWorkarea.mock.calls[0][0]).toBe('url1');
    });

    test('shoots while open without raw mode, draws the newest pose-OK photo at close', async () => {
      let shot = 0;

      // the lid starts down after photo 5: later photos are rejected by fluxghost (only the last 4 are kept)
      mockTakeOnePicture.mockImplementation(() =>
        sleepFake(500).then(() => ({ imgBlob: 'blob', pose: { ok: (shot += 1) <= 5 } })),
      );
      autoFullAreaPreview.start(fhx2rf);
      door(true);
      await wait(5000);
      expect(mockSetCamera).toHaveBeenCalledWith(1);
      expect(mockSetFisheyeParam).toHaveBeenCalledWith(expect.objectContaining({ offset: undefined }));
      expect(mockSetFisheyeObjectHeight).toHaveBeenCalledWith(0);
      expect(mockSetPoseCheck).toHaveBeenCalledWith(true);
      expect(mockOpenMessage).not.toHaveBeenCalled();

      door(false);
      await wait(1500);

      const drawn = mockDrawFullWorkarea.mock.calls[0][0];

      expect(mockDrawFullWorkarea).toHaveBeenCalledTimes(1);
      expect(drawn).toBe('url5');
      expect(URL.revokeObjectURL).not.toHaveBeenCalledWith(drawn);
      expect(mockOpenMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          content: i18n.lang.message.auto_preview.prefix + i18n.lang.message.preview.succeeded,
        }),
      );
      expect(mockDisconnectCamera).toHaveBeenCalled();
      expect(autoFullAreaPreview.isBusy()).toBe(false);
    });

    test('a rejected photo decode releases the background task without a success toast', async () => {
      mockDrawFullWorkarea.mockImplementationOnce(async () => {
        throw new Error('bad image');
      });
      autoFullAreaPreview.start(fhx2rf);
      door(true);
      await wait(1300);
      door(false);
      await wait(1500);
      expect(mockDrawFullWorkarea).toHaveBeenCalledTimes(1);
      expect(mockOpenMessage).not.toHaveBeenCalled();
      expect(autoFullAreaPreview.isBusy()).toBe(false);
    });

    test('no pose-OK photo: nothing is drawn, no toast', async () => {
      mockTakeOnePicture.mockImplementation(() =>
        sleepFake(500).then(() => ({ imgBlob: 'blob', pose: { ok: false } })),
      );
      autoFullAreaPreview.start(fhx2rf);
      door(true);
      await wait(3000);
      door(false);
      await wait(1500);
      expect(mockDrawFullWorkarea).not.toHaveBeenCalled();
      expect(mockOpenMessage).not.toHaveBeenCalled();
      expect(URL.revokeObjectURL).toHaveBeenCalledTimes(shots);
      expect(mockDisconnectCamera).toHaveBeenCalled();
    });

    test('pose check unavailable: the loop ends before any photo', async () => {
      mockSetPoseCheck.mockResolvedValue(false);
      autoFullAreaPreview.start(fhx2rf);
      door(true);
      await wait(3000);
      door(false);
      await wait(1500);
      expect(mockTakeOnePicture).not.toHaveBeenCalled();
      expect(mockDrawFullWorkarea).not.toHaveBeenCalled();
      expect(mockDisconnectCamera).toHaveBeenCalled();
    });

    test('without wide-angle calibration it does nothing', async () => {
      mockGetWideAngleCameraData.mockResolvedValue({ hasWideAngleCamera: true });
      autoFullAreaPreview.start(fhx2rf);
      door(true);
      await wait(2000);
      door(false);
      await wait(1500);
      expect(mockConnectCamera).not.toHaveBeenCalled();
      expect(mockDrawFullWorkarea).not.toHaveBeenCalled();
    });

    test('abort while open draws nothing and revokes every photo', async () => {
      autoFullAreaPreview.start(fhx2rf);
      door(true);
      await wait(3000);
      expect(autoFullAreaPreview.isBusy()).toBe(true);

      const aborting = autoFullAreaPreview.abort();

      await wait(1000);
      await aborting;
      expect(mockDrawFullWorkarea).not.toHaveBeenCalled();
      expect(URL.revokeObjectURL).toHaveBeenCalledTimes(shots);
    });
  });
});
