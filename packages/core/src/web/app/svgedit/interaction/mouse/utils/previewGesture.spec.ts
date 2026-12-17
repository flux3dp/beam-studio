import { usePreparingJob } from '@core/app/actions/beambox/export/GoButton/preparingJob';
import controller from '@core/app/actions/beambox/preview-mode-controller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import tutorial from '@core/app/components/tutorials/tutorialController';
import { PreviewMode } from '@core/app/constants/cameraConstants';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { setCameraPreviewState, useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import type { CanvasMouseMode } from '@core/app/stores/canvas/canvasStore';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { setupPreviewMode } from '@core/helpers/device/camera/previewMode';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { PreviewManager } from '@core/interfaces/PreviewManager';

import { isPreviewBusy, previewGesture } from './previewGesture';

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({
  end: jest.fn(),
  preview: jest.fn(),
  previewRegion: jest.fn(),
}));
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({ getSelectedDevice: jest.fn() }));
jest.mock('@core/app/components/tutorials/tutorialController', () => ({
  getNextStepRequirement: jest.fn(),
  handleNextStep: jest.fn(),
}));
jest.mock('@core/app/constants/tutorial-constants', () => ({ PREVIEW_PLATFORM: 'PREVIEW_PLATFORM' }));
jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({
  getMouseMode: () => useCanvasStore.getState().mouseMode,
  setMouseMode: (mouseMode: CanvasMouseMode) => useCanvasStore.setState({ mouseMode }),
}));
jest.mock('@core/helpers/device/camera/previewMode', () => ({ setupPreviewMode: jest.fn() }));

const device = { uuid: 'hexa' } as IDeviceInfo;
const point = (x = 10, y = 20) => previewGesture(x, y, x, y);
const currentRequest = () => useCameraPreviewStore.getState().pointPreview;

const waitForShot = () => {
  let finish: (success: boolean) => void;
  const shot = new Promise<boolean>((resolve) => {
    finish = resolve;
  });

  jest.mocked(controller.preview).mockReturnValueOnce(shot);

  return (success = true) => finish(success);
};

beforeEach(() => {
  jest.resetAllMocks();
  usePreparingJob.setState(false);
  useCanvasStore.setState({ mode: CanvasMode.Draw, mouseMode: 'preview' });
  setCameraPreviewState({ isPreviewMode: true, pointPreview: undefined, previewMode: PreviewMode.REGION });
  controller.currentDevice = device;
  controller.isPreviewMode = true;
  controller.isDrawing = false;
  controller.previewManager = { previewMode: PreviewMode.REGION } as PreviewManager;
  jest.mocked(controller.preview).mockResolvedValue(true);
  jest.mocked(TopBarController.getSelectedDevice).mockReturnValue(device);
  jest.mocked(setupPreviewMode).mockImplementation(async (opts) => opts?.callback?.());
});

it('sets up once for three deliberate clicks and stops on Escape returning to Select', async () => {
  setMouseMode('pre_preview');
  await point();
  expect(setupPreviewMode).toHaveBeenCalledWith({
    callback: expect.any(Function),
    fromCanvas: true,
    isCurrent: expect.any(Function),
  });
  expect(getMouseMode()).toBe('preview');
  expect(currentRequest()?.ready).toBe(true);
  await point(50, 80);
  await point(40, 30);
  setMouseMode('select');
  await point(70, 20);

  expect(currentRequest()).toBeUndefined();
  expect(setupPreviewMode).toHaveBeenCalledTimes(1);
  expect(jest.mocked(controller.preview).mock.calls).toEqual([
    [10, 20, { last: true }],
    [50, 80, { last: true }],
    [40, 30, { last: true }],
  ]);
});

it('accepts precise region shots and leaves full-area capture to its own command', async () => {
  controller.previewManager = { previewMode: PreviewMode.PRECISE_REGION } as PreviewManager;
  await point();
  expect(currentRequest()?.ready).toBe(true);
  setCameraPreviewState({ previewMode: PreviewMode.FULL_AREA });
  expect(getMouseMode()).toBe('select');
  controller.previewManager = { previewMode: PreviewMode.FULL_AREA } as PreviewManager;
  setMouseMode('preview');
  await point();
  expect(controller.preview).toHaveBeenCalledTimes(1);
  expect(getMouseMode()).toBe('select');
});

