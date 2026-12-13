const mockConvert = jest.fn();
const mockGetFcode = jest.fn();
const mockRunTask = jest.fn();
const mockSimulate = jest.fn();

jest.mock('./localPathOptions', () => ({ prepareLocalPaths: (...args: unknown[]) => mockSimulate(...args) }));

jest.mock('./runTask', () => ({ runTask: (...args: unknown[]) => mockRunTask(...args) }));

const mockGetDevice = jest.fn();
const mockUploadFcode = jest.fn();
const mockCheckBlockedSerial = jest.fn();

jest.mock('@core/helpers/path-preview/draw-commands', () => ({
  DrawCommands: jest.fn(() => ({ createFrameBuffer: () => ({}), image: jest.fn(), useFrameBuffer: jest.fn() })),
}));
jest.mock('@core/helpers/path-preview/draw-commands/GcodePreview', () => ({
  GcodePreview: class {
    g0Time = 0.5;
    g1Time = 0.5;
    getSimTimeInfo = () => ({ a: 0, index: 0, next: [0, 0], position: [0, 0] });
  },
}));
jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args: unknown[]) =>
      mockGetDevice(...args),
);
jest.mock('@core/helpers/device/checkBlockedSerial', () => ({
  checkBlockedSerial: (...args: unknown[]) => mockCheckBlockedSerial(...args),
}));
jest.mock('@core/app/actions/beambox/export-funcs', () => ({
  gcodeToFcode: (...args: unknown[]) => mockConvert(...args),
  getFcode: () => mockGetFcode(),
  uploadFcode: (...args: unknown[]) => mockUploadFcode(...args),
}));
jest.mock('@core/app/actions/beambox/export-funcs-swiftray', () => ({ dpiTextMap: {} }));
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/components/common/ZoomBlock', () => () => null);

const mockTogglePathPreview = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: { getState: () => ({ togglePathPreview: mockTogglePathPreview }) },
}));

const mockShowUnavailableWorkareaAlert = jest.fn();

jest.mock('@core/app/actions/beambox/export/showUnavailableWorkareaAlert', () => ({
  showUnavailableWorkareaAlert: (...args: unknown[]) => mockShowUnavailableWorkareaAlert(...args),
}));

const mockShowFirmwareTooOldAlert = jest.fn();

jest.mock('@core/app/actions/beambox/export/showFirmwareTooOldAlert', () => ({
  showFirmwareTooOldAlert: (...args: unknown[]) => mockShowFirmwareTooOldAlert(...args),
}));
jest.mock('@core/app/svgedit/workarea', () => ({ maxY: 2100, model: 'fbb2', width: 3000 }));
jest.mock('@core/helpers/check-device-status', () => jest.fn());
jest.mock('@core/helpers/device-master', () => ({}));
jest.mock('@core/helpers/job-origin', () => jest.fn());
jest.mock('@core/helpers/device/get-rotary-ratio', () => jest.fn());
jest.mock('@core/helpers/addOn/rotary', () => ({ getSpinningAxis: jest.fn() }));
jest.mock('@core/helpers/variableText', () => ({}));

const mockMeetRequirement = jest.fn();

jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: mockMeetRequirement }));
jest.mock('@core/implementations/dialog', () => ({}));

import { waitFor } from '@testing-library/react';

import alertCaller from '@core/app/actions/alert-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { isCanvasSwitchLocked } from '@core/app/svgedit/canvases/canvasLock';
import { KerfError } from '@core/app/svgedit/kerf/error';

import PathPreview from './PathPreview';
import { PlayState } from './playState';

// The class's send flow, reached without mounting the WebGL canvas.
interface Internals {
  handleStartHere: () => Promise<void>;
  isTaskLoaded: boolean;
  simTimeMax: number;
  state: { playState: PlayState; sending: null; workspace: { simTime: number } };
}

const createPreview = (simTime: number, playState = PlayState.STOP): Internals => {
  const preview = new PathPreview({}) as unknown as Internals;

  preview.isTaskLoaded = true;
  preview.simTimeMax = 10.5;
  preview.state = { ...preview.state, playState, workspace: { ...preview.state.workspace, simTime } };

  return preview;
};

