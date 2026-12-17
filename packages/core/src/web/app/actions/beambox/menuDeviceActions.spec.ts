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

const mockPopUp = jest.fn();
const mockClearScene = jest.fn();
const mockImportImage = jest.fn();
const mockCalibrateCamera = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({
  clearScene: () => mockClearScene(),
  importImage: () => mockImportImage(),
}));
jest.mock('@core/app/actions/beambox/constant', () => ({}));
jest.mock('@core/app/actions/dialog-caller', () => ({}));
jest.mock('@core/app/actions/message-caller', () => ({}));
jest.mock('@core/app/actions/monitor-controller', () => ({}));
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/components/dialogs/camera', () => ({
  calibrateCamera: (...args: unknown[]) => mockCalibrateCamera(...args),
}));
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
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));
jest.mock('@core/helpers/maintenance/records', () => ({}));
jest.mock('@core/helpers/version-checker', () => ({}));
jest.mock('@core/implementations/dialog', () => ({}));

import { hashMap } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import type { IAlert } from '@core/interfaces/IAlert';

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

describe('Machine > Calibration', () => {
  const { lang } = i18n;
  const originalHash = location.hash;
  const alert = (): IAlert => mockPopUp.mock.calls[0][0];

  beforeEach(() => {
    jest.clearAllMocks();
    location.hash = hashMap.welcome;
  });

  afterEach(() => {
    location.hash = originalHash;
  });

  it.each([
    'CALIBRATE_BEAMBOX_CAMERA',
    'CALIBRATE_BEAMBOX_CAMERA_BORDERLESS',
    'CALIBRATE_CAMERA_ADVANCED',
    'CALIBRATE_CAMERA_V2_FACTORY',
    'CALIBRATE_CAMERA_WIDE_ANGLE',
    'CALIBRATE_DIODE_MODULE',
    'CALIBRATE_IR_MODULE',
    'CALIBRATE_PRINT_AND_CUT',
    'CALIBRATE_PRINTER_4C_MODULE',
    'CALIBRATE_PRINTER_MODULE',
    'CALIBRATE_UV_VARNISH_MODULE',
    'CALIBRATE_UV_WHITE_INK_MODULE',
  ] as const)('%s asks for a project on Welcome, before checking the machine', async (command) => {
    await menuDeviceActions[command](device);

    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(alert().message).toBe(lang.support.panels.calibration_project);
    expect(alert().buttons?.find((button) => button.isDismiss)).toEqual(
      expect.objectContaining({ label: lang.alert.cancel }),
    );
    expect(mockCheckDeviceStatus).not.toHaveBeenCalled();
    expect(mockCalibrateCamera).not.toHaveBeenCalled();
    expect(mockClearScene).not.toHaveBeenCalled();
    expect(mockImportImage).not.toHaveBeenCalled();
  });

  it.each([
    [lang.welcome_page.new_project, mockClearScene, mockImportImage],
    [lang.topbar.menu.open, mockImportImage, mockClearScene],
  ] as const)('%s uses the Welcome command without starting calibration', async (label, action, other) => {
    await menuDeviceActions.CALIBRATE_BEAMBOX_CAMERA(device);
    alert().buttons!.find((button) => button.label === label)!.onClick!();

    expect(action).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    expect(mockCalibrateCamera).not.toHaveBeenCalled();
  });

  it('leaves an editor opened under a stale prompt untouched and runs only a fresh calibration request', async () => {
    await menuDeviceActions.CALIBRATE_BEAMBOX_CAMERA(device);
    location.hash = hashMap.editor;
    alert().buttons!.forEach((button) => button.onClick?.());
    expect(mockClearScene).not.toHaveBeenCalled();
    expect(mockImportImage).not.toHaveBeenCalled();
    expect(mockCalibrateCamera).not.toHaveBeenCalled();

    await menuDeviceActions.CALIBRATE_CAMERA_ADVANCED(device);
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockCalibrateCamera).toHaveBeenCalledWith(device, { isAdvanced: true });
  });

  it('retains the generic page check for setup and for manual configuration', async () => {
    await menuDeviceActions.MANUAL_CONFIGURATION(device);
    location.hash = hashMap.machineSetup;
    await menuDeviceActions.CALIBRATE_BEAMBOX_CAMERA(device);

    expect(mockPopUp).toHaveBeenCalledTimes(2);
    for (const [popup] of mockPopUp.mock.calls) {
      expect(popup.message).toBe(lang.calibration.please_goto_editor_first);
      expect(popup.buttons).toBeUndefined();
    }
  });
});