it('does not queue clicks during setup or capture', async () => {
  setMouseMode('pre_preview');

  const finish = waitForShot();
  const first = point();

  expect(isPreviewBusy()).toBe(true);
  await point(30, 40);
  expect(setupPreviewMode).toHaveBeenCalledTimes(1);
  expect(controller.preview).toHaveBeenCalledTimes(1);
  await point(60, 20);
  await previewGesture(10, 10, 300, 300);
  finish();
  await first;
  expect(controller.preview).toHaveBeenCalledTimes(1);
  expect(controller.previewRegion).not.toHaveBeenCalled();
  expect(isPreviewBusy()).toBe(false);
});

it.each(['select', 'rect'] as const)('keeps the %s tool when a late success arrives', async (tool) => {
  const finish = waitForShot();
  const shot = point();

  setMouseMode(tool);
  finish();
  await shot;
  expect(getMouseMode()).toBe(tool);
  expect(currentRequest()).toBeUndefined();
});

it.each([
  [
    'change machine',
    () => eventEmitterFactory.createEventEmitter('top-bar').emit('SET_SELECTED_DEVICE', { uuid: 'b' }),
  ],
  ['end preview', () => setCameraPreviewState({ isPreviewMode: false })],
  ['open path preview', () => useCanvasStore.setState({ mode: CanvasMode.PathPreview })],
  ['prepare a job', () => usePreparingJob.setState(true)],
] as const)('disarms the tool on %s', async (_, leave) => {
  await point();
  leave();
  expect(getMouseMode()).toBe('select');
  expect(currentRequest()).toBeUndefined();
  await point();
  expect(controller.preview).toHaveBeenCalledTimes(1);
});

it('never sends a queued point after leaving during setup, even after reselecting the tool', async () => {
  setMouseMode('pre_preview');

  const first = point();

  setMouseMode('select');
  setMouseMode('pre_preview');
  await first;
  expect(controller.preview).not.toHaveBeenCalled();
  expect(getMouseMode()).toBe('pre_preview');
  expect(currentRequest()).toBeUndefined();
});

it('exits when setup is cancelled or blocked by an active job', async () => {
  setMouseMode('pre_preview');
  jest.mocked(setupPreviewMode).mockResolvedValueOnce(undefined);
  await point();
  expect(controller.preview).not.toHaveBeenCalled();
  expect(getMouseMode()).toBe('select');
  expect(currentRequest()).toBeUndefined();
});

it('will not preview an old camera after a selection change', async () => {
  jest.mocked(TopBarController.getSelectedDevice).mockReturnValue({ uuid: 'other' } as IDeviceInfo);
  await point();
  expect(controller.preview).not.toHaveBeenCalled();
  expect(getMouseMode()).toBe('select');
});

it('returns to Select after a failed shot and releases a stalled camera lock', async () => {
  jest.mocked(controller.preview).mockImplementationOnce(async () => {
    controller.isDrawing = true;

    return false;
  });
  await point();
  expect(controller.end).toHaveBeenCalledTimes(1);
  expect(getMouseMode()).toBe('select');
  expect(currentRequest()).toBeUndefined();
});

it('releases a failed capture after a tool switch without replacing the new tool', async () => {
  const finish = waitForShot();
  const shot = point();

  controller.isDrawing = true;
  setMouseMode('rect');
  finish(false);
  await shot;
  expect(controller.end).toHaveBeenCalledTimes(1);
  expect(getMouseMode()).toBe('rect');
});

it('uses the stoppable box flow once after a successful point', async () => {
  await point();
  await previewGesture(10, 20, 90, 130);
  expect(controller.previewRegion).toHaveBeenCalledWith(10, 20, 90, 130, {
    callback: expect.any(Function),
    stoppable: true,
  });
  expect(getMouseMode()).toBe('select');
  expect(currentRequest()).toBeUndefined();
});

it('keeps onboarding on its one-shot flow and advances it via the original callback', async () => {
  setMouseMode('pre_preview');
  jest.mocked(tutorial.getNextStepRequirement).mockReturnValue('PREVIEW_PLATFORM');
  await point();
  expect(getMouseMode()).toBe('select');
  expect(currentRequest()).toBeUndefined();
  jest.mocked(controller.preview).mock.calls[0][2]?.callback?.();
  expect(tutorial.handleNextStep).toHaveBeenCalledTimes(1);
});
