// The order of the Start checks: hard blocks before any warning, warnings before the device status.
const mockCalls: string[] = [];
const step =
  (name: string, result: () => unknown = () => true) =>
  async () => {
    mockCalls.push(name);

    return result();
  };

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({ end: jest.fn(), isPreviewMode: false }));
jest.mock('@core/app/actions/canvas/canvasEvents', () => ({ setSelectedElement: jest.fn() }));
jest.mock('@core/app/actions/dialog-caller', () => ({ isIdExist: () => false }));
jest.mock('@core/app/actions/progress-caller', () => ({
  checkIdExist: () => false,
  openNonstopProgress: jest.fn(),
  popById: jest.fn(),
}));
jest.mock('@core/app/components/tutorials/tutorialController', () => ({
  getNextStepRequirement: jest.fn(),
  handleNextStep: jest.fn(),
}));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/app/svgedit/text/textactions', () => ({ clear: jest.fn() }));
jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({
  handleTaskFinish: jest.fn(),
  setStatus: jest.fn(),
}));
jest.mock('@core/helpers/layer/checkContent', () => ({ isCanvasEmpty: () => false }));

const mockGetDevice = jest.fn();

jest.mock('@core/helpers/device/get-device', () => () => mockGetDevice());

const mockCheckBlockedSerial = jest.fn();

jest.mock('@core/helpers/device/checkBlockedSerial', () => ({
  checkBlockedSerial: () => mockCheckBlockedSerial(),
}));

const mockCheckExportBlockers = jest.fn();

jest.mock('./checkExportBlockers', () => ({
  checkExportBlockers: (...args: unknown[]) => mockCheckExportBlockers(...args),
}));

const mockHandleExportAlerts = jest.fn();

jest.mock('./handleExportAlerts', () => ({
  handleExportAlerts: (...args: unknown[]) => mockHandleExportAlerts(...args),
}));

const mockCheckDeviceStatus = jest.fn();

jest.mock('@core/helpers/check-device-status', () => () => mockCheckDeviceStatus());

const mockCheckModuleCalibration = jest.fn();

jest.mock('./checkModuleCalibration', () => ({ checkModuleCalibration: () => mockCheckModuleCalibration() }));

const mockExportTask = jest.fn();

jest.mock('./exportTask', () => ({ exportTask: (...args: unknown[]) => mockExportTask(...args) }));

import { handleExportClick } from './handleExportClick';

const lang = { message: { hide_job_preparation_hint: 'hint', preparing_job: 'preparing' } } as any;
const device = { model: 'fbm1', serial: 'S1', version: '5.0.0' };

describe('handleExportClick check order', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCalls.length = 0;
    mockGetDevice.mockImplementation(step('getDevice', () => ({ device })));
    mockCheckBlockedSerial.mockImplementation(step('checkBlockedSerial'));
    mockCheckExportBlockers.mockImplementation(step('checkExportBlockers'));
    mockHandleExportAlerts.mockImplementation(step('handleExportAlerts'));
    mockCheckDeviceStatus.mockImplementation(step('checkDeviceStatus'));
    mockCheckModuleCalibration.mockImplementation(step('checkModuleCalibration'));
    mockExportTask.mockImplementation(step('exportTask'));
  });

  test('runs the hard blocks first, then the warnings, the device status, calibration and the export', async () => {
    await handleExportClick(lang)(true);

    expect(mockCalls).toEqual([
      'getDevice',
      'checkBlockedSerial',
      'checkExportBlockers',
      'handleExportAlerts',
      'checkDeviceStatus',
      'checkModuleCalibration',
      'exportTask',
    ]);
    expect(mockCheckExportBlockers).toHaveBeenCalledWith(device, lang);
    expect(mockExportTask).toHaveBeenCalledWith(device, true, lang);
  });

  test('a hard block ends the Start before any warning or device status check', async () => {
    mockCheckExportBlockers.mockImplementation(step('checkExportBlockers', () => false));
    await handleExportClick(lang)();

    expect(mockCalls).toEqual(['getDevice', 'checkBlockedSerial', 'checkExportBlockers']);
    expect(mockHandleExportAlerts).not.toHaveBeenCalled();
    expect(mockCheckDeviceStatus).not.toHaveBeenCalled();
    expect(mockExportTask).not.toHaveBeenCalled();
  });

  test('a blocked serial ends the Start before the hard blocks', async () => {
    mockCheckBlockedSerial.mockImplementation(step('checkBlockedSerial', () => false));
    await handleExportClick(lang)();

    expect(mockCalls).toEqual(['getDevice', 'checkBlockedSerial']);
    expect(mockCheckExportBlockers).not.toHaveBeenCalled();
  });

  test('a declined warning ends the Start before the device status check', async () => {
    mockHandleExportAlerts.mockImplementation(step('handleExportAlerts', () => false));
    await handleExportClick(lang)();

    expect(mockCalls).toEqual(['getDevice', 'checkBlockedSerial', 'checkExportBlockers', 'handleExportAlerts']);
    expect(mockCheckDeviceStatus).not.toHaveBeenCalled();
  });
});

test('leaving the path preview while selecting a machine stops job preparation', async () => {
  const controller = new AbortController();

  jest.clearAllMocks();
  mockGetDevice.mockImplementationOnce(() => {
    controller.abort();

    return { device };
  });
  await handleExportClick(lang)(false, controller.signal);
  expect(mockCheckBlockedSerial).not.toHaveBeenCalled();
  expect(mockExportTask).not.toHaveBeenCalled();
});
