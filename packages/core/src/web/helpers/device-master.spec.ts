import { ConnectionError } from '@core/app/constants/connection-constants';
import DeviceConstants from '@core/app/constants/device-constants';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popById: jest.fn(),
  popUp: (...args: unknown[]) => mockPopUp(...args),
}));

const mockShowInputLightbox = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showInputLightbox: (...args: unknown[]) => mockShowInputLightbox(...args),
}));

const mockOpenNonstopProgress = jest.fn();
const mockProgressPopById = jest.fn();
const mockProgressUpdate = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: unknown[]) => mockOpenNonstopProgress(...args),
  popById: (...args: unknown[]) => mockProgressPopById(...args),
  update: (...args: unknown[]) => mockProgressUpdate(...args),
}));

const mockTryMachineLinking = jest.fn();

jest.mock('@core/helpers/api/machine-linking', () => ({
  tryMachineLinking: (...args: unknown[]) => mockTryMachineLinking(...args),
}));
jest.mock('@core/helpers/check-software', () => () => true);
jest.mock('@core/helpers/error-report/consent', () => ({ withErrorReportConsent: (alert: unknown) => alert }));

const mockNewCamera = jest.fn();

jest.mock(
  './api/camera',
  () =>
    function () {
      return mockNewCamera();
    },
);
jest.mock('./api/discover', () => ({ discoverManager: { register: jest.fn() } }));
jest.mock('./api/swiftray-client', () => ({}));
jest.mock('./api/swiftray-control', () => ({}));

const mockTouchSend = jest.fn();

jest.mock('./api/touch', () => (callbacks: unknown) => ({
  send: (...args: unknown[]) => mockTouchSend(callbacks, ...args),
}));
jest.mock('./device/bb2FirmwareWarning', () => ({}));

const mockPromptShow = jest.fn();
const mockPromptClose = jest.fn();
let mockPromptActions: { onResume: () => Promise<unknown>; onStop: () => Promise<unknown> };

jest.mock('./device/taskPausePrompt', () => ({
  ...jest.requireActual('./device/taskPausePrompt'),
  createTaskPausePrompt: (actions: typeof mockPromptActions) => {
    mockPromptActions = actions;

    return { close: mockPromptClose, show: mockPromptShow };
  },
}));
jest.mock('./device/promark/promark-data-store', () => ({}));
// LaserType.UV
jest.mock('./device/promark/promark-info', () => ({ getPromarkInfo: () => ({ laserType: 2, watt: 5 }) }));
jest.mock('./version-checker', () => () => ({ meetRequirement: () => false }));

const mockDownloadErrorLog = jest.fn();

jest.mock('./output-error', () => ({ downloadErrorLog: () => mockDownloadErrorLog() }));

const mockAddFcodeMetadata = jest.fn();

jest.mock('@core/helpers/fcode/addFcodeMetadata', () => ({
  addFcodeMetadata: (...args: unknown[]) => mockAddFcodeMetadata(...args),
}));
jest.mock('@core/helpers/rsa-key', () => ({}));
jest.mock('@core/helpers/websocket', () => jest.fn());

import i18n from '@core/helpers/i18n';
import storage from '@core/implementations/storage';
import Websocket from '@core/helpers/websocket';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { Option } from '@core/interfaces/WebSocket';

import Control from './api/control';
import deviceMaster, { getConnectionErrorCode } from './device-master';
import { clearJobRunInfo, getJobRunInfo, setJobRunInfo } from './device/jobRunInfo';

describe('getConnectionErrorCode', () => {
  test('reads the code from every shape a select failure takes', () => {
    // getDeviceClient (Swiftray), e.g. a BeamGo unplugged while connecting
    expect(getConnectionErrorCode(new Error('DISCONNECTED'))).toBe('DISCONNECTED');
    // FLUXGhost
    expect(getConnectionErrorCode({ error: 'TIMEOUT' })).toBe('TIMEOUT');
    expect(getConnectionErrorCode('error: auth_error')).toBe('AUTH_ERROR');
    // An Error carrying an explicit code keeps that code
    expect(getConnectionErrorCode(Object.assign(new Error('x'), { error: 'NOT_FOUND' }))).toBe('NOT_FOUND');
    expect(getConnectionErrorCode(undefined)).toBe('');
    expect(getConnectionErrorCode({ error: ['LIST'] })).toBe('');
  });
});

