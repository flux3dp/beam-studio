const mockConvert = jest.fn();
const mockGetFcode = jest.fn();
const mockGetGcode = jest.fn();
const mockRunTask = jest.fn();
const mockSimulate = jest.fn();

jest.mock('./localPathOptions', () => ({ prepareLocalPaths: (...args: unknown[]) => mockSimulate(...args) }));

jest.mock('@core/helpers/fcode/snapshotLegacyLayers', () => ({ snapshotLegacyLayers: () => [] }));
jest.mock('./createTaskWorker', () => ({ createTaskWorker: jest.fn() }));
jest.mock('./runTask', () => ({
  ...jest.requireActual('./runTask'),
  runTask: (...args: unknown[]) => mockRunTask(...args),
}));

const mockSelected = { uuid: 'first' };

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockSelected,
}));

const mockGetDevice = jest.fn();
const mockUploadFcode = jest.fn();
const mockStart = jest.fn();
const mockSave = jest.fn();
const mockStore = jest.fn();

jest.mock('@core/app/actions/beambox/export/GoButton/handleExportClick', () => ({
  handleExportClick: () => mockStart,
}));
jest.mock('./jobOutput', () => ({
  savePreviewFile: (...args: unknown[]) => mockSave(...args),
  taskFilename: (elapsed?: string) => elapsed || 'whole.fc',
  uploadPreviewFile: (...args: unknown[]) => mockStore(...args),
}));

const mockCheckBlockedSerial = jest.fn();
const mockDraw = jest.fn();
const mockBasic = jest.fn();
const mockDestroy = jest.fn();
const mockCreateFrameBuffer = jest.fn();

jest.mock('@core/helpers/path-preview/draw-commands', () => ({
  DrawCommands: jest.fn((gl: WebGLRenderingContext) => ({
    basic: mockBasic,
    createFrameBuffer: mockCreateFrameBuffer,
    destroy: mockDestroy,
    gl,
    image: jest.fn(),
    useFrameBuffer: (_buffer: unknown, draw: () => void) => draw(),
  })),
}));
jest.mock('@core/helpers/path-preview/draw-commands/GcodePreview', () => ({
  GcodePreview: class {
    arrayVersion = 0;
    draw = mockDraw;
    g0Time = 0.5;
    g1Time = 10;
    getSimTimeInfo = (time: number) => ({
      a: 0,
      index: time < this.g0Time + this.g1Time ? 0 : -1,
      next: [0, 0],
      position: time < this.g0Time + this.g1Time ? [12, 20] : [0, 0],
    });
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
  getFcode: (...args: unknown[]) => mockGetFcode(...args),
  getGcode: (...args: unknown[]) => mockGetGcode(...args),
  openTaskInDeviceMonitor: (...args: unknown[]) => mockMonitor(...args),
  uploadFcode: (...args: unknown[]) => mockUploadFcode(...args),
}));
jest.mock('@core/app/actions/beambox/export-funcs-swiftray', () => ({ dpiTextMap: {} }));
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/components/common/ZoomBlock', () => () => null);

const mockTogglePathPreview = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: Object.assign(() => mockTogglePathPreview, {
    getState: () => ({ mode: CanvasMode.PathPreview, togglePathPreview: mockTogglePathPreview }),
  }),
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

const mockGetReport = jest.fn();
const mockCheckStatus = jest.fn();
const mockMonitor = jest.fn();
const mockConnection = { control: {}, info: { uuid: 'first' } };

jest.mock(
  '@core/helpers/check-device-status',
  () =>
    (...args: unknown[]) =>
      mockCheckStatus(...args),
);
jest.mock('@core/helpers/device-master', () => ({
  get currentDevice() {
    return mockConnection;
  },
  getReport: () => mockGetReport(),
}));
jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({}));
jest.mock('@core/app/actions/canvas/curveEngravingModeController', () => ({ hasArea: () => false }));
jest.mock('@core/helpers/job-origin', () => jest.fn());
jest.mock('@core/helpers/device/get-rotary-ratio', () => jest.fn());
jest.mock('@core/helpers/addOn/rotary', () => ({ getSpinningAxis: jest.fn() }));
jest.mock('@core/helpers/variableText', () => ({}));

const mockMeetRequirement = jest.fn();

jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: mockMeetRequirement }));
jest.mock('@core/implementations/dialog', () => ({}));

import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import alertCaller from '@core/app/actions/alert-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { isCanvasSwitchLocked } from '@core/app/svgedit/canvases/canvasLock';
import { KerfError } from '@core/app/svgedit/kerf/error';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import i18n from '@core/helpers/i18n';

