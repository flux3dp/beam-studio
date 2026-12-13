const mockPrepare = jest.fn();
const mockImport = jest.fn();
const mockRegister = jest.fn();

jest.mock('@core/app/actions/beambox/export-funcs', () => ({
  prepareFileWrappedFromSvgStringAndThumbnail: () => mockPrepare(),
}));
jest.mock('@core/app/svgedit/operations/import/importBvg', () => ({
  importBvgString: (bvg: string) => mockImport(bvg),
}));
jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { register: (...args: unknown[]) => mockRegister(...args) },
}));

const mockCalculated = new Blob(['task B']);
const mockUpload = jest.fn();
const mockGetTaskCode = jest.fn();
const mockDispose = jest.fn();

const mockOpenParser = jest.fn();

jest.mock('@core/helpers/api/svg-laser-parser', () => (options: unknown) => {
  mockOpenParser(options);

  return {
    dispose: () => mockDispose(),
    getTaskCode: (...args: unknown[]) => mockGetTaskCode(...args),
    uploadToSvgeditorAPI: (...args: unknown[]) => mockUpload(...args),
  };
});

const mockGo = jest.fn();
const mockSelect = jest.fn();
const mockQuit = jest.fn();
const mockPause = jest.fn();
const mockResume = jest.fn();
const mockStop = jest.fn();
const mockKick = jest.fn();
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
  kick: () => mockKick(),
  pause: () => mockPause(),
  quit: () => mockQuit(),
  resume: () => mockResume(),
  select: (...args: unknown[]) => mockSelect(...args),
  stop: () => mockStop(),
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
import { useDocumentStore } from '@core/app/stores/documentStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { tryLaunch } from '@core/helpers/job-history/locks';

import EasyManipulator from './beam-easy-api';

const handle = { accept: mockAccept, fail: mockFail, id: 'HOST-run' };
const uploadFile = { data: 'wrapped bvg' };

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((finish) => {
    resolve = finish;
  });

  return { promise, resolve };
};

interface TaskCallbacks {
  onError: (error: string) => void;
  onFinished: (blob: Blob, time: number) => void;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockImport.mockResolvedValue(true);
  mockPrepare.mockResolvedValue({ uploadFile });
  mockUpload.mockResolvedValue({ res: true });
  mockGetTaskCode.mockImplementation(async (_names: string[], options: TaskCallbacks) =>
    options.onFinished(mockCalculated, 42),
  );
  mockSelect.mockImplementation(async (device) => {
    mockConnection = makeConnection(device);

    return { success: true };
  });
  mockGo.mockResolvedValue(undefined);
  mockStageDispatch.mockResolvedValue(handle);
});

