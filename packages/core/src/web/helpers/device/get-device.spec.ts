const mockYieldTo = jest.fn();
const mockEndSubTask = jest.fn();
const mockGetReport = jest.fn();
const mockOpenMessage = jest.fn();
const mockSelect = jest.fn();
const mockSetSelectedDevice = jest.fn();
const mockSelectDevice = jest.fn();
const mockStorageSet = jest.fn();
const device = { model: 'fbm2', serial: 'S1', uuid: 'u1' };

jest.mock('@core/helpers/device/background', () => ({ yieldTo: (...args: unknown[]) => mockYieldTo(...args) }));
jest.mock('@core/helpers/device-master', () => ({
  currentDevice: { control: { getMode: () => 'raw', isConnected: true }, info: { serial: 'S1' } },
  endSubTask: (...args: unknown[]) => mockEndSubTask(...args),
  getAvailableDevices: () => [],
  getReport: (...args: unknown[]) => mockGetReport(...args),
  select: (...args: unknown[]) => mockSelect(...args),
}));
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => device,
  setSelectedDevice: (...args: unknown[]) => mockSetSelectedDevice(...args),
}));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { INFO: 'info' },
}));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { getState: () => ({ workarea: 'fbm2' }) } }));
jest.mock('@core/app/actions/dialog-caller', () => ({
  selectDevice: (...args: unknown[]) => mockSelectDevice(...args),
}));
jest.mock('@core/helpers/check-software', () => () => true);
jest.mock('@core/helpers/i18n', () => ({ lang: { message: { device_not_found: { caption: 'not found' } } } }));
jest.mock('@core/implementations/storage', () => ({
  get: jest.fn(),
  set: (...args: unknown[]) => mockStorageSet(...args),
}));
jest.mock('./defaultDelayTable', () => ({ setDefaultDelayTable: jest.fn() }));
jest.mock('./fit-device-workarea-alert', () => jest.fn());
jest.mock('./promark/promark-info', () => ({ initPromarkInfo: jest.fn() }));

import { DEVICE_PICKER_EXITED } from '@core/app/constants/connection-constants';

import getDevice from './get-device';

describe('getDevice', () => {
  beforeEach(() => jest.clearAllMocks());

  it('asks a busy background task to yield before ending its sub-task', async () => {
    mockYieldTo.mockResolvedValue(true);
    mockGetReport.mockResolvedValue({ st_id: 0 });

    const res = await getDevice();

    expect(mockYieldTo).toHaveBeenCalledWith(device);
    expect(mockYieldTo.mock.invocationCallOrder[0]).toBeLessThan(mockEndSubTask.mock.invocationCallOrder[0]);
    expect(res).toEqual({ device: { ...device, st_id: 0 }, isWorkareaMatched: true });
  });

  it('hands back no device, touching nothing, when the user keeps the background task', async () => {
    mockYieldTo.mockResolvedValue(false);

    expect(await getDevice()).toEqual({ device: null });
    expect(mockEndSubTask).not.toHaveBeenCalled();
    expect(mockGetReport).not.toHaveBeenCalled();
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  it('ends the flow and keeps the selection when the picker is left through its footer', async () => {
    mockSelectDevice.mockResolvedValue(DEVICE_PICKER_EXITED);

    expect(await getDevice(true)).toEqual({ device: null });
    expect(mockSelectDevice).toHaveBeenCalledTimes(1);
    expect(mockSetSelectedDevice).not.toHaveBeenCalled();
    expect(mockStorageSet).not.toHaveBeenCalled();
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it('still selects and connects a machine picked in the list', async () => {
    const picked = { model: 'fbm2', serial: 'S2', uuid: 'u2' };

    mockSelectDevice.mockResolvedValue(picked);
    mockSelect.mockResolvedValue({ success: true });

    expect(await getDevice(true)).toEqual({ device: picked, isWorkareaMatched: true });
    expect(mockSetSelectedDevice).toHaveBeenCalledWith(picked);
    expect(mockStorageSet).toHaveBeenCalledWith('selected-device', 'u2');
    expect(mockSelect).toHaveBeenCalledWith(picked);
  });

  it('ends the flow and keeps the selection when the picker is dismissed', async () => {
    mockSelectDevice.mockResolvedValue(null);

    expect(await getDevice(true)).toEqual({ device: null });
    expect(mockSetSelectedDevice).not.toHaveBeenCalled();
    expect(mockStorageSet).not.toHaveBeenCalled();
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it('does not reconnect the old machine when the picker opened after a failed reconnect is dismissed', async () => {
    mockYieldTo.mockResolvedValue(true);
    mockGetReport.mockResolvedValue(undefined);
    mockSelectDevice.mockResolvedValue(null);

    expect(await getDevice()).toEqual({ device: null });
    expect(mockSelectDevice).toHaveBeenCalledTimes(1);
    expect(mockSetSelectedDevice).not.toHaveBeenCalled();
    expect(mockSelect).not.toHaveBeenCalled();
  });
});
