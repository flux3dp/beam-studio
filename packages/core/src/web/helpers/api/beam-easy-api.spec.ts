const mockBeginRun = jest.fn();

jest.mock('@core/helpers/maintenance/runTracker', () => ({
  beginRun: (...args: unknown[]) => mockBeginRun(...args),
}));

const mockGo = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  go: (...args: unknown[]) => mockGo(...args),
}));
jest.mock('@core/app/actions/beambox/export-funcs', () => ({}));
jest.mock('@core/app/svgedit/operations/import/importBvg', () => ({ importBvgString: jest.fn() }));
jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { register: jest.fn() } }));
jest.mock('@core/helpers/api/svg-laser-parser', () => () => ({}));

import EasyManipulator from './beam-easy-api';

describe('EasyManipulator.start and the maintenance usage counter', () => {
  const device = { model: 'fbb2', name: 'Lab', serial: 'FBB2TEST0006', uuid: 'uuid-6' };

  const manipulator = () => {
    const easy = new EasyManipulator();

    Object.assign(easy, { device, taskCodeBlob: new Blob(['task']) });

    return easy;
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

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
