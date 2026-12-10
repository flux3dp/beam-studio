jest.mock('@core/app/actions/beambox/export-funcs', () => ({}));
jest.mock('@core/app/svgedit/operations/import/importBvg', () => ({ importBvgString: jest.fn() }));
jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { register: jest.fn() } }));
jest.mock('@core/helpers/api/svg-laser-parser', () => () => ({}));

const mockGo = jest.fn();

jest.mock('@core/helpers/device-master', () => ({ go: (...args: unknown[]) => mockGo(...args) }));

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

import EasyManipulator from './beam-easy-api';

beforeEach(() => {
  jest.clearAllMocks();
  mockStageDispatch.mockResolvedValue({ accept: mockAccept, fail: mockFail, id: 'HOST-run' });
});

describe('Easy API start and job history', () => {
  const device = { model: 'fbb2', name: 'Bench B', serial: 'FAKESERIAL01', uuid: 'fake-uuid-01' };
  const taskCodeBlob = new Blob(['task']);

  const createManipulator = () => {
    const manipulator = new EasyManipulator() as any;

    manipulator.device = device;
    manipulator.taskCodeBlob = taskCodeBlob;

    return manipulator;
  };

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
