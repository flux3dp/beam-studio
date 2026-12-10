const mockRefuse = jest.fn();

jest.mock('@core/helpers/device/updateFirmware/upload', () => ({
  refuseIfFirmwareUploadPending: () => mockRefuse(),
}));

const mockCheckDeviceStatus = jest.fn();

jest.mock(
  '@core/helpers/check-device-status',
  () =>
    (...args: unknown[]) =>
      mockCheckDeviceStatus(...args),
);

const mockShowUploadFirmwareDialog = jest.fn();

jest.mock('@core/app/components/dialogs/updateFirmware', () => ({
  showUploadFirmwareDialog: (...args: unknown[]) => mockShowUploadFirmwareDialog(...args),
}));

const mockCheckFirmware = jest.fn();

jest.mock(
  '@core/helpers/device/updateFirmware/checkFirmware',
  () =>
    (...args: unknown[]) =>
      mockCheckFirmware(...args),
);

jest.mock('@core/helpers/device/updateFirmware/firmwareUpdater', () => jest.fn());

// not used by the firmware commands; mocked so the module loads without the editor
jest.mock('@core/app/actions/beambox/export-funcs', () => ({}));
jest.mock('@core/helpers/variableText', () => ({}));
jest.mock('@core/app/actions/alert-caller', () => ({}));
jest.mock('@core/app/actions/beambox/constant', () => ({}));
jest.mock('@core/app/actions/dialog-caller', () => ({}));
jest.mock('@core/app/actions/message-caller', () => ({}));
jest.mock('@core/app/actions/monitor-controller', () => ({}));
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/components/dialogs/camera', () => ({}));
jest.mock('@core/app/components/dialogs/camera/ManualConfiguration', () => ({}));
jest.mock('@core/app/components/dialogs/CartridgeSettingPanel', () => ({}));
jest.mock('@core/app/components/dialogs/DiodeCalibration', () => ({}));
jest.mock('@core/app/components/dialogs/LaserDelay', () => ({}));
jest.mock('@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist', () => ({}));
jest.mock('@core/app/components/dialogs/PrintAndCut/calibration', () => ({}));
jest.mock('@core/app/components/dialogs/promark/PromarkSettings', () => ({}));
jest.mock('@core/app/components/dialogs/promark/ZAxisAdjustment', () => ({}));
jest.mock('@core/helpers/device/camera/backUpCalibrationData', () => ({}));
jest.mock('@core/helpers/device/checkBlockedSerial', () => ({}));
jest.mock('@core/helpers/device/promark/cached-task-lens', () => ({}));
jest.mock('@core/helpers/device-master', () => ({}));
jest.mock('@core/helpers/hashHelper', () => ({}));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));
jest.mock('@core/helpers/maintenance/records', () => ({}));
jest.mock('@core/helpers/version-checker', () => ({}));
jest.mock('@core/implementations/dialog', () => ({}));

import menuDeviceActions from './menuDeviceActions';

const device = { name: 'Beamo', serial: 'S1', uuid: 'u1', version: '1.0.0' } as any;

describe('menuDeviceActions firmware commands', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckDeviceStatus.mockResolvedValue(true);
    mockCheckFirmware.mockReturnValue(new Promise(() => {}));
  });

  it.each(['UPDATE_FIRMWARE', 'UPDATE_MAINBOARD', 'UPDATE_PRINTER_BOARD'] as const)(
    '%s does nothing more while another firmware upload is pending',
    async (command) => {
      mockRefuse.mockReturnValue(true);
      await menuDeviceActions[command](device);

      expect(mockCheckDeviceStatus).not.toHaveBeenCalled();
      expect(mockShowUploadFirmwareDialog).not.toHaveBeenCalled();
      expect(mockCheckFirmware).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['UPDATE_MAINBOARD', 'mainboard'],
    ['UPDATE_PRINTER_BOARD', 'headboard'],
  ] as const)('%s opens the upload dialog as before when nothing is pending', async (command, type) => {
    mockRefuse.mockReturnValue(false);
    await menuDeviceActions[command](device);

    expect(mockCheckDeviceStatus).toHaveBeenCalledWith(device);
    expect(mockShowUploadFirmwareDialog).toHaveBeenCalledWith(device, type);
  });
});