describe('Easy API selection', () => {
  const device = { model: 'fbb2', name: 'Bench', serial: 'FAKESERIAL01', st_id: 16, uuid: 'fake-uuid-01' };

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('an available device is selected once and a completed job emits DONE before quit', async () => {
    const easy = new EasyManipulator();
    const discover = mockRegister.mock.calls[0][1];
    const done = jest.fn();
    const error = jest.fn();

    easy.on('DONE', done);
    easy.on('ERROR', error);
    discover([device]);

    const selection = easy.selectMachine(device.name);

    await jest.advanceTimersByTimeAsync(3000);
    await expect(selection).resolves.toBe(true);
    expect(easy.getStatus()).toMatchObject({ state: 'Working' });
    discover([{ ...device, st_id: 64 }]);
    discover([{ ...device, st_id: 64 }]);
    expect(done).toHaveBeenCalledTimes(1);
    expect(mockQuit).toHaveBeenCalledTimes(1);
    expect(done.mock.invocationCallOrder[0]).toBeLessThan(mockQuit.mock.invocationCallOrder[0]);
    expect(mockSelect).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  test('a pending connection finishes before the newest request and cannot publish its selection', async () => {
    const easy = new EasyManipulator();
    const error = jest.fn();
    const next = { ...device, name: 'Other', st_id: 0, uuid: 'other' };
    const connection = deferred<{ success: boolean }>();

    easy.on('ERROR', error);
    mockRegister.mock.calls[0][1]([device, next]);
    mockSelect.mockReturnValueOnce(connection.promise);

    const first = easy.selectMachine(device.name);

    await jest.advanceTimersByTimeAsync(4000);
    expect(mockSelect).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();

    const second = easy.selectMachine(next.name);

    await jest.advanceTimersByTimeAsync(0);
    expect(mockSelect).toHaveBeenCalledTimes(1);
    mockConnection = makeConnection(device);
    connection.resolve({ success: true });
    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(true);
    expect(easy.getStatus()).toMatchObject({ state: 'Idle' });
    expect(mockSelect).toHaveBeenLastCalledWith(next);
    expect(error).not.toHaveBeenCalled();
  });

  test('a rejected connection is reported once and can be retried', async () => {
    const easy = new EasyManipulator();
    const error = jest.fn();
    const refused = new Error('refused');

    easy.on('ERROR', error);
    mockRegister.mock.calls[0][1]([device]);
    mockSelect.mockRejectedValueOnce(refused);
    await expect(easy.selectMachine(device.name)).resolves.toBe(false);
    await expect(easy.selectMachine(device.name)).resolves.toBe(true);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith({ detail: { error: refused } });
  });

  test('a DONE listener that changes the shared connection does not quit the other machine', async () => {
    const easy = new EasyManipulator();
    const discover = mockRegister.mock.calls[0][1];

    discover([device]);
    await easy.selectMachine(device.name);
    easy.once('DONE', () => {
      mockConnection = makeConnection({ ...device, uuid: 'other' });
    });
    discover([{ ...device, st_id: 64 }]);
    expect(mockQuit).not.toHaveBeenCalled();
  });

  test('controls act only while this machine is the current shared target', async () => {
    const easy = new EasyManipulator();

    mockRegister.mock.calls[0][1]([device]);
    await easy.selectMachine(device.name);
    expect(easy.pause()).toBe(true);
    expect(easy.resume()).toBe(true);
    expect(easy.kick()).toBe(true);
    expect(easy.abort()).toBe(true);
    expect(easy.quit()).toBe(true);

    mockConnection = makeConnection({ ...device, uuid: 'other' });
    expect(easy.pause()).toBe(false);
    expect(easy.resume()).toBe(false);
    expect(easy.kick()).toBe(false);
    expect(easy.abort()).toBe(false);
    expect(easy.quit()).toBe(false);
    expect(mockPause).toHaveBeenCalledTimes(1);
    expect(mockResume).toHaveBeenCalledTimes(1);
    expect(mockKick).toHaveBeenCalledTimes(1);
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockQuit).toHaveBeenCalledTimes(2);
  });

  test('a timed-out selection cannot connect when discovery later finds the device', async () => {
    const easy = new EasyManipulator();
    const error = jest.fn();

    easy.on('ERROR', error);

    const selection = easy.selectMachine(device.name);

    await jest.advanceTimersByTimeAsync(3000);
    await expect(selection).resolves.toBe(false);
    mockRegister.mock.calls[0][1]([device]);
    await jest.advanceTimersByTimeAsync(30000);
    expect(mockSelect).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith({ detail: { error: 'Unable to select device: Bench' } });
    expect(jest.getTimerCount()).toBe(0);
  });

  test('a new selection replaces a discovery wait and an unsuccessful connection never selects the candidate', async () => {
    const easy = new EasyManipulator();
    const error = jest.fn();

    easy.on('ERROR', error);
    mockSelect.mockResolvedValueOnce({ error: 'refused', success: false });

    const missing = easy.selectMachine('missing');
    const selection = easy.selectMachine(device.name);

    mockRegister.mock.calls[0][1]([device]);
    await jest.advanceTimersByTimeAsync(3000);
    await expect(missing).resolves.toBe(false);
    await expect(selection).resolves.toBe(false);
    expect(mockSelect).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith({ detail: { error: 'refused' } });
    expect(easy.getStatus()).toBe(false);
  });
});

describe('Easy API load and calculation', () => {
  const device = { model: 'fbb2', name: 'Bench B', serial: 'FAKESERIAL01', uuid: 'fake-uuid-01' };
  const failed = { success: false, timeCost: 0 };
  const select = async (easy: InstanceType<typeof EasyManipulator>, target = device) => {
    mockRegister.mock.calls[0][1]([target]);
    await expect(easy.selectMachine(target.name)).resolves.toBe(true);
  };

  test('a failed import never exports the old canvas or leaves its bytes ready for start', async () => {
    const easy = new EasyManipulator();
    const error = jest.fn();
    const loaded = jest.fn();

    await select(easy);
    easy.on('LOAD', loaded);
    easy.on('ERROR', error);
    await easy.loadBVG('first');
    await easy.calculate();
    mockImport.mockResolvedValueOnce(false);
    await expect(easy.loadBVG('invalid')).resolves.toBe(false);
    expect(mockPrepare).toHaveBeenCalledTimes(1);
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(loaded).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    await expect(easy.calculate()).resolves.toEqual(failed);
    await expect(easy.start()).resolves.toBe(false);
    expect(mockStageDispatch).not.toHaveBeenCalled();
  });

  test('a new load immediately retires the old task, including during upload and after failure', async () => {
    const easy = new EasyManipulator();
    const error = jest.fn();

    await select(easy);
    easy.on('ERROR', error);
    await easy.loadBVG('first');
    await easy.calculate();
    mockUpload.mockResolvedValueOnce({ message: 'bad upload', res: false });

    const next = easy.loadBVG('second');

    await expect(easy.start()).resolves.toBe(false);
    await expect(next).resolves.toBe(false);
    expect(error).toHaveBeenCalledWith({ detail: { error: 'bad upload' } });
    await expect(easy.start()).resolves.toBe(false);
    await expect(easy.calculate()).resolves.toEqual(failed);
    expect(mockGo).not.toHaveBeenCalled();
  });

  test('a failed recalculation clears the old task and ignores a subsequent completion', async () => {
    const easy = new EasyManipulator();
    const error = jest.fn();
    const calculated = jest.fn();

    await select(easy);
    await easy.loadBVG('first');
    await easy.calculate();
    easy.on('ERROR', error);
    easy.on('CALCULATED', calculated);
    mockGetTaskCode.mockImplementationOnce(async (_names, opts: TaskCallbacks) => {
      opts.onError?.('bad task');
      opts.onFinished(new Blob(['stale']), 10);
    });
    await expect(easy.calculate()).resolves.toEqual(failed);
    expect(calculated).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith({ detail: { error: 'bad task' } });
    await expect(easy.start()).resolves.toBe(false);
    expect(mockGo).not.toHaveBeenCalled();
  });

  test('starting a new load supersedes a pending calculation and suppresses its late event', async () => {
    const easy = new EasyManipulator();
    const calculated = jest.fn();

    await select(easy);
    easy.on('CALCULATED', calculated);
    await easy.loadBVG('first');
    mockGetTaskCode.mockResolvedValueOnce(undefined);

    const old = easy.calculate();

    await Promise.resolve();
    await easy.loadBVG('second');
    mockGetTaskCode.mock.calls[0][1].onFinished(new Blob(['stale']), 5);
    await expect(old).resolves.toEqual(failed);
    expect(calculated).not.toHaveBeenCalled();
    await expect(easy.start()).resolves.toBe(false);
    expect(mockGo).not.toHaveBeenCalled();
  });

  test('overlapping loads serialize canvas edits and only the latest LOAD can start calculation', async () => {
    const easy = new EasyManipulator();
    const imported = deferred<boolean>();
    const loaded = jest.fn();
    let calculation: ReturnType<typeof easy.calculate> | undefined;

    mockImport.mockReturnValueOnce(imported.promise);
    easy.on('LOAD', () => {
      loaded();
      calculation = easy.calculate();
    });

    const first = easy.loadBVG('slow');

    await Promise.resolve();
    expect(mockImport).toHaveBeenCalledWith('slow');

    const second = easy.loadBVG('current');

    await Promise.resolve();
    expect(mockImport).toHaveBeenCalledTimes(1);
    await expect(easy.calculate()).resolves.toEqual(failed);
    imported.resolve(true);
    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(true);
    await expect(calculation).resolves.toEqual({ success: true, timeCost: 42 });
    expect(mockImport).toHaveBeenLastCalledWith('current');
    expect(mockPrepare).toHaveBeenCalledTimes(1);
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(loaded).toHaveBeenCalledTimes(1);
  });

  test('a newer calculation gets its own parser and an old callback cannot overwrite its result', async () => {
    const easy = new EasyManipulator();
    const calculated = jest.fn();
    const error = jest.fn();

    await select(easy);
    await easy.loadBVG('first');
    await easy.calculate();
    easy.on('CALCULATED', calculated);
    mockGetTaskCode.mockResolvedValueOnce(undefined);

    const old = easy.calculate();

    await expect(easy.start()).resolves.toBe(false);
    easy.on('ERROR', error);
    await expect(easy.calculate()).resolves.toEqual({ success: true, timeCost: 42 });
    await expect(old).resolves.toEqual(failed);
    mockGetTaskCode.mock.calls[1][1].onFinished(new Blob(['stale']), 1);
    mockOpenParser.mock.calls[0][0].onFatal(new Error('late'));
    expect(mockDispose).toHaveBeenCalledTimes(1);
    expect(mockOpenParser).toHaveBeenCalledTimes(2);
    expect(mockUpload).toHaveBeenCalledTimes(2);
    expect(error).not.toHaveBeenCalled();
    expect(calculated).toHaveBeenCalledTimes(1);
    await expect(easy.start()).resolves.toBe(true);
    expect(mockGo.mock.calls[0][0]).toBe(mockCalculated);
  });

  test('a model change during calculation rejects the result before the CALCULATED event', async () => {
    const easy = new EasyManipulator();
    const calculated = jest.fn();

    await select(easy);
    await easy.loadBVG('first');
    easy.on('CALCULATED', calculated);
    mockGetTaskCode.mockResolvedValueOnce(undefined);

    const old = easy.calculate();

    await select(easy, { ...device, model: 'fbm1', uuid: 'other' });
    mockGetTaskCode.mock.calls[0][1].onFinished(new Blob(['stale']), 1);
    await expect(old).resolves.toEqual(failed);
    expect(calculated).not.toHaveBeenCalled();
    await expect(easy.start()).resolves.toBe(false);
  });

  test('parser setup errors and disconnections settle and a retry re-uploads the prepared file', async () => {
    const easy = new EasyManipulator();
    const error = jest.fn();

    easy.on('ERROR', error);
    await easy.loadBVG('first');
    mockGetTaskCode.mockRejectedValueOnce(new Error('setup'));
    await expect(easy.calculate()).resolves.toEqual(failed);
    await easy.loadBVG('second');
    mockGetTaskCode.mockResolvedValueOnce(undefined);

    const pending = easy.calculate();

    mockOpenParser.mock.calls[1][0].onFatal(new Error('disconnect'));
    await expect(pending).resolves.toEqual(failed);
    expect(error).toHaveBeenCalledTimes(2);
    await expect(easy.calculate()).resolves.toEqual({ success: true, timeCost: 42 });
    expect(mockUpload).toHaveBeenCalledTimes(3);
  });

  test('a calculation before matching machine selection stays usable, but another model requires fresh bytes', async () => {
    const easy = new EasyManipulator();

    useDocumentStore.setState({ workarea: 'fbb2' });
    await easy.loadBVG('before selection');
    await easy.calculate();
    await select(easy);
    await expect(easy.start()).resolves.toBe(true);
    await select(easy, { ...device, model: 'fbm1', uuid: 'other' });
    await expect(easy.start()).resolves.toBe(false);
    expect(mockGo).toHaveBeenCalledTimes(1);
    await expect(easy.calculate()).resolves.toEqual({ success: true, timeCost: 42 });
    expect(mockUpload).toHaveBeenLastCalledWith(uploadFile, expect.objectContaining({ model: 'fbm1' }));
    expect(mockGetTaskCode).toHaveBeenLastCalledWith([], expect.objectContaining({ model: 'fbm1' }));
    await expect(easy.start()).resolves.toBe(true);
  });
});

describe('Easy API start and job history', () => {
  const device = { model: 'fbb2', name: 'Bench B', serial: 'FAKESERIAL01', uuid: 'fake-uuid-01' };
  const taskCodeBlob = new Blob(['task']);

  const createManipulator = () => {
    const manipulator = new EasyManipulator();

    mockConnection = makeConnection(device);
    Object.assign(manipulator, {
      device: { ...device },
      file: uploadFile,
      task: { bytes: taskCodeBlob, model: device.model },
    });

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
    Object.assign(easy, { device, task: { bytes: new Blob(['task']), model: device.model } });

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
    Object.assign(easy, { device, task: { bytes: new Blob(['task']), model: device.model } });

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
