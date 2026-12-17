import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: unknown[]) => mockPopUp(...args),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { ERROR: 2, SUCCESS: 1 },
}));

const mockShowNetworkTestingPanel = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showNetworkTestingPanel: (...args: unknown[]) => mockShowNetworkTestingPanel(...args),
}));

const mockSelect = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  select: (...args: unknown[]) => mockSelect(...args),
}));

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({}));
jest.mock('@core/app/actions/beambox/export-funcs', () => ({}));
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
jest.mock('@core/app/components/dialogs/updateFirmware', () => ({}));
jest.mock('@core/helpers/check-device-status', () => ({}));
jest.mock('@core/helpers/device/camera/backUpCalibrationData', () => ({}));
jest.mock('@core/helpers/device/checkBlockedSerial', () => ({}));
jest.mock('@core/helpers/device/promark/cached-task-lens', () => ({}));
jest.mock('@core/helpers/device/updateFirmware/checkFirmware', () => ({}));
jest.mock('@core/helpers/device/updateFirmware/firmwareUpdater', () => ({}));
jest.mock('@core/helpers/hashHelper', () => ({}));
jest.mock('@core/helpers/maintenance/records', () => ({}));
jest.mock('@core/helpers/variableText', () => ({}));
jest.mock('@core/implementations/dialog', () => ({}));

import menuDeviceActions from './menuDeviceActions';

const makeDevice = (overrides: Partial<IDeviceInfo>): IDeviceInfo =>
  ({
    ipaddr: '192.168.1.5',
    model: 'fbm2',
    name: 'My beamo',
    serial: 'FB2ABC',
    uuid: 'uuid-1',
    version: '6.0.0',
    ...overrides,
  }) as IDeviceInfo;

const openMachineInfo = async (device: IDeviceInfo) => {
  await menuDeviceActions.MACHINE_INFO(device);

  const { message } = mockPopUp.mock.calls[0][0];

  return render(<>{message}</>);
};

describe('MACHINE_INFO', () => {
  const writeText = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  });

  test('shows the product name with the model code', async () => {
    const { getByText } = await openMachineInfo(makeDevice({ model: 'fbm2' }));

    expect(getByText('beamo II (FBM2)', { selector: 'dd' })).toBeInTheDocument();
    expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ id: 'machine-info' }));
  });

  test('an unknown model keeps its code', async () => {
    const { getByText } = await openMachineInfo(makeDevice({ model: 'xyz1' as any }));

    expect(getByText('XYZ1', { selector: 'dd' })).toBeInTheDocument();
  });

  test('Copy Info copies the shown rows and keeps the dialog open', async () => {
    writeText.mockResolvedValue(undefined);

    const { getByRole } = await openMachineInfo(makeDevice({}));

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Copy Info' }));
    });

    expect(writeText).toHaveBeenCalledWith(
      [
        'Model Name: beamo II (FBM2)',
        'IP: 192.168.1.5',
        'Serial Number: FB2ABC',
        'Firmware Version: 6.0.0',
        'UUID: uuid-1',
      ].join('\n'),
    );
    expect(mockOpenMessage).toHaveBeenCalledWith({ content: 'Machine info copied.', level: 1 });
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockShowNetworkTestingPanel).not.toHaveBeenCalled();
  });

  test('a failed copy says so', async () => {
    writeText.mockRejectedValue(new Error('denied'));

    const { getByRole } = await openMachineInfo(makeDevice({}));

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Copy Info' }));
    });

    expect(mockOpenMessage).toHaveBeenCalledWith({
      content: 'Couldn’t copy machine info. Select the text and copy it manually.',
      level: 2,
    });
    expect(getByRole('button', { name: 'Copy Info' })).toBeInTheDocument();
  });

  test('the footer still opens Network Test for this machine', async () => {
    await menuDeviceActions.MACHINE_INFO(makeDevice({}));

    const { buttonLabels, callbacks } = mockPopUp.mock.calls[0][0];

    expect(buttonLabels).toEqual(['Network Test', 'OK']);
    callbacks[0]();
    expect(mockShowNetworkTestingPanel).toHaveBeenCalledWith('192.168.1.5');
  });
});