import { createTaskWorker } from './createTaskWorker';
import PathPreview, { type PathPreviewCache } from './PathPreview';
import { PlayState } from './playState';

// The class's send flow, reached without mounting the WebGL canvas.
interface Internals {
  componentWillUnmount: () => void;
  handleOutput: (target: 'export' | 'upload', scope: 'from' | 'whole') => Promise<void>;
  handleStartHere: () => Promise<void>;
  isTaskLoaded: boolean;
  prepared: { deviceUuid: string; localOnly: false };
  simTimeMax: number;
  state: { playState: PlayState; sending: null; workspace: { simTime: number } };
}

const createPreview = (simTime: number, playState = PlayState.STOP): Internals => {
  const preview = new PathPreview({}) as unknown as Internals;

  preview.isTaskLoaded = true;
  preview.prepared = { deviceUuid: mockSelected.uuid, localOnly: false };
  preview.simTimeMax = 10.5;
  preview.state = { ...preview.state, playState, workspace: { ...preview.state.workspace, simTime } };

  return preview;
};

const webgl = () =>
  new Proxy(
    { createProgram: jest.fn(() => ({})), TRIANGLE_STRIP: 5 },
    { get: (target, key) => Reflect.get(target, key) ?? (() => true) },
  );

beforeEach(() => {
  mockCreateFrameBuffer.mockImplementation(() => ({ resize: jest.fn(), texture: {} }));
});