describe('deviceMaster log downloads share the control queue', () => {
  let control: Control;
  const send = jest.fn();
  const close = jest.fn();
  let transport: Option;
  const status = { st_id: DeviceConstants.status.IDLE };
  const replyToReport = () =>
    control.emit('command-message', { cmd: 'play report', device_status: status, status: 'ok' });
  const finishLog = () => control.emit('command-message', { cmd: 'fetch_log fluxrobotd.log', status: 'ok' });

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    control = new Control('test-device');
    jest.mocked(Websocket).mockImplementation((options) => {
      transport = options;

      return { close, send } as unknown as ReturnType<typeof Websocket>;
    });

    const connecting = control.connect();

    transport.onMessage!({ status: 'connected' });
    await connecting;
    jest.spyOn(deviceMaster, 'getControl').mockResolvedValue(control);
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test('a restart waiting behind a report rechecks the Dashboard before issuing the command', async () => {
    const original = deviceMaster.currentDevice;

    deviceMaster.currentDevice = { control } as unknown as typeof original;

    try {
      const report = deviceMaster.getReport();

      await Promise.resolve();

      let current = true;
      const restart = deviceMaster.restart(undefined, () => current);

      current = false;
      replyToReport();
      await report;
      await Promise.resolve();

      if (send.mock.calls.some(([command]) => command === 'play restart')) {
        control.emit('command-message', { status: 'ok' });
      }

      await expect(restart).rejects.toThrow();
      expect(send.mock.calls).toEqual([['play report']]);
    } finally {
      deviceMaster.currentDevice = original;
    }
  });

  test('a report waits for the final log ok after the binary frame', async () => {
    const onProgress = jest.fn();
    const log = deviceMaster.downloadLog('fluxrobotd.log', onProgress, 10_000);
    const report = deviceMaster.getReport();

    await Promise.resolve();
    expect(send.mock.calls).toEqual([['fetch_log fluxrobotd.log']]);

    const progress = { completed: 4, size: 4, status: 'transfer' };

    control.emit('command-message', progress);
    expect(onProgress).toHaveBeenCalledWith(progress);
    expect(send).toHaveBeenCalledTimes(1);

    const blob = new Blob(['log']);
    const metadata = { mimetype: 'binary', size: 3, status: 'binary' };

    control.emit('command-message', metadata);
    control.emit('command-message', blob);
    await Promise.resolve();
    expect(send.mock.calls).toEqual([['fetch_log fluxrobotd.log']]);
    finishLog();
    expect(await log).toEqual([metadata, blob]);
    expect(send.mock.calls).toEqual([['fetch_log fluxrobotd.log'], ['play report']]);
    replyToReport();
    await expect(report).resolves.toEqual(status);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('a queued log leaves the active report and its progress listener alone', async () => {
    const activeProgress = jest.fn();
    const logProgress = jest.fn();
    const report = deviceMaster.getReport();

    await Promise.resolve();
    control.setProgressListener(activeProgress);

    const log = deviceMaster.downloadLog('fluxrobotd.log', logProgress, 10_000);

    await Promise.resolve();
    expect(send.mock.calls).toEqual([['play report']]);
    control.emit('command-progress', 'active');
    expect(activeProgress).toHaveBeenCalledWith('active');
    expect(logProgress).not.toHaveBeenCalled();

    replyToReport();
    await expect(report).resolves.toEqual(status);
    expect(send.mock.calls).toEqual([['play report'], ['fetch_log fluxrobotd.log']]);
    control.emit('command-progress', 'log');
    expect(logProgress).toHaveBeenCalledWith('log');
    expect(activeProgress).toHaveBeenCalledTimes(1);

    const blob = new Blob(['log']);

    control.emit('command-message', blob);
    finishLog();
    expect((await log)[1]).toBe(blob);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('a multi-file log collection keeps its original control after switching machines', async () => {
    const otherControl = new Control('other-device');
    const otherSend = jest.fn();

    Object.assign(otherControl, { ws: { send: otherSend } });

    const logs = deviceMaster.getLogsTexts(['playerd.log', 'fluxrobotd.log'], undefined, 10_000);

    await jest.advanceTimersByTimeAsync(0);
    expect(send.mock.calls).toEqual([['fetch_log playerd.log']]);

    // Selecting B changes the control returned by DeviceMaster while A's first file is in flight.
    jest.mocked(deviceMaster.getControl).mockResolvedValue(otherControl);

    const first = new Blob(['A player log']);
    const second = new Blob(['A robot log']);

    control.emit('command-message', first);
    control.emit('command-message', { cmd: 'fetch_log playerd.log', status: 'ok' });
    await jest.advanceTimersByTimeAsync(0);
    expect(otherSend).not.toHaveBeenCalled();
    expect(send.mock.calls).toEqual([['fetch_log playerd.log'], ['fetch_log fluxrobotd.log']]);
    control.emit('command-message', second);
    finishLog();

    const result = await logs;

    expect(result['playerd.log'][1]).toBe(first);
    expect(result['fluxrobotd.log'][1]).toBe(second);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('a failed original connection never falls back to the newly selected machine', async () => {
    jest.mocked(deviceMaster.getControl).mockRejectedValueOnce(new Error('A disconnected'));

    const logs = deviceMaster.getLogsTexts(['playerd.log', 'fluxrobotd.log']);

    // Subsequent getControl calls would now succeed on another machine.
    await jest.advanceTimersByTimeAsync(0);
    expect(send).not.toHaveBeenCalled();
    await expect(logs).resolves.toEqual({
      'fluxrobotd.log': ['<fluxrobotd.log not downloaded: Error: A disconnected>\n'],
      'playerd.log': ['<playerd.log not downloaded: Error: A disconnected>\n'],
    });
    expect(send).not.toHaveBeenCalled();
  });

  test('fetchFisheyeParams waits for the command ahead of it', async () => {
    const report = deviceMaster.getReport();
    const params = deviceMaster.fetchFisheyeParams();

    await Promise.resolve();
    expect(send.mock.calls).toEqual([['play report']]);
    replyToReport();
    await expect(report).resolves.toEqual(status);
    expect(send.mock.calls).toEqual([['play report'], ['fetch_fisheye_params']]);
    control.emit('command-message', new Blob([JSON.stringify({ k: [1] })]));
    control.emit('command-message', { cmd: 'fetch_fisheye_params', status: 'ok' });
    await expect(params).resolves.toEqual({ k: [1] });
  });

  test('the queue continues after a terminal log error', async () => {
    const log = deviceMaster.downloadLog('fluxrobotd.log', undefined, 10_000);
    const rejectedLog = expect(log).rejects.toMatchObject({ error: 'NOT_FOUND' });
    const report = deviceMaster.getReport();

    await Promise.resolve();
    control.emit('command-error', { error: 'NOT_FOUND', status: 'error' });
    await rejectedLog;
    expect(send.mock.calls).toEqual([['fetch_log fluxrobotd.log'], ['play report']]);
    replyToReport();
    await expect(report).resolves.toEqual(status);
    expect(close).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  test.each(['transfer', 'final ok'])(
    'a timeout waiting for %s retires the socket and rejects queued commands',
    async (stage) => {
      const log = deviceMaster.downloadLog('fluxrobotd.log', undefined, 10_000);
      const rejectedLog = expect(log).rejects.toMatchObject({ error: 'TIMEOUT' });
      const report = deviceMaster.getReport();
      const reportOutcome = report.then(
        (value) => ({ value }),
        (error: unknown) => ({ error }),
      );

      // DeviceMaster awaits getControl before it adds the log and report tasks.
      await Promise.resolve();

      const nextTask = jest.fn();
      const queued = control.addTask(nextTask);
      const queuedOutcome = queued.then(
        (value) => ({ value }),
        (error: unknown) => ({ error }),
      );

      if (stage === 'final ok') transport.onMessage!(new Blob(['log']));

      await jest.advanceTimersByTimeAsync(10_000);
      await rejectedLog;

      const onMessage = jest.fn();

      control.on('message', onMessage);
      transport.onMessage!({ completed: 3, size: 3, status: 'transfer' });
      transport.onMessage!({ mimetype: 'binary', size: 3, status: 'binary' });
      transport.onMessage!(new Blob(['late log']));
      transport.onMessage!({ cmd: 'fetch_log fluxrobotd.log', status: 'ok' });

      expect(await reportOutcome).toMatchObject({ error: { error: 'TIMEOUT' } });
      expect(await queuedOutcome).toMatchObject({ error: { error: 'TIMEOUT' } });
      expect(nextTask).not.toHaveBeenCalled();
      expect(onMessage).not.toHaveBeenCalled();
      expect(send.mock.calls).toEqual([['fetch_log fluxrobotd.log']]);
      expect(close).toHaveBeenCalledTimes(1);
      expect(control.isConnected).toBe(false);
      await expect(control.addTask(control.report)).rejects.toMatchObject({ error: 'TIMEOUT' });
      expect(jest.getTimerCount()).toBe(0);

      // A new connection is independent of the retired transport, including its late final ok.
      const oldTransport = transport;
      const fresh = new Control('test-device');
      const connecting = fresh.connect();

      transport.onMessage!({ status: 'connected' });
      await connecting;
      jest.mocked(deviceMaster.getControl).mockResolvedValue(fresh);

      const freshReport = deviceMaster.getReport();

      await Promise.resolve();
      oldTransport.onMessage!({ cmd: 'fetch_log fluxrobotd.log', status: 'ok' });
      transport.onMessage!({ cmd: 'play report', device_status: status, status: 'ok' });
      await expect(freshReport).resolves.toEqual(status);
      expect(send.mock.calls).toEqual([['fetch_log fluxrobotd.log'], ['play report']]);
      expect(jest.getTimerCount()).toBe(0);
    },
  );
});

describe('deviceMaster.popConnectionError', () => {
  beforeEach(() => {
    mockPopUp.mockClear();
    mockDownloadErrorLog.mockClear();
  });

  it('offers the bug report when the error is unexpected (#821)', () => {
    deviceMaster.popConnectionError('uuid', ConnectionError.UPDATE_SERIAL_FAILED);

    const alert = mockPopUp.mock.calls[0][0];

    expect(alert.message).toBe(`${i18n.lang.message.unknown_error} (UPDATE_SERIAL_FAILED)`);
    expect(alert.buttonLabels).toEqual([i18n.lang.alert.ok, i18n.lang.topbar.menu.bug_report]);
    expect(alert.primaryButtonIndex).toBe(0);

    alert.callbacks[1]();
    expect(mockDownloadErrorLog).toHaveBeenCalledTimes(1);
  });

  it('keeps the single OK button for an error with its own message', () => {
    deviceMaster.popConnectionError('uuid', ConnectionError.TIMEOUT);

    const alert = mockPopUp.mock.calls[0][0];

    expect(alert.message).toBe(i18n.lang.message.connectionTimeout);
    expect(alert.buttonLabels).toBeUndefined();
  });
});

describe('deviceMaster.takeOnePicture', () => {
  afterEach(() => jest.restoreAllMocks());

  test('a late successful frame belongs only to the camera that requested it', async () => {
    const replacement = { closeWs: jest.fn(), oneShot: jest.fn() };
    const camera = {
      getFisheyeSetting: jest.fn(),
      getRotationAngles: jest.fn(),
      oneShot: jest.fn().mockResolvedValue({ imgBlob: new Blob(['old frame']) }),
    };

    deviceMaster.currentDevice = { camera } as unknown as typeof deviceMaster.currentDevice;

    const pending = deviceMaster.takeOnePicture();

    deviceMaster.currentDevice = { camera: replacement } as unknown as typeof deviceMaster.currentDevice;
    await expect(pending).resolves.toEqual({});
    expect(replacement.closeWs).not.toHaveBeenCalled();
    expect(replacement.oneShot).not.toHaveBeenCalled();
  });

  test('a reconnect failure keeps the first shot error and counts the attempt', async () => {
    const first = new Error('unreadable image');
    const onReconnect = jest.fn();

    deviceMaster.currentDevice = {
      camera: {
        closeWs: jest.fn(),
        getFisheyeSetting: jest.fn(),
        getRotationAngles: jest.fn(),
        oneShot: jest.fn().mockRejectedValue(first),
      },
    } as unknown as typeof deviceMaster.currentDevice;

    const failed = { closeWs: jest.fn(), createWs: jest.fn().mockRejectedValue(new Error('socket lost')) };

    mockNewCamera.mockReturnValueOnce(failed);

    await expect(deviceMaster.takeOnePicture({ onReconnect })).rejects.toBe(first);
    expect(onReconnect).toHaveBeenCalledTimes(1);
    expect(failed.closeWs).toHaveBeenCalledTimes(1);
    expect(deviceMaster.currentDevice?.camera).toBeNull();
  });

  test('a superseded reconnect releases its own socket and never configures or shoots on the replacement', async () => {
    const first = new Error('dropped');
    const replacement = { closeWs: jest.fn(), createWs: jest.fn(), oneShot: jest.fn(), setFisheyeParam: jest.fn() };
    const reconnect = {
      closeWs: jest.fn(),
      createWs: () => deviceMaster.connectCamera(),
    };

    deviceMaster.currentDevice = {
      camera: {
        closeWs: jest.fn(),
        getFisheyeSetting: () => ({ param: {} }),
        getRotationAngles: jest.fn(),
        oneShot: jest.fn().mockRejectedValue(first),
      },
    } as unknown as typeof deviceMaster.currentDevice;
    mockNewCamera.mockReturnValueOnce(reconnect).mockReturnValueOnce(replacement);
    await expect(deviceMaster.takeOnePicture()).rejects.toBe(first);
    expect(reconnect.closeWs).toHaveBeenCalledTimes(1);
    expect(deviceMaster.currentDevice?.camera).toBe(replacement);
    expect(replacement.closeWs).not.toHaveBeenCalled();
    expect(replacement.setFisheyeParam).not.toHaveBeenCalled();
    expect(replacement.oneShot).not.toHaveBeenCalled();
  });

  test('a failure restoring camera settings preserves the first cause and releases only this camera', async () => {
    const first = new Error('camera timeout');
    const fresh = {
      closeWs: jest.fn(),
      createWs: jest.fn(),
      setFisheyeParam: jest.fn().mockRejectedValue(new Error('restore failed')),
    };

    deviceMaster.currentDevice = {
      camera: {
        closeWs: jest.fn(),
        getFisheyeSetting: () => ({ param: {} }),
        getRotationAngles: jest.fn(),
        oneShot: jest.fn().mockRejectedValue(first),
      },
    } as unknown as typeof deviceMaster.currentDevice;
    mockNewCamera.mockReturnValueOnce(fresh);

    await expect(deviceMaster.takeOnePicture()).rejects.toBe(first);
    expect(fresh.closeWs).toHaveBeenCalledTimes(1);
    expect(deviceMaster.currentDevice!.camera).toBeNull();
  });

  test('a reconnect after a failed shot restores the pose check with the parameters', async () => {
    const setting = { param: { v: 4 }, poseCheck: true };
    const restored: string[] = [];
    const makeCamera = (oneShot: jest.Mock) => ({
      closeWs: jest.fn(),
      createWs: jest.fn(),
      getFisheyeSetting: () => setting,
      getRotationAngles: () => undefined,
      oneShot,
      setFisheyeParam: jest.fn(async () => restored.push('param')),
      setPoseCheck: jest.fn(async (enabled: boolean) => restored.push(`pose ${enabled}`)),
    });
    const dropped = makeCamera(jest.fn().mockRejectedValue(new Error('socket closed')));
    const fresh = makeCamera(jest.fn().mockResolvedValue({ imgBlob: new Blob(['jpeg']) }));

    jest.spyOn(console, 'log').mockImplementation(() => {});
    deviceMaster.currentDevice = { camera: dropped } as any;
    mockNewCamera.mockReturnValueOnce(fresh);

    const res = await deviceMaster.takeOnePicture({ timeout: 5 });

    expect(dropped.closeWs).toHaveBeenCalledTimes(1);
    expect(restored).toEqual(['param', 'pose true']);
    expect(fresh.oneShot).toHaveBeenCalledTimes(1);
    expect(res?.imgBlob).toBeInstanceOf(Blob);
  });
});

describe('deviceMaster.setField', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test.each([70, 75, 110, 200])('sends the %i mm work area to the machine unchanged', async (worksize) => {
    const field = { angle: 1, offsetX: 2, offsetY: 3 };
    const control = { addTask: jest.fn().mockResolvedValue(undefined), setField: jest.fn() };

    jest.spyOn(deviceMaster, 'getControl').mockResolvedValue(control as unknown as Control);
    await deviceMaster.setField(worksize, field);

    expect(control.addTask).toHaveBeenCalledWith(control.setField, worksize, field);
  });
});

describe('deviceMaster.go / restart with the lens of the job', () => {
  const lens = {
    field: { angle: 1, offsetX: 2, offsetY: 3 },
    galvoParameters: {
      x: { bulge: 1, scale: 80, skew: 1, trapezoid: 1 },
      y: { bulge: 1, scale: 81, skew: 1, trapezoid: 1 },
    },
    worksize: 200,
  };
  const blob = new Blob(['M2']);
  const makeControl = (startResult: unknown) => {
    const control = {
      addTask: jest.fn(async (fn: unknown) =>
        fn === control.start || fn === control.restart ? startResult : undefined,
      ),
      restart: jest.fn(),
      setProgressListener: jest.fn(),
      start: jest.fn(),
      upload: jest.fn(),
    };

    jest.spyOn(deviceMaster, 'getControl').mockResolvedValue(control as unknown as Control);

    return control;
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('go sends the lens, with the laser source, in the start that follows the upload', async () => {
    const control = makeControl({ success: true });

    await deviceMaster.go(blob, undefined, 12, lens);
    expect(control.addTask.mock.calls).toEqual([
      [control.upload, blob],
      [control.start, 12, { ...lens, laserSource: 'UV' }],
    ]);
  });

  test.each(['queued', 'upload', 'accepted', 'refused'])(
    'a guarded start stays on one queue entry (%s)',
    async (stage) => {
      const original = deviceMaster.currentDevice;
      let current = true;
      const progress = jest.fn();
      const failure = jest.fn();
      const control = {
        addTask: jest.fn(async (task: () => Promise<unknown>) => {
          if (stage === 'queued') current = false;

          return task();
        }),
        setProgressListener: jest.fn(),
        start: jest.fn(async () => ({ error: 'LENS_REJECTED', success: stage !== 'refused' })),
        upload: jest.fn(async () => {
          if (stage === 'upload') current = false;
        }),
      };

      deviceMaster.currentDevice = { control } as unknown as typeof deviceMaster.currentDevice;

      try {
        const start = deviceMaster.go(blob, progress, 12, lens, () => current, failure);

        if (stage === 'accepted') await expect(start).resolves.toBeNull();
        else if (stage === 'refused') await expect(start).rejects.toMatchObject({ error: ['LENS_REJECTED'] });
        else await expect(start).rejects.toThrow('Job start cancelled');

        if (stage === 'refused') expect(failure).toHaveBeenCalledWith('start_rejected');
        else expect(failure).not.toHaveBeenCalled();

        expect(control.addTask).toHaveBeenCalledTimes(1);

        if (stage === 'queued') {
          expect(control.upload).not.toHaveBeenCalled();
        } else {
          expect(control.setProgressListener).toHaveBeenCalledWith(progress);
          expect(control.upload).toHaveBeenCalledWith(blob);
        }

        if (current) expect(control.start).toHaveBeenCalledWith(12, { ...lens, laserSource: 'UV' });
        else expect(control.start).not.toHaveBeenCalled();
      } finally {
        deviceMaster.currentDevice = original;
      }
    },
  );

  test('go without a lens starts as before and does not read the answer', async () => {
    const control = makeControl({ error: 'START_FAILED', success: false });

    await expect(deviceMaster.go(blob, undefined, 12)).resolves.toBeNull();
    expect(control.addTask).toHaveBeenLastCalledWith(control.start, 12, undefined);
  });

  test.each(['JOB_RUNNING', 'LENS_REJECTED', 'START_FAILED'])(
    'go rejects with the reason when the start with a lens is refused: %s',
    async (error) => {
      makeControl({ error, success: false });
      await expect(deviceMaster.go(blob, undefined, 12, lens)).rejects.toMatchObject({ error: [error] });
    },
  );

  test('an answer without success (an older Swiftray) counts as started', async () => {
    makeControl({});
    await expect(deviceMaster.go(blob, undefined, 12, lens)).resolves.toBeNull();
  });

  test('restart sends the lens and rejects when it is refused', async () => {
    const control = makeControl({ success: true });

    await deviceMaster.restart(lens);
    expect(control.addTask).toHaveBeenCalledWith(control.restart, { ...lens, laserSource: 'UV' });

    makeControl({ error: 'JOB_RUNNING', success: false });
    await expect(deviceMaster.restart(lens)).rejects.toMatchObject({ error: ['JOB_RUNNING'] });
  });

  test('startFraming sends the lens and rejects when it is refused', async () => {
    const framingControl = {
      addTask: jest.fn().mockResolvedValue({ success: true }),
      startFraming: jest.fn(),
    };

    jest.spyOn(deviceMaster, 'getControl').mockResolvedValue(framingControl as unknown as Control);
    await deviceMaster.startFraming({ taskCode: 'M2' }, lens);
    expect(framingControl.addTask).toHaveBeenCalledWith(
      framingControl.startFraming,
      { taskCode: 'M2' },
      { ...lens, laserSource: 'UV' },
    );

    framingControl.addTask.mockResolvedValue({ error: 'JOB_RUNNING', success: false });
    await expect(deviceMaster.startFraming({ taskCode: 'M2' }, lens)).rejects.toMatchObject({ error: ['JOB_RUNNING'] });
    // without a lens the answer is not read, as before
    await expect(deviceMaster.startFraming({ taskCode: 'M2' })).resolves.toEqual({
      error: 'JOB_RUNNING',
      success: false,
    });
  });

  test('restart without a lens is unchanged', async () => {
    const control = makeControl({ error: 'START_FAILED', success: false });

    await expect(deviceMaster.restart()).resolves.toEqual({ error: 'START_FAILED', success: false });
    expect(control.addTask).toHaveBeenCalledWith(control.restart, undefined);
  });
});

describe('deviceMaster.waitTillStatusPredicate', () => {
  const { ABORTED, ALARM, COMPLETED, IDLE, PAUSED_FROM_STARTING, RUNNING } = DeviceConstants.status;
  const AIR_ASSIST = ['HARDWARE_ERROR', 'AIR_ASSIST_OUT_OF_RANGE'];
  let reports: Array<{ error?: string | string[]; prog?: number; session?: number; st_id: number }>;
  const control = {
    addTask: jest.fn((fn: () => unknown) => fn()),
    report: jest.fn(async () => ({ device_status: reports.length > 1 ? reports.shift() : reports[0] })),
  };
  /** Run the polls until the wait settles. */
  const settle = async <T>(promise: Promise<T>) => {
    const result = promise.then(
      (value) => ({ value }),
      (error) => ({ error }),
    );

    await jest.advanceTimersByTimeAsync(30_000);

    return result;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    deviceMaster.currentDevice = { info: { serial: 'AA', uuid: 'calibration' } } as typeof deviceMaster.currentDevice;
    jest.spyOn(deviceMaster, 'getControl').mockResolvedValue(control as unknown as Control);
    jest.spyOn(deviceMaster, 'quit').mockResolvedValue(undefined);
    jest.spyOn(deviceMaster, 'resume').mockResolvedValue(undefined);
    jest.spyOn(deviceMaster, 'stop').mockResolvedValue(undefined);
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    deviceMaster.currentDevice = undefined;
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('resolves and quits on completion', async () => {
    const onProgress = jest.fn();

    reports = [{ prog: 0.5, st_id: RUNNING }, { st_id: COMPLETED }];

    expect(await settle(deviceMaster.waitTillStatusPredicate({ onProgress }))).toEqual({ value: null });
    expect(onProgress).toHaveBeenCalledWith(0.5);
    expect(deviceMaster.quit).toHaveBeenCalledTimes(1);
  });

  test('keeps polling through a resumable pause and closes the prompt when resumed elsewhere', async () => {
    reports = [
      { error: AIR_ASSIST, st_id: PAUSED_FROM_STARTING },
      { error: AIR_ASSIST, st_id: PAUSED_FROM_STARTING },
      { st_id: RUNNING },
      { st_id: COMPLETED },
    ];

    expect(await settle(deviceMaster.waitTillStatusPredicate({}))).toEqual({ value: null });
    expect(mockPromptShow).toHaveBeenCalledTimes(2);
    expect(mockPromptShow).toHaveBeenCalledWith(AIR_ASSIST, PAUSED_FROM_STARTING);
    expect(mockPromptClose).toHaveBeenCalled();
  });

  test('never applies the air-assist exception to a replacement session', async () => {
    reports = [
      { session: 3, st_id: RUNNING },
      { error: AIR_ASSIST, session: 4, st_id: PAUSED_FROM_STARTING },
      { session: 4, st_id: COMPLETED },
    ];

    expect(await settle(deviceMaster.waitTillStatusPredicate({}))).toEqual({
      error: new Error(i18n.lang.message.unable_to_get_task_status),
    });
    expect(mockPromptShow).not.toHaveBeenCalled();
    expect(deviceMaster.quit).not.toHaveBeenCalled();
  });

  test('a prompt cannot act on a newly selected device', async () => {
    reports = [{ error: AIR_ASSIST, session: 3, st_id: PAUSED_FROM_STARTING }];

    const waiting = deviceMaster.waitTillStatusPredicate({});

    await jest.advanceTimersByTimeAsync(1000);
    deviceMaster.currentDevice = { info: { uuid: 'another' } } as typeof deviceMaster.currentDevice;
    await mockPromptActions.onResume();
    await mockPromptActions.onStop();
    expect(deviceMaster.resume).not.toHaveBeenCalled();
    expect(deviceMaster.stop).not.toHaveBeenCalled();
    expect(await settle(waiting)).toEqual({ error: new Error(i18n.lang.message.unable_to_get_task_status) });
  });

  test('prompt actions resume or stop the task', async () => {
    reports = [{ error: AIR_ASSIST, st_id: PAUSED_FROM_STARTING }, { st_id: ABORTED }];

    const waiting = deviceMaster.waitTillStatusPredicate({});

    await mockPromptActions.onResume();
    expect(deviceMaster.resume).toHaveBeenCalledTimes(1);

    // stopping from the prompt is a plain abort, whatever error is still reported
    await mockPromptActions.onStop();
    reports = [{ error: AIR_ASSIST, st_id: ABORTED }];
    expect(await settle(waiting)).toEqual({ error: [] });
    expect(deviceMaster.stop).toHaveBeenCalledTimes(1);
  });

  test('rejects with the error when the task cannot go on', async () => {
    reports = [{ st_id: RUNNING }, { error: ['HARDWARE_ERROR', 'FIRE_DETECTED'], st_id: ALARM }];
    expect(await settle(deviceMaster.waitTillStatusPredicate({}))).toEqual({
      error: ['HARDWARE_ERROR', 'FIRE_DETECTED'],
    });

    reports = [{ error: 'HARDWARE_ERROR', st_id: ABORTED }];
    expect(await settle(deviceMaster.waitTillStatusPredicate({}))).toEqual({ error: ['HARDWARE_ERROR'] });
    expect(deviceMaster.quit).not.toHaveBeenCalled();
  });

  test('resolves when the task went back to idle after running', async () => {
    reports = [{ st_id: IDLE }, { st_id: RUNNING }, { st_id: IDLE }];
    expect(await settle(deviceMaster.waitTillStatusPredicate({}))).toEqual({ value: null });
  });

  test('a failed report is retried', async () => {
    reports = [{ st_id: RUNNING }, { st_id: COMPLETED }];

    const getControl = jest.mocked(deviceMaster.getControl);

    // 9 misses, a report, then 9 more: the count restarts after every report
    for (let i = 0; i < 9; i += 1) getControl.mockRejectedValueOnce(new Error('disconnected'));

    getControl.mockResolvedValueOnce(control as unknown as Control);

    for (let i = 0; i < 9; i += 1) getControl.mockRejectedValueOnce(new Error('disconnected'));

    expect(await settle(deviceMaster.waitTillStatusPredicate({}))).toEqual({ value: null });
  });

  test('rejects when the report cannot be read 10 times in a row', async () => {
    reports = [{ st_id: RUNNING }];
    jest.mocked(deviceMaster.getControl).mockRejectedValue(new Error('disconnected'));

    const result = (await settle(deviceMaster.waitTillStatusPredicate({}))) as { error: Error };

    expect(result.error).toEqual(new Error(i18n.lang.message.unable_to_get_task_status));
    expect(deviceMaster.getControl).toHaveBeenCalledTimes(10);
    expect(deviceMaster.quit).not.toHaveBeenCalled();
  });
});

describe('deviceMaster.doCalibration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    deviceMaster.currentDevice = { info: { version: '5.0.0' } } as typeof deviceMaster.currentDevice;
    jest.spyOn(deviceMaster, 'stop').mockResolvedValue(undefined);
    jest.spyOn(deviceMaster, 'go').mockResolvedValue(null);
    jest.spyOn(deviceMaster, 'waitTillStatusPredicate').mockResolvedValue(null);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    deviceMaster.currentDevice = undefined;
  });

  test('uploads the task with the air assist warning ignored', async () => {
    const blob = new Blob(['task']);
    const patched = new Blob(['patched task']);

    mockAddFcodeMetadata.mockResolvedValue(patched);
    await deviceMaster.doCalibration({ blob, onProgress: jest.fn() });

    expect(mockAddFcodeMetadata).toHaveBeenCalledWith(blob, { IGNORE_AIR_ASSIST_WARNING: '1' });
    expect(deviceMaster.go).toHaveBeenCalledWith(patched, undefined, undefined, undefined);
  });

  test('passes the lens of the task on to the start', async () => {
    const lens = {
      field: { angle: 0, offsetX: 0, offsetY: 0 },
      galvoParameters: {
        x: { bulge: 1, scale: 100, skew: 1, trapezoid: 1 },
        y: { bulge: 1, scale: 100, skew: 1, trapezoid: 1 },
      },
      worksize: 110,
    };
    const patched = new Blob(['patched task']);

    mockAddFcodeMetadata.mockResolvedValue(patched);
    await deviceMaster.doCalibration({ blob: new Blob(['task']), lens, onProgress: jest.fn() });
    expect(deviceMaster.go).toHaveBeenCalledWith(patched, undefined, undefined, lens);
  });

  test('passes the task time on to the start, so that Swiftray can report the progress', async () => {
    const patched = new Blob(['patched task']);

    mockAddFcodeMetadata.mockResolvedValue(patched);
    await deviceMaster.doCalibration({ blob: new Blob(['task']), onProgress: jest.fn(), taskTime: 95 });
    expect(deviceMaster.go).toHaveBeenCalledWith(patched, undefined, 95, undefined);
  });
});

describe('deviceMaster job notifications', () => {
  const mockNotification = jest.fn();
  const originalNotification = window.Notification;
  const finishJob = (uuid: string) => {
    const running = [{ name: 'machine', st_id: DeviceConstants.status.RUNNING, uuid }];
    const completed = [{ name: 'machine', st_id: DeviceConstants.status.COMPLETED, uuid }];

    (deviceMaster as any).discoveredDevices = running;
    deviceMaster.scanDeviceError(running as any);
    (deviceMaster as any).discoveredDevices = completed;
    deviceMaster.scanDeviceError(completed as any);
  };

  beforeEach(() => {
    jest.clearAllMocks();
    storage.set('notification', true);
    window.Notification = Object.assign(mockNotification, {
      permission: 'granted',
      requestPermission: jest.fn(),
    }) as unknown as typeof Notification;
  });

  afterEach(() => {
    storage.removeAt('notification');
    (deviceMaster as any).discoveredDevices = [];
    window.Notification = originalNotification;
  });

  test('notifies when a job finishes and permission was granted', () => {
    finishJob('notify-granted');
    expect(mockNotification).toHaveBeenCalledTimes(1);
    expect(mockNotification).toHaveBeenCalledWith('machine', {
      body: i18n.lang.device.completed,
      icon: 'img/icon-home-s.png',
    });
    expect(window.Notification.requestPermission).not.toHaveBeenCalled();
  });

  test.each(['default', 'denied'])('does not notify or ask for permission when it is %s', (permission) => {
    (window.Notification as any).permission = permission;
    finishJob(`notify-${permission}`);
    expect(mockNotification).not.toHaveBeenCalled();
    expect(window.Notification.requestPermission).not.toHaveBeenCalled();
  });

  test('does not notify when the setting is off', () => {
    storage.set('notification', false);
    finishJob('notify-off');
    expect(mockNotification).not.toHaveBeenCalled();
  });

  describe('with run details', () => {
    const scan = (uuid: string, st_id: number, extra: Record<string, unknown> = {}) => {
      const devices = [{ error_label: '', name: 'machine', st_id, uuid, ...extra }];

      (deviceMaster as any).discoveredDevices = devices;
      deviceMaster.scanDeviceError(devices as any);
    };
    const runAndEnd = (uuid: string, endStatus: number, extra: Record<string, unknown> = {}) => {
      scan(uuid, DeviceConstants.status.RUNNING);
      scan(uuid, endStatus, extra);
    };
    let originalFlux: typeof window.FLUX;

    beforeEach(() => {
      originalFlux = window.FLUX;
      jest.spyOn(Date, 'now').mockReturnValue(1_000_000 + 252_000);
    });

    afterEach(() => {
      window.FLUX = originalFlux;
      jest.restoreAllMocks();
    });

    test('says status, elapsed time and file name, then forgets the finished run', () => {
      setJobRunInfo('run-completed', { fileName: 'Sign', startedAt: 1_000_000 });
      runAndEnd('run-completed', DeviceConstants.status.COMPLETED);

      expect(mockNotification).toHaveBeenCalledWith('machine', {
        body: 'Completed · 4 m 12 s elapsed · Sign',
        icon: 'img/icon-home-s.png',
      });
      expect(getJobRunInfo('run-completed')).toBeUndefined();
    });

    test('uses the untitled name it was given and forgets an aborted run', () => {
      setJobRunInfo('run-aborted', { fileName: i18n.lang.topbar.untitled, startedAt: 1_000_000 });
      runAndEnd('run-aborted', DeviceConstants.status.ABORTED);

      expect(mockNotification).toHaveBeenCalledWith('machine', {
        body: `Aborted · 4 m 12 s elapsed · ${i18n.lang.topbar.untitled}`,
        icon: 'img/icon-home-s.png',
      });
      expect(getJobRunInfo('run-aborted')).toBeUndefined();
    });

    test('says only the status for a job started elsewhere', () => {
      clearJobRunInfo('run-elsewhere');
      runAndEnd('run-elsewhere', DeviceConstants.status.COMPLETED);

      expect(mockNotification).toHaveBeenCalledWith('machine', { body: 'Completed', icon: 'img/icon-home-s.png' });
    });

    test('keeps the run details over a pause from an error', () => {
      setJobRunInfo('run-paused', { startedAt: 1_000_000 });
      runAndEnd('run-paused', DeviceConstants.status.PAUSED_FROM_RUNNING, { error_label: 'LID_OPENED' });

      expect(mockNotification).toHaveBeenCalledWith('machine', {
        body: 'Paused from error · 4 m 12 s elapsed',
        icon: 'img/icon-home-s.png',
      });
      expect(getJobRunInfo('run-paused')).toEqual({ startedAt: 1_000_000 });
    });

    test('forgets a finished run even when no notification is shown', () => {
      storage.set('notification', false);
      setJobRunInfo('run-silent', { fileName: 'Sign', startedAt: 1_000_000 });
      runAndEnd('run-silent', DeviceConstants.status.COMPLETED);

      expect(mockNotification).not.toHaveBeenCalled();
      expect(getJobRunInfo('run-silent')).toBeUndefined();
    });

    test('uses the web icon in the web app', () => {
      window.FLUX = { ...originalFlux, version: 'web' } as typeof window.FLUX;
      runAndEnd('run-web', DeviceConstants.status.COMPLETED);

      expect(mockNotification).toHaveBeenCalledWith('machine', { body: 'Completed', icon: 'img/icon.png' });
    });

    test('a throwing Notification constructor does not stop the scan', () => {
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      mockNotification.mockImplementationOnce(() => {
        throw new TypeError('Illegal constructor');
      });

      expect(() => runAndEnd('run-throws', DeviceConstants.status.COMPLETED)).not.toThrow();
      expect(console.warn).toHaveBeenCalled();
    });
  });
});

describe('deviceMaster stale connections', () => {
  const original = deviceMaster.currentDevice;

  beforeEach(() => jest.clearAllMocks());

  afterEach(() => {
    deviceMaster.currentDevice = original;
    jest.restoreAllMocks();
  });

  test('a close from the previous socket cannot close a replacement selected for the same UUID', async () => {
    const sockets: Option[] = [];
    const close = jest.fn();

    jest.mocked(Websocket).mockImplementation((options) => {
      sockets.push(options);

      return { close, send: jest.fn() } as unknown as ReturnType<typeof Websocket>;
    });

    const device = { model: 'fbm1', uuid: 'late-close' } as IDeviceInfo;
    const select = async () => {
      const selecting = deviceMaster.select(device);

      sockets.at(-1)!.onMessage!({ status: 'connected' });
      await expect(selecting).resolves.toMatchObject({ success: true });
    };

    await select();
    deviceMaster.closeConnection(device.uuid);
    await select();

    const replacement = deviceMaster.currentDevice!.control;

    close.mockClear();
    sockets[0].onClose!(new CloseEvent('close'));
    expect(deviceMaster.currentDevice!.control).toBe(replacement);
    expect(close).not.toHaveBeenCalled();
  });

  test('switching machines during socket shutdown cancels the old reconnect', async () => {
    const select = jest.spyOn(deviceMaster, 'select').mockResolvedValue({ success: true });

    deviceMaster.currentDevice = {
      control: { killSelf: jest.fn().mockResolvedValue(null) },
      info: { uuid: 'reconnecting' },
    } as unknown as typeof original;

    const pending = deviceMaster.reconnect();

    deviceMaster.currentDevice = { info: { uuid: 'replacement' } } as typeof original;
    await expect(pending).resolves.toMatchObject({ success: false });
    expect(select).not.toHaveBeenCalled();
  });
});

describe('deviceMaster.select progress overlays', () => {
  const progressIds = () => mockOpenNonstopProgress.mock.calls.map(([args]) => args.id);
  let createSocket: jest.SpyInstance;

  const makeDevice = (uuid: string, extra: Record<string, unknown> = {}) => {
    const deviceInfo = { model: 'fbm1', name: 'machine', uuid, ...extra } as any;

    (deviceMaster as any).discoveredDevices = [deviceInfo];

    return deviceInfo;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(deviceMaster as any, 'setDeviceControlDefaultCloseListener').mockImplementation(() => {});
    createSocket = jest.spyOn(deviceMaster as any, 'createDeviceControlSocket');
    // a raw-mode control skips machine linking after the selection
    createSocket.mockResolvedValue({ getMode: () => 'raw' });
    mockTouchSend.mockImplementation((callbacks: { onSuccess: (data: unknown) => void }) => callbacks.onSuccess({}));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    (deviceMaster as any).discoveredDevices = [];
  });

  test('shows the connecting progress by default', async () => {
    const res = await deviceMaster.select(makeDevice('progress-default'));

    expect(res.success).toBe(true);
    expect(progressIds()).toEqual(['select-device']);
  });

  test('connects without the progress when showProgress is false', async () => {
    const res = await deviceMaster.select(makeDevice('progress-hidden'), { showProgress: false });

    expect(res.success).toBe(true);
    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
  });

  test('swiftray machines follow the same option', async () => {
    const createSwiftraySocket = jest.spyOn(deviceMaster as any, 'createDeviceControlSocketSwiftray');

    createSwiftraySocket.mockRejectedValue({ error: 'TIMEOUT' });
    await deviceMaster.select(makeDevice('swiftray-default', { source: 'swiftray' }));
    expect(progressIds()).toEqual(['select-device']);
    // the connection error is still reported
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    jest.clearAllMocks();
    await deviceMaster.select(makeDevice('swiftray-hidden', { source: 'swiftray' }), { showProgress: false });
    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });

  test('authenticates after AUTH_ERROR with the progress by default', async () => {
    createSocket.mockRejectedValueOnce({ error: 'AUTH_ERROR' });

    const res = await deviceMaster.select(makeDevice('auth-default'));

    expect(res.success).toBe(true);
    expect(mockTouchSend).toHaveBeenCalledTimes(1);
    expect(progressIds()).toEqual(['select-device', 'select-device', 'device-master-auth', 'select-device']);
  });

  test('authenticates after AUTH_ERROR without any progress when showProgress is false', async () => {
    createSocket.mockRejectedValueOnce({ error: 'AUTH_ERROR' });

    const res = await deviceMaster.select(makeDevice('auth-hidden'), { showProgress: false });

    expect(res.success).toBe(true);
    expect(mockTouchSend).toHaveBeenCalledTimes(1);
    expect(createSocket).toHaveBeenCalledTimes(2);
    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
  });

  test('still asks for the machine password when showProgress is false', async () => {
    createSocket.mockRejectedValueOnce({ error: 'AUTH_ERROR' });
    mockShowInputLightbox.mockImplementation((_id: string, { onSubmit }: { onSubmit: (pw: string) => void }) =>
      onSubmit('password'),
    );

    const res = await deviceMaster.select(makeDevice('auth-password', { password: true }), { showProgress: false });

    expect(mockShowInputLightbox).toHaveBeenCalledTimes(1);
    expect(mockShowInputLightbox.mock.calls[0][0]).toBe('auth');
    expect(mockTouchSend).toHaveBeenCalledTimes(1);
    expect(mockTouchSend.mock.calls[0][2]).toBe('password');
    expect(res.success).toBe(true);
    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
  });
});

describe('deviceMaster.select with a cancellable connection wait', () => {
  type Deferred<T> = { promise: Promise<T>; reject: (e: unknown) => void; resolve: (v: T) => void };

  const deferred = <T>(): Deferred<T> => {
    let resolve!: (v: T) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });

    return { promise, reject, resolve };
  };
  const makeInfo = (id: string) =>
    ({ model: 'fbm1', name: `Machine ${id}`, serial: `SN-${id}`, source: 'h2h', uuid: `uuid-${id}` }) as any;
  const makeSocket = () => ({
    getMode: () => '',
    isConnected: true,
    killSelf: jest.fn(),
    on: jest.fn(),
    removeAllListeners: jest.fn(),
  });
  const flush = async () => {
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
  };
  /** the onCancel the progress got when Cancel was revealed */
  const revealedCancel = () => mockProgressUpdate.mock.calls.find(([, args]) => args.onCancel)?.[1].onCancel;
  let createSocket: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    (deviceMaster as any).currentDevice = null;
    (deviceMaster as any).deviceConnections = new Map();
    createSocket = jest.spyOn(deviceMaster as any, 'createDeviceControlSocket');
    mockTryMachineLinking.mockResolvedValue(false);
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test('Cancel appears after 3 s, not before, and resolves cancelled at once with no error', async () => {
    const socket = deferred<any>();

    createSocket.mockReturnValue(socket.promise);

    const selecting = deviceMaster.select(makeInfo('a'), { cancellable: true });

    await flush();
    jest.advanceTimersByTime(2999);
    expect(revealedCancel()).toBeUndefined();
    jest.advanceTimersByTime(1);
    // no known address: the generic line comes with Cancel
    expect(mockProgressUpdate).toHaveBeenCalledWith('select-device', {
      onCancel: expect.any(Function),
      slowHint: i18n.lang.alert.taking_longer_than_usual,
    });

    revealedCancel()();
    await expect(selecting).resolves.toEqual({ cancelled: true, success: false });
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockTryMachineLinking).not.toHaveBeenCalled();
    expect(deviceMaster.currentDevice).toBeNull();
  });

  test('a socket opening after Cancel is closed and never selected', async () => {
    const socket = deferred<any>();
    const lateSocket = makeSocket();

    createSocket.mockReturnValue(socket.promise);

    const selecting = deviceMaster.select(makeInfo('a'), { cancellable: true });

    await flush();
    jest.advanceTimersByTime(3000);
    revealedCancel()();
    await selecting;

    socket.resolve(lateSocket);
    await flush();
    expect(lateSocket.killSelf).toHaveBeenCalledTimes(1);
    expect(deviceMaster.currentDevice).toBeNull();
    expect((deviceMaster as any).deviceConnections.get('uuid-a').control).toBeNull();
    expect(mockTryMachineLinking).not.toHaveBeenCalled();
  });

  test('a late error of a cancelled attempt shows nothing', async () => {
    const socket = deferred<any>();

    createSocket.mockReturnValue(socket.promise);

    const selecting = deviceMaster.select(makeInfo('a'), { cancellable: true });

    await flush();
    jest.advanceTimersByTime(3000);
    revealedCancel()();
    await selecting;

    socket.reject({ error: 'TIMEOUT' });
    await flush();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test('a late result of a cancelled attempt cannot touch the next attempt', async () => {
    const first = deferred<any>();
    const second = deferred<any>();
    const lateSocket = makeSocket();
    const goodSocket = makeSocket();

    createSocket.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const cancelledAttempt = deviceMaster.select(makeInfo('a'), { cancellable: true });

    await flush();
    jest.advanceTimersByTime(3000);
    revealedCancel()();
    await cancelledAttempt;

    mockProgressPopById.mockClear();
    mockProgressUpdate.mockClear();

    const retry = deviceMaster.select(makeInfo('b'), { cancellable: true });

    await flush();
    expect(mockOpenNonstopProgress).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'select-device' }));
    mockProgressPopById.mockClear();

    // the first machine answers late, successfully
    first.resolve(lateSocket);
    await flush();
    expect(lateSocket.killSelf).toHaveBeenCalledTimes(1);
    expect(mockProgressPopById).not.toHaveBeenCalled();
    expect(mockProgressUpdate).not.toHaveBeenCalled();
    expect(deviceMaster.currentDevice).toBeNull();

    second.resolve(goodSocket);
    await expect(retry).resolves.toEqual({ isDeviceChanged: true, success: true });
    expect(deviceMaster.currentDevice?.info.uuid).toBe('uuid-b');
    expect(deviceMaster.currentDevice?.control).toBe(goodSocket);
    expect(goodSocket.killSelf).not.toHaveBeenCalled();
  });

  test('a connection that succeeds after Cancel appeared takes Cancel away again', async () => {
    const socket = deferred<any>();

    createSocket.mockReturnValue(socket.promise);

    const selecting = deviceMaster.select(makeInfo('a'), { cancellable: true });

    await flush();
    jest.advanceTimersByTime(3000);
    socket.resolve(makeSocket());
    await expect(selecting).resolves.toEqual({ isDeviceChanged: true, success: true });
    expect(mockProgressUpdate).toHaveBeenLastCalledWith('select-device', { onCancel: undefined, slowHint: undefined });
  });

  test.each([
    ['a network address', { ipaddr: '192.168.1.20' }, () => i18n.lang.message.connecting_slow_network],
    ['a USB address', { ipaddr: '10.55.0.1' }, () => i18n.lang.message.connecting_slow_usb],
  ])('the slow wait on %s shows its connection hint with Cancel', async (_, extra, getHint) => {
    const socket = deferred<any>();

    createSocket.mockReturnValue(socket.promise);

    const selecting = deviceMaster.select({ ...makeInfo('a'), ...extra }, { cancellable: true });

    await flush();
    jest.advanceTimersByTime(2999);
    expect(mockProgressUpdate).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(mockProgressUpdate).toHaveBeenCalledWith('select-device', {
      onCancel: expect.any(Function),
      slowHint: getHint(),
    });

    socket.resolve(makeSocket());
    await selecting;
  });

  test('other callers keep the non-cancellable wait', async () => {
    const socket = deferred<any>();

    createSocket.mockReturnValue(socket.promise);

    const selecting = deviceMaster.select(makeInfo('a'));

    await flush();
    jest.advanceTimersByTime(10000);
    expect(mockProgressUpdate).not.toHaveBeenCalled();
    socket.resolve(makeSocket());
    await expect(selecting).resolves.toEqual({ isDeviceChanged: true, success: true });
  });

  test('reports when the linking prompt was shown', async () => {
    createSocket.mockResolvedValue(makeSocket());
    mockTryMachineLinking.mockResolvedValue(true);

    await expect(deviceMaster.select(makeInfo('a'), { cancellable: true })).resolves.toEqual({
      isDeviceChanged: true,
      linkPromptShown: true,
      success: true,
    });
  });
});

describe('deviceMaster.goFromFile', () => {
  it.each([true, false])('checks the original session after selecting the file (valid %s)', async (valid) => {
    let current = true;
    const control = {
      addTask: jest.fn((task: () => Promise<unknown>) => task()),
      select: jest.fn(async () => {
        current = valid;

        return { status: 'ok' };
      }),
      start: jest.fn(async () => ({ status: 'ok' })),
    };

    deviceMaster.currentDevice = { control } as unknown as typeof deviceMaster.currentDevice;

    const result = await deviceMaster.goFromFile('SD/Recent', 'A.fc', () => current);

    expect(control.addTask).toHaveBeenCalledTimes(1);
    expect(control.select).toHaveBeenCalledWith(['SD/Recent'], 'A.fc');
    expect(control.start).toHaveBeenCalledTimes(valid ? 1 : 0);
    expect(result).toEqual({ status: valid ? 'ok' : 'error' });
  });
});

describe('deviceMaster.streamCamera', () => {
  it('closes only the original socket when a new stream opens before the old request settles', async () => {
    let release!: () => void;
    const first = {
      closeWs: jest.fn(),
      createWs: () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
      getLiveStreamSource: jest.fn(),
    };
    const second = {
      closeWs: jest.fn(),
      createWs: jest.fn(),
      getLiveStreamSource: jest.fn(() => 'current'),
    };
    const controller = new AbortController();

    deviceMaster.currentDevice = { cameraNeedsFlip: false, info: {} } as typeof deviceMaster.currentDevice;
    mockNewCamera.mockReturnValueOnce(first).mockReturnValueOnce(second);

    const pending = deviceMaster.streamCamera(true, controller.signal);

    await expect(deviceMaster.streamCamera()).resolves.toBe('current');
    controller.abort();
    release();
    await expect(pending).rejects.toThrow('cancelled');
    expect(first.closeWs).toHaveBeenCalledTimes(1);
    expect(first.getLiveStreamSource).not.toHaveBeenCalled();
    expect(second.closeWs).not.toHaveBeenCalled();
    expect(deviceMaster.currentDevice?.camera).toBe(second);
  });
});
