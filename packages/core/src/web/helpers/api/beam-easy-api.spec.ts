jest.mock('@core/app/actions/beambox/export-funcs', () => ({}));
jest.mock('@core/app/svgedit/operations/import/importBvg', () => ({ importBvgString: jest.fn() }));
jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { register: jest.fn() } }));

const mockCalculated = new Blob(['task B']);

jest.mock('@core/helpers/api/svg-laser-parser', () => () => ({
  getTaskCode: (_names: string[], options: { onFinished: (blob: Blob, time: number) => void }) =>
    options.onFinished(mockCalculated, 42),
}));

const mockGo = jest.fn();
const makeConnection = (info: { model: string; name: string; serial: string; uuid: string }) => ({
  control: {},
  info: { ...info },
});
let mockConnection: ReturnType<typeof makeConnection>;

jest.mock('@core/helpers/device-master', () => ({
  get currentDevice() {
    return mockConnection;
  },
  go: (...args: unknown[]) => mockGo(...args),
}));

const mockAccept = jest.fn();
const mockFail = jest.fn();
const mockStageDispatch = jest.fn();

jest.mock('@core/helpers/job-history/capture', () => ({
  stageDispatch: (...args: unknown[]) => mockStageDispatch(...args),
}));

const mockBeginRun = jest.fn();

jest.mock('@core/helpers/maintenance/runTracker', () => ({
  beginRun: (...args: unknown[]) => mockBeginRun(...args),
}));

import { DeviceOperationEvents } from '@core/app/constants/deviceEvents';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { tryLaunch } from '@core/helpers/job-history/locks';

import EasyManipulator from './beam-easy-api';

const handle = { accept: mockAccept, fail: mockFail, id: 'HOST-run' };

beforeEach(() => {
  jest.clearAllMocks();
  mockGo.mockResolvedValue(undefined);
  mockStageDispatch.mockResolvedValue(handle);
});

describe('Easy API start and job history', () => {
  const device = { model: 'fbb2', name: 'Bench B', serial: 'FAKESERIAL01', uuid: 'fake-uuid-01' };
  const taskCodeBlob = new Blob(['task']);

  const createManipulator = () => {
    const manipulator = new EasyManipulator();

    mockConnection = makeConnection(device);
    Object.assign(manipulator, { bvg: 'loaded', device: { ...device }, taskCodeBlob });

    return manipulator;
  };

  test('a synchronous CALCULATED listener starts the just-calculated task', async () => {
    const manipulator = createManipulator();
    let started!: Promise<boolean>;

    manipulator.on('CALCULATED', () => {
      started = manipulator.start();
    });

    await expect(manipulator.calculate()).resolves.toEqual({ success: true, timeCost: 42 });
    await expect(started).resolves.toBe(true);
    expect(mockStageDispatch.mock.calls[0][0].bytes).toBe(mockCalculated);
    expect(mockGo.mock.calls[0][0]).toBe(mockCalculated);
  });

  test('another calculation during staging cannot change the bytes of the pending start', async () => {
    const manipulator = createManipulator();

    mockStageDispatch.mockImplementationOnce(async () => {
      await manipulator.calculate();

      return handle;
    });

    await expect(manipulator.start()).resolves.toBe(true);
    expect(mockStageDispatch.mock.calls[0][0].bytes).toBe(taskCodeBlob);
    expect(mockGo.mock.calls[0][0]).toBe(taskCodeBlob);
    await expect(manipulator.start()).resolves.toBe(true);
    expect(mockGo.mock.calls[1][0]).toBe(mockCalculated);
  });

  test.each(['selection', 'serial', 'uuid', 'control', 'connection'])(
    'discards a staged start after %s changed',
    async (change) => {
      const manipulator = createManipulator();
      const onError = jest.fn();

      manipulator.on('ERROR', onError);
      mockStageDispatch.mockImplementationOnce(async () => {
        if (change === 'selection') Object.assign(manipulator, { device: { ...device, uuid: 'other' } });

        if (change === 'serial') mockConnection.info.serial = 'other';

        if (change === 'uuid') mockConnection.info.uuid = 'other';

        if (change === 'control') mockConnection.control = {};

        if (change === 'connection') mockConnection = { ...mockConnection };

        return handle;
      });

      await expect(manipulator.start()).resolves.toBe(false);
      expect(mockGo).not.toHaveBeenCalled();
      expect(mockFail).toHaveBeenCalledTimes(1);
      expect(mockAccept).not.toHaveBeenCalled();
      expect(mockBeginRun).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledTimes(1);
    },
  );

  test('an accepted start belongs to the original device even if selection changes before the reply', async () => {
    const manipulator = createManipulator();
    const jobStarted = jest.fn();

    eventEmitterFactory.createEventEmitter('device').once(DeviceOperationEvents.JobStarted, jobStarted);
    mockGo.mockImplementationOnce(async () => {
      Object.assign(manipulator, { device: { ...device, uuid: 'other' } });
    });

    await expect(manipulator.start()).resolves.toBe(true);
    expect(jobStarted).toHaveBeenCalledWith(device);
    expect(mockBeginRun).toHaveBeenCalledWith(device);
    expect(mockAccept).toHaveBeenCalledTimes(1);
  });

  test('another entry point launching on the same machine prevents staging', async () => {
    const manipulator = createManipulator();

    await tryLaunch(device, async () => {
      await expect(manipulator.start()).resolves.toBe(false);
    });
    expect(mockStageDispatch).not.toHaveBeenCalled();
    expect(mockGo).not.toHaveBeenCalled();
  });

  test('records the start as an API send, keeping progress and the true result', async () => {
    const manipulator = createManipulator();
    const uploading = jest.fn();

    manipulator.on('UPLOADING', uploading);
    mockGo.mockImplementation(async (_blob: Blob, onProgress: (progress: unknown) => void) => onProgress({ step: 1 }));

    expect(await manipulator.start()).toBe(true);
    expect(mockStageDispatch).toHaveBeenCalledWith({
      bytes: taskCodeBlob,
      device,
      kind: 'job',
      name: '',
      origin: 'api',
    });
    expect(mockStageDispatch.mock.invocationCallOrder[0]).toBeLessThan(mockGo.mock.invocationCallOrder[0]);
    expect(uploading).toHaveBeenCalledWith({ detail: { progress: { step: 1 } } });
    expect(mockAccept).toHaveBeenCalledTimes(1);
  });

  test('a failed start is handed to history and still reported as before', async () => {
    const manipulator = createManipulator();
    const onError = jest.fn();
    const error = { error: ['START_FAILED'] };

    manipulator.on('ERROR', onError);
    mockGo.mockRejectedValue(error);

    expect(await manipulator.start()).toBe(false);
    expect(mockFail).toHaveBeenCalledWith(error);
    expect(onError).toHaveBeenCalledWith({ detail: { error } });
    expect(mockAccept).not.toHaveBeenCalled();
  });
});