describe('PathPreview send to machine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockGetDevice.mockResolvedValue({ device: { model: 'fbb2', serial: 'S', uuid: 'first', version: '9.9.9' } });
    mockCheckBlockedSerial.mockResolvedValue(true);
    mockMeetRequirement.mockReturnValue(true);
  });

  it('never starts a whole job for an unresolved point just before the end', async () => {
    await createPreview(10.5 - 0.1 / 60 / 2).handleStartHere();
    expect(mockStart).not.toHaveBeenCalled();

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

  it.each([0, 10.5])('uses the toolbar Start flow at %s without automatically starting hardware', async (time) => {
    await createPreview(time).handleStartHere();
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(mockStart).toHaveBeenCalledWith(false, expect.objectContaining({ aborted: false }));
  });

  it('exports the exact cached bytes from a paused point without selecting a device or regenerating a job', async () => {
    const preview = createPreview(4);
    const buffer = new Uint8Array([70, 67, 111, 100, 101]).buffer;

    Object.assign(preview, { fcodeTask: { buffer } });
    await preview.handleOutput('export', 'whole');
    expect(mockGetDevice).not.toHaveBeenCalled();
    expect(mockGetFcode).not.toHaveBeenCalled();
    expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ size: 5, type: 'application/fcode' }), 'whole.fc');
    expect(mockStart).not.toHaveBeenCalled();
  });

  it('saves the whole file to the selected machine without opening a job or using a sliced file', async () => {
    const preview = createPreview(10.5);

    Object.assign(preview, { fcodeTask: { buffer: new ArrayBuffer(23) } });
    await preview.handleOutput('upload', 'from');
    expect(mockGetDevice).not.toHaveBeenCalled();
    await preview.handleOutput('upload', 'whole');
    expect(mockStore).toHaveBeenCalledWith(
      expect.objectContaining({ size: 23 }),
      'whole.fc',
      expect.objectContaining({ serial: 'S' }),
      expect.any(AbortSignal),
    );
    expect(mockUploadFcode).not.toHaveBeenCalled();
    expect(mockStart).not.toHaveBeenCalled();
  });

  it.each(['whole', 'from'] as const)(
    'refreshes before using a %s task after reconnecting to a different machine',
    async (scope) => {
      const preview = createPreview(4);
      const refresh = jest.fn();
      const events = eventEmitterFactory.createEventEmitter('canvas');
      const remainder = jest.fn();
      const device = { model: 'fbb2', serial: 'B', uuid: 'second', version: '9.9.9' };

      Object.assign(preview, { fcodeTask: { buffer: new ArrayBuffer(37) }, sendRemainder: remainder });
      events.on('preview-machine-changed', refresh);
      mockGetDevice.mockImplementationOnce(async () => {
        mockSelected.uuid = device.uuid;
        mockConnection.info = device;

        return { device };
      });

      try {
        await preview.handleOutput('upload', scope);
        expect(mockStore).not.toHaveBeenCalled();
        expect(remainder).not.toHaveBeenCalled();
        expect(refresh).toHaveBeenCalledTimes(1);
        expect(isCanvasSwitchLocked()).toBe(false);
      } finally {
        events.off('preview-machine-changed', refresh);
        mockSelected.uuid = 'first';
        mockConnection.info = { uuid: 'first' };
      }
    },
  );

  it('aborts a pending whole-job upload when preview closes', async () => {
    const preview = createPreview(0);

    mockStart.mockImplementationOnce(
      (_autoStart, signal: AbortSignal) =>
        new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true })),
    );

    const sending = preview.handleStartHere();

    await waitFor(() => expect(mockStart).toHaveBeenCalled());
    preview.componentWillUnmount();
    await sending;
    expect(mockStart.mock.calls[0][1].aborted).toBe(true);
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  it('holds the source canvas until a pending whole-job upload settles', async () => {
    let finishUpload: () => void = () => {};

    mockStart.mockReturnValueOnce(new Promise<void>((resolve) => (finishUpload = resolve)));

    const sending = createPreview(0).handleStartHere();

    await waitFor(() => expect(mockStart).toHaveBeenCalled());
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

  it.each(['abort', 'reject', 'missing target', 'cancelled continuation'])(
    'guards fallback conversion on %s',
    async (outcome) => {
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
        gcodeString:
          outcome === 'cancelled continuation'
            ? ''
            : outcome === 'missing target'
              ? 'G1 F7500\nG1 U10'
              : 'G1 F7500\nG1 U10\nG1 X2 Y2\nG1 X3 Y3',
        grid: { draw: jest.fn() },
        previewEngine: 'fluxghost',
        taskController: controller,
      });

      let finish = () => {};

      if (outcome === 'cancelled continuation') {
        mockGetGcode.mockResolvedValueOnce({ fileTimeCost: 0, useSwiftray: false });
      } else if (outcome !== 'missing target') {
        mockConvert.mockReturnValueOnce(
          new Promise((resolve, reject) => {
            finish = () => (outcome === 'reject' ? reject(new Error('Conversion failed')) : resolve(null));
          }),
        );
      }

      const sending = preview.handleStartHere();

      try {
        if (outcome === 'cancelled continuation') {
          await sending;
          expect(mockGetGcode).toHaveBeenCalledWith('fluxghost', controller.signal);
          expect(mockConvert).not.toHaveBeenCalled();
          expect(alertCaller.popUpError).not.toHaveBeenCalled();
          expect(isCanvasSwitchLocked()).toBe(false);

          return;
        }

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
    },
  );

  it.each(['context', 'image'])(
    'reports a missing thumbnail %s without converting or leaving the canvas locked',
    async (missing) => {
      const gl = missing === 'context' ? null : webgl();
      const createObjectURL = URL.createObjectURL;

      URL.createObjectURL = jest.fn((value) => {
        if (!value) throw new TypeError('Cannot create an object URL without an image');

        return 'blob:thumbnail';
      });
      jest
        .spyOn(HTMLCanvasElement.prototype, 'getContext')
        .mockReturnValue(gl as unknown as null | WebGLRenderingContext);
      jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(null));

      try {
        await createPreview(1).handleStartHere();
        expect(alertCaller.popUpError).toHaveBeenCalledWith({
          message: i18n.lang.beambox.path_preview.prepare_from_here_failed,
        });
        expect(mockConvert).not.toHaveBeenCalled();
        expect(mockUploadFcode).not.toHaveBeenCalled();
        expect(isCanvasSwitchLocked()).toBe(false);
        expect(URL.createObjectURL).not.toHaveBeenCalled();
        expect(mockDestroy).toHaveBeenCalledTimes(missing === 'context' ? 0 : 1);
      } finally {
        URL.createObjectURL = createObjectURL;
        jest.restoreAllMocks();
      }
    },
  );

  it('discards a cancelled thumbnail before creating an object URL or invoking conversion', async () => {
    const createObjectURL = URL.createObjectURL;
    const revokeObjectURL = URL.revokeObjectURL;
    const ready = Promise.withResolvers<Parameters<HTMLCanvasElement['toBlob']>[0]>();

    URL.createObjectURL = jest.fn(() => 'blob:thumbnail');
    URL.revokeObjectURL = jest.fn();
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(webgl() as unknown as WebGLRenderingContext);
    jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => ready.resolve(callback));
    jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AA==');

    try {
      const preview = createPreview(1);
      const controller = new AbortController();

      Object.assign(preview, { taskController: controller });

      const sending = preview.handleStartHere();
      const complete = await ready.promise;

      controller.abort();
      complete(new Blob());
      await sending;
      expect(HTMLCanvasElement.prototype.toDataURL).not.toHaveBeenCalled();
      expect(URL.createObjectURL).not.toHaveBeenCalled();
      expect(mockDestroy).toHaveBeenCalledTimes(1);
      expect(mockConvert).not.toHaveBeenCalled();
      expect(alertCaller.popUpError).not.toHaveBeenCalled();
      expect(isCanvasSwitchLocked()).toBe(false);
    } finally {
      URL.createObjectURL = createObjectURL;
      URL.revokeObjectURL = revokeObjectURL;
      jest.restoreAllMocks();
    }
  });

  it.each(['confirmed', 'declined', 'new connection'])(
    'checks the latest machine status and selection before committing a partial job (%s)',
    async (result) => {
      const preview = createPreview(1);
      const create = URL.createObjectURL;

      URL.createObjectURL = jest.fn(() => 'blob:ready');
      Object.assign(preview, {
        sendRemainder: (_workspace: unknown, deliver: (blob: Blob, time: number, thumbnail: Blob) => Promise<void>) =>
          deliver(new Blob(['fc']), 10, new Blob(['png'])),
      });
      mockGetReport.mockResolvedValueOnce({ st_id: 16 });
      mockCheckStatus.mockImplementationOnce(() => {
        if (result === 'new connection') mockConnection.control = {};

        return result !== 'declined';
      });
      try {
        await preview.handleStartHere();
        expect(mockCheckStatus).toHaveBeenCalledWith(expect.objectContaining({ st_id: 16, uuid: 'first' }));
        expect(mockMonitor).toHaveBeenCalledTimes(result === 'confirmed' ? 1 : 0);
        expect(URL.createObjectURL).toHaveBeenCalledTimes(result === 'confirmed' ? 1 : 0);
      } finally {
        URL.createObjectURL = create;
      }
    },
  );

  it('applies the same mandatory firmware restrictions to storage and partial jobs as Start', async () => {
    mockGetDevice.mockResolvedValue({ device: { model: 'fbb2', serial: 'S', uuid: 'first', version: '4.1.1' } });

    const remainder = jest.fn();
    const preview = createPreview(1);

    Object.assign(preview, { sendRemainder: remainder });
    await preview.handleStartHere();
    await preview.handleOutput('upload', 'whole');

    expect(alertCaller.popUp).toHaveBeenCalledTimes(2);
    expect(mockStore).not.toHaveBeenCalled();
    expect(remainder).not.toHaveBeenCalled();
  });

  it('ignores a second activation while sending', async () => {
    let resolveDevice: (value: unknown) => void = () => {};

    mockGetDevice.mockReturnValue(new Promise((resolve) => (resolveDevice = resolve)));

    const preview = createPreview(0);
    const first = preview.handleOutput('upload', 'whole');

    await preview.handleOutput('upload', 'whole');
    resolveDevice({ device: null });
    await first;

    expect(mockGetDevice).toHaveBeenCalledTimes(1);

    mockGetDevice.mockResolvedValue({ device: null });
    await preview.handleOutput('upload', 'whole');
    expect(mockGetDevice).toHaveBeenCalledTimes(2);
  });

  it('stops with #804 when the work area is not allowed, ending the preview only for Document Settings', async () => {
    mockGetDevice.mockResolvedValue({ device: { model: 'fbm1', serial: 'S', uuid: 'first', version: '9.9.9' } });

    const preview = createPreview(0);

    await preview.handleOutput('upload', 'whole');

    expect(mockShowUnavailableWorkareaAlert).toHaveBeenCalledTimes(1);
    expect(mockUploadFcode).not.toHaveBeenCalled();
    // Cancel leaves the preview as it was
    expect(mockTogglePathPreview).not.toHaveBeenCalled();

    mockShowUnavailableWorkareaAlert.mock.calls[0][0].endsPreview();
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
  });

  it('stops with #814 below the usable firmware version', async () => {
    mockMeetRequirement.mockImplementation((key: string) => key !== 'USABLE_VERSION');
    await createPreview(0).handleOutput('upload', 'whole');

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

  it('does not retry through another planner when the shared playback worker is blocked', async () => {
    const onPrepareTask = jest.fn();
    const onLocalError = jest.fn();
    const preview = new PathPreview({ localOnly: true, onLocalError, onPrepareTask });

    mockSimulate.mockResolvedValueOnce({ blob: new Blob() });
    mockRunTask.mockImplementationOnce(jest.requireActual('./runTask').runTask);
    jest.mocked(createTaskWorker).mockImplementationOnce(() => {
      throw new DOMException('Blocked by browser', 'SecurityError');
    });
    await preview.updateTaskCode();

    expect(onPrepareTask).not.toHaveBeenCalled();
    expect(onLocalError).toHaveBeenCalledTimes(1);
    expect(alertCaller.popUpError).toHaveBeenCalledTimes(1);
  });

  it('does not retry a cancelled local preparation while the view is still mounted', async () => {
    const onPrepareTask = jest.fn();
    const onLocalError = jest.fn();
    const preview = new PathPreview({ localOnly: true, onLocalError, onPrepareTask });

    mockSimulate.mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'));
    await preview.updateTaskCode();

    expect(onPrepareTask).not.toHaveBeenCalled();
    expect(onLocalError).toHaveBeenCalledTimes(1);
    expect(alertCaller.popUpError).not.toHaveBeenCalled();
  });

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
    mockGetDevice.mockResolvedValueOnce({ device: { model: 'fbb2', serial: 'S', uuid: 'first', version: '9.9.9' } });

    const send = (preview as unknown as Internals).handleOutput('upload', 'whole');

    preview.componentWillUnmount();
    await send;

    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    expect(mockCheckBlockedSerial).not.toHaveBeenCalled();
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });
});

