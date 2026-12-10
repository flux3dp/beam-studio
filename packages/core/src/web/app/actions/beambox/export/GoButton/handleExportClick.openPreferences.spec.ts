import type { ILang } from '@core/interfaces/ILang';

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({ end: jest.fn(), isPreviewMode: false }));
jest.mock('@core/app/actions/canvas/canvasEvents', () => ({ setSelectedElement: jest.fn() }));
jest.mock('@core/app/actions/dialog-caller', () => ({ isIdExist: () => false }));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  checkIdExist: () => false,
  openNonstopProgress: (...args: any[]) => mockOpenNonstopProgress(...args),
  popById: (...args: any[]) => mockPopById(...args),
}));
jest.mock('@core/app/components/tutorials/tutorialController', () => ({
  getNextStepRequirement: () => null,
  handleNextStep: jest.fn(),
}));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/app/svgedit/text/textactions', () => ({ clear: jest.fn() }));

const mockCheckDeviceStatus = jest.fn();

jest.mock(
  '@core/helpers/check-device-status',
  () =>
    (...args: any[]) =>
      mockCheckDeviceStatus(...args),
);
jest.mock('@core/helpers/device/checkBlockedSerial', () => ({ checkBlockedSerial: async () => true }));

const mockDevice = { model: 'fbm1', serial: 'serial' };

jest.mock('@core/helpers/device/get-device', () => async () => ({ device: mockDevice }));

const mockHandleTaskFinish = jest.fn();

jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({
  handleTaskFinish: (...args: any[]) => mockHandleTaskFinish(...args),
  setStatus: jest.fn(),
}));
jest.mock('@core/helpers/layer/checkContent', () => ({ isCanvasEmpty: () => false }));

const mockCheckModuleCalibration = jest.fn();

jest.mock('./checkExportBlockers', () => ({ checkExportBlockers: async () => true }));
jest.mock('./checkModuleCalibration', () => ({
  checkModuleCalibration: (...args: any[]) => mockCheckModuleCalibration(...args),
}));

const mockExportTask = jest.fn();

jest.mock('./exportTask', () => ({ exportTask: (...args: any[]) => mockExportTask(...args) }));

const mockHandleExportAlerts = jest.fn();

jest.mock('./handleExportAlerts', () => ({
  handleExportAlerts: (...args: any[]) => mockHandleExportAlerts(...args),
}));

import { handleExportClick } from './handleExportClick';

const lang = { message: { hide_job_preparation_hint: 'hint', preparing_job: 'Preparing' } } as unknown as ILang;

describe('test handleExportClick', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckDeviceStatus.mockResolvedValue(true);
  });

  test('a warning that ends the export (e.g. Open Preferences) sends nothing and closes the progress', async () => {
    mockHandleExportAlerts.mockResolvedValue(false);

    await handleExportClick(lang)();
    expect(mockOpenNonstopProgress).toHaveBeenCalledWith(expect.objectContaining({ id: 'preparing-export' }));
    expect(mockHandleExportAlerts).toHaveBeenCalledWith(mockDevice, lang);
    expect(mockCheckDeviceStatus).not.toHaveBeenCalled();
    expect(mockCheckModuleCalibration).not.toHaveBeenCalled();
    expect(mockExportTask).not.toHaveBeenCalled();
    expect(mockPopById).toHaveBeenCalledWith('preparing-export');
    expect(mockHandleTaskFinish).toHaveBeenCalledTimes(1);
  });

  test('continues to the export when the warnings let it', async () => {
    mockHandleExportAlerts.mockResolvedValue(true);

    await handleExportClick(lang)();
    expect(mockExportTask).toHaveBeenCalledWith(mockDevice, false, lang);
    expect(mockPopById).toHaveBeenCalledWith('preparing-export');
  });
});