describe('PathPreview send to machine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockGetDevice.mockResolvedValue({ device: { model: 'fbb2', serial: 'S', version: '9.9.9' } });
    mockCheckBlockedSerial.mockResolvedValue(true);
    mockMeetRequirement.mockReturnValue(true);
  });

  it('does not open the machine selector at the end of the timeline', async () => {
    await createPreview(10.5).handleStartHere();
    await createPreview(10.5 - 0.1 / 60 / 2).handleStartHere();

    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it('does not open the machine selector while playing', async () => {
    await createPreview(0, PlayState.PLAY).handleStartHere();

    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it('does not open the machine selector before the task is loaded', async () => {
    const preview = createPreview(0);

    preview.isTaskLoaded = false;
    await preview.handleStartHere();

    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it('sends the whole job from the start, as before', async () => {
    await createPreview(0).handleStartHere();

    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockUploadFcode).toHaveBeenCalledTimes(1);
    expect(mockUploadFcode).toHaveBeenCalledWith({ model: 'fbb2', serial: 'S', version: '9.9.9' });
  });

  it('holds the source canvas until a pending whole-job upload settles', async () => {
    let finishUpload: () => void = () => {};

    mockUploadFcode.mockReturnValueOnce(new Promise<void>((resolve) => (finishUpload = resolve)));

    const sending = createPreview(0).handleStartHere();

    await waitFor(() => expect(mockUploadFcode).toHaveBeenCalled());
    expect(isCanvasSwitchLocked()).toBe(true);
    finishUpload();
    await sending;
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  it('rejects unresolved timestamps before selecting a machine', async () => {
    const preview = createPreview(1);

    Object.assign(preview, { gcodePreview: { g0Time: 1, g1Time: 1, getSimTimeInfo: () => ({ index: -1 }) } });
    await preview.handleStartHere();
    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it.each(['abort', 'reject', 'missing target'])('guards fallback conversion on %s', async (outcome) => {
    const gl = new Proxy({}, { get: () => () => true });
    const original = URL.createObjectURL;

    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl as WebGLRenderingContext);
    jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AA==');
    jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob()));
    URL.createObjectURL = () => 'blob:test';
    useGlobalPreferenceStore.setState({ fast_gradient: false });

    const preview = createPreview(1);
    const controller = new AbortController();

    Object.assign(preview, {
      gcodePreview: {
        draw: jest.fn(),
        g0Time: 1,
        g1Time: 1,
        getSimTimeInfo: () => ({ index: 2, next: [3, -3], position: [2.5, 2.5] }),
      },
      gcodeString: outcome === 'missing target' ? 'G1 F7500\nG1 U10' : 'G1 F7500\nG1 U10\nG1 X2 Y2\nG1 X3 Y3',
      grid: { draw: jest.fn() },
      taskController: controller,
    });

    let finish = () => {};

    if (outcome !== 'missing target') {
      mockConvert.mockReturnValueOnce(
        new Promise((resolve, reject) => {
          finish = () => (outcome === 'reject' ? reject(new Error('Conversion failed')) : resolve(null));
        }),
      );
    }

    const sending = preview.handleStartHere();

    try {
      if (outcome === 'missing target') {
        await sending;
        expect(mockConvert).not.toHaveBeenCalled();
        expect(alertCaller.popUpError).toHaveBeenCalledTimes(1);
        expect(isCanvasSwitchLocked()).toBe(false);

        return;
      }

      await waitFor(() => expect(mockConvert).toHaveBeenCalled());
      expect(mockConvert.mock.calls[0][0]).toContain('G1 X2.5000 Y2.5000');
      expect(mockConvert.mock.calls[0][0]).not.toContain('G1 X2 Y2');
      await preview.handleStartHere();
      expect(mockGetDevice).toHaveBeenCalledTimes(1);
      expect(isCanvasSwitchLocked()).toBe(true);

      if (outcome === 'abort') controller.abort();
    } finally {
      finish();
      await sending;
      URL.createObjectURL = original;
      jest.restoreAllMocks();
    }
    expect(isCanvasSwitchLocked()).toBe(false);
    expect(alertCaller.popUpError).toHaveBeenCalledTimes(outcome === 'reject' ? 1 : 0);
  });

  it('ignores a second activation while sending', async () => {
    let resolveDevice: (value: unknown) => void = () => {};

    mockGetDevice.mockReturnValue(new Promise((resolve) => (resolveDevice = resolve)));

    const preview = createPreview(0);
    const first = preview.handleStartHere();

    await preview.handleStartHere();
    resolveDevice({ device: null });
    await first;

    expect(mockGetDevice).toHaveBeenCalledTimes(1);

    mockGetDevice.mockResolvedValue({ device: null });
    await preview.handleStartHere();
    expect(mockGetDevice).toHaveBeenCalledTimes(2);
  });

  it('stops with #804 when the work area is not allowed, ending the preview only for Document Settings', async () => {
    mockGetDevice.mockResolvedValue({ device: { model: 'fbm1', serial: 'S', version: '9.9.9' } });

    const preview = createPreview(0);

    await preview.handleStartHere();

    expect(mockShowUnavailableWorkareaAlert).toHaveBeenCalledTimes(1);
    expect(mockUploadFcode).not.toHaveBeenCalled();
    // Cancel leaves the preview as it was
    expect(mockTogglePathPreview).not.toHaveBeenCalled();

    mockShowUnavailableWorkareaAlert.mock.calls[0][0].endsPreview();
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
  });

  it('stops with #814 below the usable firmware version', async () => {
    mockMeetRequirement.mockImplementation((key: string) => key !== 'USABLE_VERSION');
    await createPreview(0).handleStartHere();

    expect(mockShowFirmwareTooOldAlert).toHaveBeenCalledWith('fatal-occurred');
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });
});

describe('PathPreview preparation lifetime', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetFcode.mockResolvedValue({ fcodeBlob: new Blob(['task']), fileTimeCost: 60 });
  });

  it('does not exit a newer view when an old export finishes without a blob', async () => {
    mockGetFcode.mockResolvedValueOnce({ fileTimeCost: 0 });

    const preview = new PathPreview({});
    const job = preview.updateTaskCode();

    expect(isCanvasSwitchLocked()).toBe(true);
    preview.componentWillUnmount();
    await job;

    expect(isCanvasSwitchLocked()).toBe(false);
    expect(mockGetFcode).toHaveBeenCalled();
    expect(mockRunTask).not.toHaveBeenCalled();
    expect(mockTogglePathPreview).not.toHaveBeenCalled();
  });

  it('aborts superseded parsing without blocking navigation', async () => {
    const preview = new PathPreview({});
    const signals: AbortSignal[] = [];

    mockRunTask.mockImplementation(
      (_input, signal: AbortSignal) =>
        new Promise((_resolve, reject) => {
          signals.push(signal);
          signal.addEventListener('abort', () => reject(signal.reason));
        }),
    );

    const first = preview.updateTaskCode();

    await Promise.resolve();

    const second = preview.updateTaskCode();

    await first;

    expect(signals).toHaveLength(2);
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
    expect(progressCaller.openNonstopProgress).not.toHaveBeenCalled();

    preview.componentWillUnmount();
    await second;

    expect(signals[1].aborted).toBe(true);
    expect(progressCaller.popById).not.toHaveBeenCalled();
    expect(mockTogglePathPreview).not.toHaveBeenCalled();
  });

  it.each([new DOMException('Mixed artwork', 'NotSupportedError'), new Error('download')])(
    'falls back once to the connected job for %s and never sends a local result',
    async (error) => {
      const onPrepareTask = jest.fn();
      const onLocalError = jest.fn();
      const preview = new PathPreview({ localOnly: true, onLocalError, onPrepareTask });

      mockSimulate.mockRejectedValueOnce(error);
      await preview.updateTaskCode();
      await (preview as unknown as Internals).handleStartHere();
      expect(onPrepareTask).toHaveBeenCalledTimes(1);
      expect(onLocalError).not.toHaveBeenCalled();
      expect(mockGetFcode).not.toHaveBeenCalled();
      expect(mockUploadFcode).not.toHaveBeenCalled();
      expect(alertCaller.popUpError).not.toHaveBeenCalled();
      expect(isCanvasSwitchLocked()).toBe(false);
    },
  );

  it('does not retry a failed kerf offset through another engine', async () => {
    const onPrepareTask = jest.fn();
    const onLocalError = jest.fn();
    const preview = new PathPreview({ localOnly: true, onLocalError, onPrepareTask });

    mockSimulate.mockRejectedValueOnce(new KerfError());
    await preview.updateTaskCode();
    expect(onPrepareTask).not.toHaveBeenCalled();
    expect(onLocalError).toHaveBeenCalledTimes(1);
    expect(alertCaller.popUpError).toHaveBeenCalledTimes(1);
  });

  it('does not start a machine job when local work rejects after leaving Paths', async () => {
    const onPrepareTask = jest.fn();
    const preview = new PathPreview({ localOnly: true, onPrepareTask });
    const pending = Promise.withResolvers<Blob>();

    mockSimulate.mockReturnValueOnce(pending.promise);

    const done = preview.updateTaskCode();

    await waitFor(() => expect(mockSimulate).toHaveBeenCalled());
    preview.componentWillUnmount();
    pending.reject(new Error('Cancelled'));
    await done;
    expect(onPrepareTask).not.toHaveBeenCalled();
    expect(alertCaller.popUpError).not.toHaveBeenCalled();
  });

  it('preserves the specific kerf warning when the job exporter already reported the failure', async () => {
    const preview = new PathPreview({});
    const error = new KerfError();

    error.reportOnce((message) => alertCaller.popUpError({ message }));
    mockGetFcode.mockRejectedValueOnce(error);
    await preview.updateTaskCode();

    expect(mockRunTask).not.toHaveBeenCalled();
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
    expect(alertCaller.popUpError).toHaveBeenCalledTimes(1);
    expect(alertCaller.popUpError).toHaveBeenCalledWith({ message: error.message });
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  it.each([
    [true, 100.200003, 60.185002, '100.2 x 60.185 mm'],
    [true, 100, 60, '100 x 60 mm'],
    [false, 100.2, 60.185, '101 x 61 mm'],
  ] as const)(
    'reports local simulation dimensions without rounding kerf to whole mm (%s, %d, %d)',
    (localOnly, maxX, maxY, label) => {
      const preview = new PathPreview({ localOnly }) as unknown as {
        gcodePreview: object;
        renderSize: () => string;
      };

      Object.assign(preview.gcodePreview, { maxX, maxY, minX: 0, minY: 0 });
      expect(preview.renderSize()).toBe(label);
    },
  );

  it('dismisses preparation and explains a worker failure once', async () => {
    const preview = new PathPreview({});

    mockRunTask.mockRejectedValueOnce(new Error('Worker unavailable'));
    await preview.updateTaskCode();

    expect(mockRunTask).toHaveBeenCalledTimes(1);
    expect(progressCaller.openNonstopProgress).not.toHaveBeenCalled();
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
    expect(alertCaller.popUpError).toHaveBeenCalledTimes(1);
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  it('ignores a late machine choice after leaving Paths', async () => {
    const preview = new PathPreview({});

    Object.assign(preview, { isTaskLoaded: true, simTimeMax: 10.5 });
    preview.state = { ...preview.state, workspace: { ...preview.state.workspace, simTime: 0 } };
    mockGetDevice.mockResolvedValueOnce({ device: { model: 'fbb2', serial: 'S', version: '9.9.9' } });

    const send = (preview as unknown as Internals).handleStartHere();

    preview.componentWillUnmount();
    await send;

    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockCheckBlockedSerial).not.toHaveBeenCalled();
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });
});