describe('PathPreview renderer lifetime', () => {
  const savedWorker = globalThis.Worker;
  const labels = i18n.lang.beambox.path_preview;
  const result = {
    gcode: null,
    legend: { hasLaser: true, hasPrint: false },
    preview: { g0Time: 0, g1Time: 0.2 / 60, maxX: 21, maxY: 24, minX: 0, minY: 0 },
    task: null,
  };
  const canvasEvents = eventEmitterFactory.createEventEmitter('canvas');
  const frame = () => act(() => jest.advanceTimersByTime(16));

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    globalThis.Worker = jest.fn() as unknown as typeof Worker;
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(webgl() as unknown as WebGLRenderingContext);
    mockGetFcode.mockResolvedValue({ fcodeBlob: new Blob(['task']), fileTimeCost: 1 });
    mockRunTask.mockResolvedValue(result);
    mockSimulate.mockResolvedValue({ blob: new Blob() });
  });

  afterEach(() => {
    globalThis.Worker = savedWorker;
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it.each(['webgl', 'worker'])('exits before starting preparation without %s', async (missing) => {
    if (missing === 'worker') globalThis.Worker = undefined as unknown as typeof Worker;
    else jest.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);

    await act(async () => {
      render(<PathPreview />);
    });

    expect(mockGetFcode).not.toHaveBeenCalled();
    expect(mockRunTask).not.toHaveBeenCalled();
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
    expect(alertCaller.popUpError).toHaveBeenCalledWith({
      message: missing === 'webgl' ? i18n.lang.support.no_webgl : i18n.lang.beambox.preview_modes?.path_error,
    });
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  it.each([true, false])(
    'shows real inline progress and ignores late replies on cancel (local %s)',
    async (localOnly) => {
      const source = Promise.withResolvers<Blob>();

      if (localOnly) mockSimulate.mockReturnValueOnce(source.promise);
      else mockGetFcode.mockReturnValueOnce(source.promise.then((fcodeBlob) => ({ fcodeBlob, fileTimeCost: 1 })));

      const view = render(<PathPreview localOnly={localOnly} />);

      expect(mockBasic).not.toHaveBeenCalled();
      expect(view.container.querySelector('canvas')).not.toBeVisible();
      expect(localOnly ? mockSimulate : mockGetFcode).not.toHaveBeenCalled();
      await waitFor(() => expect(localOnly ? mockSimulate : mockGetFcode).toHaveBeenCalled());

      const args = (localOnly ? mockSimulate : mockGetFcode).mock.calls[0];
      const report = args.at(-1);
      const signal = args[0];
      const meter = view.container.querySelector('#path-preview-preparation [role="progressbar"]')!;

      expect(meter.hasAttribute('aria-valuenow')).toBe(false);
      act(() => report('plan', 38.7));
      expect(meter.getAttribute('aria-valuenow')).toBe('38');
      expect(view.getByText('38%')).toBeTruthy();
      expect(view.container.querySelector('#progress-bar')).toBeNull();
      expect(progressCaller.openNonstopProgress).not.toHaveBeenCalled();
      fireEvent.click(view.getByRole('button', { name: i18n.lang.alert.cancel }));
      expect(signal.aborted).toBe(true);
      expect(mockTogglePathPreview).toHaveBeenCalledTimes(localOnly ? 1 : 0);
      await act(async () => {
        report('plan', 85);
        source.resolve(new Blob(['late']));
      });
      expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
      expect(mockRunTask).not.toHaveBeenCalled();
      expect(isCanvasSwitchLocked()).toBe(false);
      expect(meter.getAttribute('aria-valuenow')).toBe(localOnly ? '38' : null);
    },
  );

  it.each([true, false])('can cancel before the first frame without starting work (local %s)', async (localOnly) => {
    const view = render(<PathPreview localOnly={localOnly} />);

    fireEvent.click(view.getByRole('button', { name: i18n.lang.alert.cancel }));
    await act(async () => jest.advanceTimersByTimeAsync(120));
    expect(mockSimulate).not.toHaveBeenCalled();
    expect(mockGetFcode).not.toHaveBeenCalled();
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  it('stops an outstanding local calculation on WebGL loss and ignores late errors after reopening', async () => {
    const onPrepareTask = jest.fn();
    const onLocalError = jest.fn();
    const pending = Promise.withResolvers<Blob>();

    mockSimulate.mockReturnValueOnce(pending.promise);

    const first = render(<PathPreview localOnly onLocalError={onLocalError} onPrepareTask={onPrepareTask} />);
    const canvas = first.container.querySelector('canvas')!;

    await waitFor(() => expect(mockSimulate).toHaveBeenCalled());
    fireEvent(canvas, new Event('webglcontextlost'));
    expect(mockSimulate.mock.calls[0][0].aborted).toBe(true);
    expect(onLocalError).toHaveBeenCalledTimes(1);
    expect(mockDestroy).toHaveBeenCalledTimes(1);
    first.unmount();

    const second = render(<PathPreview />);

    expect(await second.findByRole('slider', { name: labels.timeline })).toBeVisible();
    pending.reject(new Error('Late failure'));
    await act(async () => {});
    fireEvent(canvas, new Event('webglcontextlost'));

    expect(mockDestroy).toHaveBeenCalledTimes(1);
    expect(onPrepareTask).not.toHaveBeenCalled();
    expect(onLocalError).toHaveBeenCalledTimes(1);
    expect(mockTogglePathPreview).not.toHaveBeenCalled();
    expect(alertCaller.popUpError).toHaveBeenCalledTimes(1);
    expect(second.getByRole('slider', { name: labels.timeline })).toBeVisible();
  });

  it('ignores a late result from an earlier canvas with the same task duration', async () => {
    const pending = Promise.withResolvers<typeof result>();

    mockRunTask.mockReturnValueOnce(pending.promise);

    const { findByText, queryByText, rerender } = render(<PathPreview key="first" localOnly />);

    await waitFor(() => expect(mockRunTask).toHaveBeenCalledTimes(1));
    rerender(<PathPreview key="second" localOnly />);
    expect(await findByText('21 x 24 mm')).toBeVisible();
    expect(mockRunTask.mock.calls[0][1].aborted).toBe(true);
    await act(async () => pending.resolve({ ...result, preview: { ...result.preview, maxX: 48 } }));
    expect(queryByText('48 x 24 mm')).toBeNull();
    expect(queryByText('21 x 24 mm')).toBeVisible();
    expect(mockTogglePathPreview).not.toHaveBeenCalled();
  });

  it('keeps GPU resources on their own canvas and stops drawing when detached', () => {
    const gl = webgl();

    jest.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(gl as unknown as WebGLRenderingContext);

    const preview = new PathPreview({});
    const first = document.createElement('canvas');
    const second = document.createElement('canvas');

    Object.assign(preview, { isTaskLoaded: true });
    preview.setCanvas(first);

    const programs = gl.createProgram.mock.calls.length;

    frame();
    frame();
    expect(gl.createProgram).toHaveBeenCalledTimes(programs);
    preview.setCanvas(second);
    expect(mockCreateFrameBuffer).toHaveBeenCalledTimes(2);
    expect(mockDestroy).toHaveBeenCalledTimes(1);
    preview.componentWillUnmount();
    expect(mockDestroy).toHaveBeenCalledTimes(2);

    const count = mockBasic.mock.calls.length;

    frame();
    expect(mockBasic).toHaveBeenCalledTimes(count);
  });

  it('redraws the bed and paths on display changes without reloading the task', async () => {
    const { findByRole, getByRole } = render(<PathPreview />);
    const timeline = await findByRole('slider', { name: labels.timeline });

    frame();
    expect(mockBasic).toHaveBeenCalledWith(expect.objectContaining({ color: [1, 1, 1, 1], primitive: 5 }));
    mockBasic.mockClear();
    mockDraw.mockClear();
    fireEvent.change(timeline, { target: { value: '100' } });
    fireEvent.click(getByRole('switch', { name: labels.invert }));
    fireEvent.click(getByRole('switch', { name: labels.travel_path }));
    frame();
    expect(mockBasic).toHaveBeenCalledWith(expect.objectContaining({ color: [0, 0, 0, 1], primitive: 5 }));
    expect(mockDraw).toHaveBeenCalledTimes(1);
    expect(mockDraw.mock.lastCall?.slice(4)).toEqual([0.1 / 60, 1, true, false, false]);

    frame();
    expect(mockDraw).toHaveBeenCalledTimes(1);
    expect(mockRunTask).toHaveBeenCalledTimes(1);
  });

  it('paints the same short vector buffer on first display and restoration, without a WebGL context', async () => {
    const cache: PathPreviewCache = {};
    const array = new Float32Array([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 10, -5, 0, 0, 0, 0, 0.001, 0]);
    const context = {
      beginPath: jest.fn(),
      canvas: { height: 200, width: 300 },
      fillRect: jest.fn(),
      fillStyle: '',
      lineTo: jest.fn(),
      moveTo: jest.fn(),
      stroke: jest.fn(),
      strokeRect: jest.fn(),
    };

    mockRunTask.mockResolvedValueOnce({ ...result, preview: { ...result.preview, array } });

    const getContext = jest.mocked(HTMLCanvasElement.prototype.getContext);

    getContext.mockReturnValue(context as unknown as CanvasRenderingContext2D);

    const first = render(<PathPreview cache={cache} localOnly />);

    expect(getContext).not.toHaveBeenCalled();
    await first.findByRole('slider', { name: labels.timeline });
    expect(context.lineTo).toHaveBeenCalled();
    frame();
    expect(context.strokeRect).toHaveBeenCalledTimes(1);
    fireEvent.click(first.getByRole('switch', { name: labels.invert }));
    frame();
    expect(context.fillStyle).toBe('black');
    first.unmount();
    context.strokeRect.mockClear();
    render(<PathPreview cache={cache} localOnly />);
    expect(context.strokeRect).toHaveBeenCalledTimes(1);
    expect(getContext.mock.calls.map(([type]) => type)).toEqual(['2d', '2d']);
    expect(mockRunTask).toHaveBeenCalledTimes(1);
    expect(mockDraw).not.toHaveBeenCalled();
    expect(mockDestroy).not.toHaveBeenCalled();
  });

  it('leaves the loading screen and unlocks the canvas when deferred renderer setup fails', async () => {
    const onLocalError = jest.fn();

    jest.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() => {
      throw new Error('Cannot create renderer');
    });
    render(<PathPreview cache={{}} localOnly onLocalError={onLocalError} />);
    await waitFor(() => expect(onLocalError).toHaveBeenCalledTimes(1));
    expect(mockRunTask).toHaveBeenCalledTimes(1);
    expect(alertCaller.popUpError).toHaveBeenCalledTimes(1);
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  it.each([true, false])('reveals whole-layer times and keeps them while scrubbing (local %s)', async (localOnly) => {
    const layerEnds = [{ end: 2, name: 'Outline' }];

    mockSimulate.mockResolvedValue({ blob: new Blob(), layerEnds });
    mockRunTask.mockResolvedValueOnce({ ...result, layerTimes: [{ name: 'Outline', seconds: 0.2 }] });

    const view = render(<PathPreview localOnly={localOnly} />);
    const timeline = await view.findByRole('slider', { name: labels.timeline });

    if (localOnly) expect(mockRunTask.mock.calls[0][0].layerEnds).toEqual(layerEnds);

    expect(view.getByText('Outline')).not.toBeVisible();
    fireEvent.click(view.getByText('Time by layer'));
    fireEvent.change(timeline, { target: { value: '100' } });
    expect(view.getByText('Outline')).toBeVisible();
    expect(view.getByText('<0:01')).toBeVisible();
    expect(mockRunTask).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])('restores paused paths without planning or parsing (local %s)', async (localOnly) => {
    const cache: PathPreviewCache = {};
    const first = render(<PathPreview cache={cache} localOnly={localOnly} />);
    const timeline = await first.findByRole('slider', { name: labels.timeline });

    if (!localOnly) expect(cache.playback?.prepared).toMatchObject({ deviceUuid: 'first', localOnly: false });

    fireEvent.change(first.getByRole('slider', { name: labels.play_speed }), { target: { value: '3' } });
    fireEvent.click(first.getByRole('switch', { name: labels.travel_path }));
    fireEvent.click(first.getByRole('switch', { name: labels.invert }));
    fireEvent.change(timeline, { target: { value: '100' } });
    fireEvent.click(first.getByRole('button', { name: labels.play }));
    frame();
    first.unmount();
    expect(mockDestroy).toHaveBeenCalledTimes(1);
    expect(cache.playback?.prepared.result).toBe(result);
    mockDraw.mockClear();

    const restored = render(<PathPreview cache={cache} localOnly={localOnly} />);

    expect(restored.container.querySelector('#path-preview-preparation')).toBeNull();
    expect(restored.getByRole('slider', { name: labels.timeline })).toHaveValue('100');
    expect(restored.getByRole('slider', { name: labels.play_speed })).toHaveValue('3');
    expect(restored.getByRole('button', { name: labels.play })).toBeEnabled();
    expect(restored.getByText('12, 20 mm')).toBeVisible();
    expect(mockDraw.mock.lastCall?.slice(4)).toEqual([0.1 / 60, 1, true, false, false]);
    expect(isCanvasSwitchLocked()).toBe(false);
    await act(async () => jest.advanceTimersByTimeAsync(500));
    expect(mockSimulate).toHaveBeenCalledTimes(localOnly ? 1 : 0);
    expect(mockGetFcode).toHaveBeenCalledTimes(localOnly ? 0 : 1);
    expect(mockRunTask).toHaveBeenCalledTimes(1);
  });

  it('never treats simulation arrays as a job or retains an aborted replacement', async () => {
    const cache: PathPreviewCache = {};
    const first = render(<PathPreview cache={cache} localOnly />);

    await first.findByRole('slider', { name: labels.timeline });
    first.unmount();

    const pending = Promise.withResolvers<typeof result>();

    mockRunTask.mockReturnValueOnce(pending.promise);

    const job = render(<PathPreview cache={cache} />);

    expect(job.queryByRole('slider', { name: labels.timeline })).toBeNull();
    await waitFor(() => expect(mockRunTask).toHaveBeenCalledTimes(2));
    expect(mockGetFcode).toHaveBeenCalledTimes(1);
    job.unmount();
    await act(async () => pending.resolve(result));
    expect(cache.playback).toBeUndefined();
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  it('distinguishes a small remaining-job offset from starting the whole job at zero', async () => {
    mockRunTask.mockResolvedValueOnce({ ...result, preview: { ...result.preview, g1Time: 1 } });

    const { findByRole, getByRole } = render(<PathPreview />);
    const timeline = await findByRole('slider', { name: labels.timeline });

    fireEvent.change(timeline, { target: { value: '0' } });
    expect(getByRole('button', { name: labels.start_from.replace('%s', '0%') })).toBeEnabled();
    fireEvent.change(timeline, { target: { value: '100' } });
    expect(getByRole('button', { name: labels.start_from.replace('%s', '<1%') })).toBeEnabled();
  });

  it('stops exactly at the end even when a high-speed tick would overshoot', async () => {
    const { findByRole, getByRole } = render(<PathPreview />);
    const timeline = await findByRole('slider', { name: labels.timeline });

    const speed = getByRole('slider', { name: labels.play_speed }) as HTMLInputElement;

    fireEvent.change(speed, { target: { value: speed.max } });
    expect(speed.getAttribute('aria-valuetext')).toContain('100');
    fireEvent.click(getByRole('button', { name: labels.play }));
    act(() => jest.advanceTimersByTime(100));

    expect(timeline).toHaveStyle({ '--percentage': '100%' });
    expect(getByRole('button', { name: labels.play })).toBeEnabled();
    expect(getByRole('button', { name: labels.stop })).toBeDisabled();
  });

  it('discards the previous dimensions for a task with no playable segments', async () => {
    const { findByText, getByRole, queryByText } = render(<PathPreview />);

    expect(await findByText('21 x 24 mm')).toBeVisible();
    mockRunTask.mockResolvedValueOnce({
      ...result,
      preview: { array: null, g0Time: 0, g1Time: 0 },
    });
    await act(async () => {
      canvasEvents.emit('canvas-change');
    });
    expect(queryByText('21 x 24 mm')).toBeNull();
    expect(await findByText('0 x 0 mm')).toBeVisible();
    expect(getByRole('button', { name: labels.start_here })).toBeDisabled();
  });

  it('clears the previous cursor and drawing during recalculation and shows the replacement at the same duration', async () => {
    const pending = Promise.withResolvers<typeof result>();
    const { findByRole, getByText, queryByRole, queryByText } = render(<PathPreview />);
    const timeline = await findByRole('slider', { name: labels.timeline });

    fireEvent.change(timeline, { target: { value: '100' } });
    expect(getByText('12, 20 mm')).toBeVisible();
    frame();
    mockDraw.mockClear();
    mockRunTask.mockReturnValueOnce(pending.promise);
    await act(async () => {
      canvasEvents.emit('canvas-change');
    });
    frame();
    expect(queryByRole('slider', { name: labels.timeline })).toBeNull();
    expect(queryByText('12, 20 mm')).toBeNull();
    expect(mockDraw).not.toHaveBeenCalled();

    await act(async () => pending.resolve({ ...result, preview: { ...result.preview, maxX: 48 } }));
    frame();
    expect(await findByRole('slider', { name: labels.timeline })).toBeVisible();
    expect(getByText('48 x 24 mm')).toBeVisible();
    expect(mockDraw).toHaveBeenCalledTimes(1);
  });
});
