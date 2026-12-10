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

import EasyManipulator from './beam-easy-api';

describe('Easy API start and job history', () => {
  const device = { model: 'fbb2', name: 'Bench B', serial: 'FAKESERIAL01', uuid: 'fake-uuid-01' };
  const taskCodeBlob = new Blob(['task']);

  const createManipulator = () => {
    const manipulator = new EasyManipulator() as any;

    manipulator.device = device;
    manipulator.taskCodeBlob = taskCodeBlob;

    return manipulator;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockStageDispatch.mockResolvedValue({ accept: mockAccept, fail: mockFail, id: 'HOST-run' });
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
