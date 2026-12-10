const mockPreview = { end: jest.fn(), isPreviewMode: false };

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({
  end: (...args: unknown[]) => mockPreview.end(...args),
  get isPreviewMode() {
    return mockPreview.isPreviewMode;
  },
}));

jest.mock('@core/app/actions/canvas/canvasEvents', () => ({ setSelectedElement: jest.fn() }));

const mockIsIdExist = jest.fn();
const mockHasAnyAlertOrProgress = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  hasAnyAlertOrProgress: (...args: unknown[]) => mockHasAnyAlertOrProgress(...args),
  isIdExist: (...args: unknown[]) => mockIsIdExist(...args),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { INFO: 'INFO' },
}));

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

import { registerMonitorChildModal } from '@core/app/contexts/monitorChildModal';

import { handleExportClick } from './handleExportClick';

const lang = {
  message: {
    hide_job_preparation_hint: 'Job preparation will continue. The job may still be sent to the machine.',
    preparing_job: 'Preparing your job…',
  },
  monitor: { close_dashboard_to_prepare_job: 'Close the Dashboard to prepare a new job file.' },
} as any;
const device = { serial: 'S1' };

const expectNothingStarted = () => {
  expect(mockPreview.end).not.toHaveBeenCalled();
  expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
  expect(mockGetDevice).not.toHaveBeenCalled();
  expect(mockExportTask).not.toHaveBeenCalled();
  expect(mockSetStatus).not.toHaveBeenCalled();
  expect(mockPopById).not.toHaveBeenCalled();
  expect(mockHandleTaskFinish).not.toHaveBeenCalled();
};

describe('handleExportClick with the Dashboard open', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPreview.isPreviewMode = true;
    mockIsIdExist.mockImplementation((id: string) => id === 'monitor');
    mockHasAnyAlertOrProgress.mockReturnValue(false);
    mockCheckIdExist.mockReturnValue(false);
    mockGetDevice.mockResolvedValue({ device });
    mockCheckDeviceStatus.mockResolvedValue(true);
  });

  it('F2 with the Dashboard uppermost: says to close it, starts nothing and keeps the camera preview', async () => {
    await handleExportClick(lang)();

    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledWith({
      content: 'Close the Dashboard to prepare a new job file.',
      duration: 4,
      key: 'monitor.close_dashboard_to_prepare_job',
      level: 'INFO',
    });
    expectNothingStarted();
  });

  it('a repeat F2 refreshes the same message and does not block a later job', async () => {
    await handleExportClick(lang)();
    await handleExportClick(lang)();
    expect(mockOpenMessage).toHaveBeenCalledTimes(2);
    expect(mockOpenMessage.mock.calls.map(([args]) => args.key)).toEqual([
      'monitor.close_dashboard_to_prepare_job',
      'monitor.close_dashboard_to_prepare_job',
    ]);

    mockIsIdExist.mockReturnValue(false);
    mockPreview.isPreviewMode = false;
    await handleExportClick(lang)();
    expect(mockExportTask).toHaveBeenCalledTimes(1);
  });

  it('is silent when an alert or a progress is above the Dashboard', async () => {
    mockHasAnyAlertOrProgress.mockReturnValue(true);

    await handleExportClick(lang)();

    expect(mockOpenMessage).not.toHaveBeenCalled();
    expectNothingStarted();
  });

  it('is silent while a Dashboard dialog (stop or delete question) is open on top of it', async () => {
    const close = registerMonitorChildModal();

    try {
      await handleExportClick(lang)();
    } finally {
      close();
    }

    expect(mockOpenMessage).not.toHaveBeenCalled();
    expectNothingStarted();
  });

  it('leaves the Promark button path as it was: no message, preview ended, button re-armed', async () => {
    await handleExportClick(lang)(true);

    expect(mockOpenMessage).not.toHaveBeenCalled();
    expect(mockPreview.end).toHaveBeenCalledTimes(1);
    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
    expect(mockExportTask).not.toHaveBeenCalled();
    expect(mockPopById).toHaveBeenCalledWith('preparing-export');
    expect(mockHandleTaskFinish).toHaveBeenCalledTimes(1);
  });
});