describe('EasyManipulator.start and the maintenance usage counter', () => {
  const device = { model: 'fbb2', name: 'Lab', serial: 'FBB2TEST0006', uuid: 'uuid-6' };

  const manipulator = () => {
    const easy = new EasyManipulator();

    mockConnection = makeConnection(device);
    Object.assign(easy, { device, taskCodeBlob: new Blob(['task']) });

    return easy;
  };

  it('begins an attributed run when the machine accepts the start, keeping the boolean result', async () => {
    mockGo.mockResolvedValue(undefined);

    await expect(manipulator().start()).resolves.toBe(true);
    expect(mockBeginRun).toHaveBeenCalledWith(device);
  });

  it('begins no run when the start fails', async () => {
    mockGo.mockRejectedValue(new Error('refused'));

    const easy = manipulator();
    const onError = jest.fn();

    easy.addEventListener('ERROR', onError);

    await expect(easy.start()).resolves.toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(mockBeginRun).not.toHaveBeenCalled();
  });
});

describe('EasyManipulator.start with both job history and the usage counter', () => {
  const device = { model: 'fbb2', name: 'Lab', serial: 'FBB2TEST0006', uuid: 'uuid-6' };

  const manipulator = () => {
    const easy = new EasyManipulator();

    mockConnection = makeConnection(device);
    Object.assign(easy, { device, taskCodeBlob: new Blob(['task']) });

    return easy;
  };

  it('publishes the accepted start to history and begins one usage run for it', async () => {
    mockGo.mockResolvedValue(undefined);

    await expect(manipulator().start()).resolves.toBe(true);
    expect(mockAccept).toHaveBeenCalledTimes(1);
    expect(mockBeginRun).toHaveBeenCalledTimes(1);
    expect(mockBeginRun).toHaveBeenCalledWith(device);
  });

  it('hands a refused start to history and begins no usage run', async () => {
    const error = new Error('refused');

    mockGo.mockRejectedValue(error);

    await expect(manipulator().start()).resolves.toBe(false);
    expect(mockFail).toHaveBeenCalledWith(error);
    expect(mockBeginRun).not.toHaveBeenCalled();
  });
});
