const mockPreview = { end: jest.fn(), isPreviewMode: false };

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({
  end: (...args: unknown[]) => mockPreview.end(...args),
  get isPreviewMode() {
    return mockPreview.isPreviewMode;
  },
}));

jest.mock('@core/app/actions/canvas/canvasEvents', () => ({ setSelectedElement: jest.fn() }));

const mockIsIdExist = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({ isIdExist: (...args: unknown[]) => mockIsIdExist(...args) }));

const mockCheckIdExist = jest.fn();
const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  checkIdExist: (...args: unknown[]) => mockCheckIdExist(...args),
  openNonstopProgress: (...args: unknown[]) => mockOpenNonstopProgress(...args),
  popById: (...args: unknown[]) => mockPopById(...args),
}));

jest.mock('@core/app/components/tutorials/tutorialController', () => ({
  getNextStepRequirement: jest.fn(),
  handleNextStep: jest.fn(),
}));

jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/app/svgedit/text/textactions', () => ({ clear: jest.fn() }));

const mockCheckDeviceStatus = jest.fn();

jest.mock(
  '@core/helpers/check-device-status',
  () =>
    (...args: unknown[]) =>
      mockCheckDeviceStatus(...args),
);

jest.mock('@core/helpers/device/checkBlockedSerial', () => ({ checkBlockedSerial: async () => true }));

const mockGetDevice = jest.fn();

jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args: unknown[]) =>
      mockGetDevice(...args),
);

const mockSetStatus = jest.fn();
const mockHandleTaskFinish = jest.fn();

jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({
  handleTaskFinish: (...args: unknown[]) => mockHandleTaskFinish(...args),
  setStatus: (...args: unknown[]) => mockSetStatus(...args),
}));

jest.mock('@core/helpers/layer/checkContent', () => ({ isCanvasEmpty: () => false }));

jest.mock('./checkExportBlockers', () => ({ checkExportBlockers: async () => true }));
jest.mock('./checkModuleCalibration', () => ({ checkModuleCalibration: jest.fn() }));

const mockExportTask = jest.fn();

jest.mock('./exportTask', () => ({ exportTask: (...args: unknown[]) => mockExportTask(...args) }));

jest.mock('./handleExportAlerts', () => ({ handleExportAlerts: async () => true }));

import { handleExportClick } from './handleExportClick';

const lang = {
  message: {
    hide_job_preparation_hint: 'Job preparation will continue. The job may still be sent to the machine.',
    preparing_job: 'Preparing your job…',
  },
} as any;
const device = { serial: 'S1' };

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });

  return { promise, resolve };
};

describe('handleExportClick', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPreview.isPreviewMode = false;
    mockIsIdExist.mockReturnValue(false);
    mockCheckIdExist.mockReturnValue(false);
    mockGetDevice.mockResolvedValue({ device });
    mockCheckDeviceStatus.mockResolvedValue(true);
  });

  it('opens the job-preparation spinner with its caption and Hide explanation, then sends the job once', async () => {
    await handleExportClick(lang)();

    expect(mockOpenNonstopProgress).toHaveBeenCalledWith({
      caption: 'Preparing your job…',
      hideHint: 'Job preparation will continue. The job may still be sent to the machine.',
      id: 'preparing-export',
    });
    expect(mockExportTask).toHaveBeenCalledTimes(1);
    expect(mockExportTask).toHaveBeenCalledWith(device, false, lang);
    expect(mockPopById).toHaveBeenCalledWith('preparing-export');
    expect(mockHandleTaskFinish).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Start or F2', false],
    ['the Promark button', true],
  ])('ignores %s while the first job is being prepared', async (_, byHandler) => {
    const pendingDevice = deferred<{ device: typeof device }>();

    mockGetDevice.mockReturnValueOnce(pendingDevice.promise);

    const first = handleExportClick(lang)();

    await Promise.resolve();
    expect(mockGetDevice).toHaveBeenCalledTimes(1);
    // the spinner of the first press is open (hidden or not)
    mockCheckIdExist.mockImplementation((id: string) => id === 'preparing-export');

    await handleExportClick(lang)(byHandler);

    // the second press changed nothing: no spinner closed, Promark button not re-armed, no second job
    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(1);
    expect(mockPopById).not.toHaveBeenCalled();
    expect(mockHandleTaskFinish).not.toHaveBeenCalled();
    expect(mockSetStatus).toHaveBeenCalledTimes(1);
    expect(mockGetDevice).toHaveBeenCalledTimes(1);

    pendingDevice.resolve({ device });
    await first;

    expect(mockExportTask).toHaveBeenCalledTimes(1);
    expect(mockPopById).toHaveBeenCalledTimes(1);
    expect(mockHandleTaskFinish).toHaveBeenCalledTimes(1);
  });

  it('ignores a second press made while preview mode is still ending, before the spinner exists', async () => {
    const pendingEnd = deferred<void>();

    mockPreview.isPreviewMode = true;
    mockPreview.end.mockReturnValueOnce(pendingEnd.promise);

    const first = handleExportClick(lang)();

    await handleExportClick(lang)();
    expect(mockPreview.end).toHaveBeenCalledTimes(1);
    expect(mockPopById).not.toHaveBeenCalled();

    pendingEnd.resolve();
    await first;
    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(1);
    expect(mockExportTask).toHaveBeenCalledTimes(1);
  });

  it('ignores a press while the job is being uploaded, after the spinner was handed over', async () => {
    const pendingUpload = deferred<void>();

    mockExportTask.mockReturnValueOnce(pendingUpload.promise);

    const first = handleExportClick(lang)();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockExportTask).toHaveBeenCalledTimes(1);

    await handleExportClick(lang)(true);
    expect(mockHandleTaskFinish).not.toHaveBeenCalled();
    expect(mockGetDevice).toHaveBeenCalledTimes(1);

    pendingUpload.resolve();
    await first;
    expect(mockHandleTaskFinish).toHaveBeenCalledTimes(1);
  });

  it('keeps the cleanup of a press stopped by an open Monitor, and accepts the next press after a job', async () => {
    mockIsIdExist.mockImplementation((id: string) => id === 'monitor');
    await handleExportClick(lang)(true);

    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
    // as before: the Promark button is re-armed when its own press could not start
    expect(mockHandleTaskFinish).toHaveBeenCalledTimes(1);

    mockIsIdExist.mockReturnValue(false);
    await handleExportClick(lang)();
    expect(mockExportTask).toHaveBeenCalledTimes(1);
  });

  it('releases the guard when preparing fails', async () => {
    mockGetDevice.mockRejectedValueOnce(new Error('boom'));
    await expect(handleExportClick(lang)()).rejects.toThrow('boom');

    await handleExportClick(lang)();
    expect(mockExportTask).toHaveBeenCalledTimes(1);
  });
});
