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

import { holdPreviewScene } from '@core/app/stores/canvas/previewNavigation';

import { handleExportClick } from './handleExportClick';

const lang = {
  message: {
    hide_job_preparation_hint: 'Job preparation will continue. The job may still be sent to the machine.',
    preparing_job: 'Preparing your job…',
  },
} as any;
const device = { serial: 'S1' };

// The Promark hardware button (byHandler = true, promark-button-handler.ts) must keep today's behaviour whatever
// the top bar or the Dashboard is doing: these pin it.
describe('handleExportClick from the Promark button', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPreview.isPreviewMode = false;
    mockIsIdExist.mockReturnValue(false);
    mockCheckIdExist.mockReturnValue(false);
    mockGetDevice.mockResolvedValue({ device });
    mockCheckDeviceStatus.mockResolvedValue(true);
  });

  it('prepares and sends the job as a Promark job', async () => {
    await handleExportClick(lang)(true);

    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(1);
    expect(mockSetStatus).toHaveBeenCalledWith('preparing');
    expect(mockExportTask).toHaveBeenCalledTimes(1);
    expect(mockExportTask).toHaveBeenCalledWith(device, true, lang);
    expect(mockPopById).toHaveBeenCalledWith('preparing-export');
    expect(mockHandleTaskFinish).toHaveBeenCalledTimes(1);
  });

  it('does not overlap inline Paths preparation when no progress modal is open', async () => {
    const release = holdPreviewScene(jest.fn());

    try {
      await handleExportClick(lang)(true);
      expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
      expect(mockExportTask).not.toHaveBeenCalled();
      expect(mockHandleTaskFinish).toHaveBeenCalledTimes(1);
    } finally {
      release(true);
    }
  });

  it('with the Dashboard open: ends the camera preview, stops, and re-arms the button, as before', async () => {
    mockPreview.isPreviewMode = true;
    mockIsIdExist.mockImplementation((id: string) => id === 'monitor');

    await handleExportClick(lang)(true);

    expect(mockPreview.end).toHaveBeenCalledTimes(1);
    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
    expect(mockGetDevice).not.toHaveBeenCalled();
    expect(mockExportTask).not.toHaveBeenCalled();
    expect(mockPopById).toHaveBeenCalledWith('preparing-export');
    expect(mockHandleTaskFinish).toHaveBeenCalledTimes(1);
  });

  it('with a job-preparation progress open: stops and re-arms the button, as before', async () => {
    mockCheckIdExist.mockImplementation((id: string) => id === 'upload-scene');

    await handleExportClick(lang)(true);

    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
    expect(mockExportTask).not.toHaveBeenCalled();
    expect(mockHandleTaskFinish).toHaveBeenCalledTimes(1);
  });
});
