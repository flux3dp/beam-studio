const mockYieldTo = jest.fn();
const mockEndSubTask = jest.fn();
const mockGetReport = jest.fn();
const mockOpenMessage = jest.fn();
const mockSelect = jest.fn();
const mockSetSelectedDevice = jest.fn();
const mockSelectDevice = jest.fn();
const mockStorageSet = jest.fn();
const mockStorageGet = jest.fn();
const mockStorageRemoveAt = jest.fn();
const mockGetAvailableDevices = jest.fn();
const mockCurrentDevice = { control: { getMode: () => 'raw', isConnected: true }, info: { serial: 'S1' } };
const device = { model: 'fbm2', serial: 'S1', uuid: 'u1' };

jest.mock('@core/helpers/device/background', () => ({ yieldTo: (...args: unknown[]) => mockYieldTo(...args) }));
jest.mock('@core/helpers/device-master', () => ({
  get currentDevice() {
    return mockCurrentDevice;
  },
  endSubTask: (...args: unknown[]) => mockEndSubTask(...args),
  getAvailableDevices: () => mockGetAvailableDevices(),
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
  MessageLevel: { INFO: 'info', SUCCESS: 'success' },
}));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { getState: () => ({ workarea: 'fbm2' }) } }));
jest.mock('@core/app/actions/dialog-caller', () => ({
  selectDevice: (...args: unknown[]) => mockSelectDevice(...args),
}));
jest.mock('@core/helpers/check-software', () => () => true);
jest.mock('@core/helpers/i18n', () => ({
  lang: {
    initialize: { connect_machine_ip: { connected_to: 'Connected to %s' } },
    message: { device_not_found: { caption: 'not found' } },
  },
}));
jest.mock('@core/implementations/storage', () => ({
  get: (...args: unknown[]) => mockStorageGet(...args),
  removeAt: (...args: unknown[]) => mockStorageRemoveAt(...args),
  set: (...args: unknown[]) => mockStorageSet(...args),
}));
jest.mock('./defaultDelayTable', () => ({ setDefaultDelayTable: jest.fn() }));
jest.mock('./fit-device-workarea-alert', () => jest.fn());
jest.mock('./promark/promark-info', () => ({ initPromarkInfo: jest.fn() }));

import { DEVICE_PICKER_EXITED } from '@core/app/constants/connection-constants';

import getDevice from './get-device';

describe('getDevice', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAvailableDevices.mockReturnValue([]);
    mockStorageGet.mockReturnValue(undefined);
    mockCurrentDevice.control.isConnected = true;
  });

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
    expect(mockSelect).toHaveBeenCalledWith(picked, { cancellable: true });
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

  describe('connection feedback', () => {
    const picked = { model: 'fbm2', name: 'beamo II (Test)', serial: 'S2', uuid: 'u2' };
    const connectedToast = {
      content: 'Connected to beamo II (Test)',
      duration: 2,
      key: 'device-connected',
      level: 'success',
    };

    it('confirms a machine picked in the list once it connects', async () => {
      mockSelectDevice.mockResolvedValue(picked);
      mockSelect.mockResolvedValue({ success: true });

      await getDevice(true);
      expect(mockOpenMessage).toHaveBeenCalledTimes(1);
      expect(mockOpenMessage).toHaveBeenCalledWith(connectedToast);
    });

    it('confirms re-activating the selected machine too', async () => {
      mockSelectDevice.mockResolvedValue(device);
      mockSelect.mockResolvedValue({ success: true });

      await getDevice(true);
      expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    });

    it('says nothing when the linking prompt has already named the machine', async () => {
      mockSelectDevice.mockResolvedValue(picked);
      mockSelect.mockResolvedValue({ linkPromptShown: true, success: true });

      await getDevice(true);
      expect(mockOpenMessage).not.toHaveBeenCalled();
    });

    it('says nothing for a failed connection', async () => {
      mockSelectDevice.mockResolvedValue(picked);
      mockSelect.mockResolvedValue({ success: false });

      expect(await getDevice(true)).toEqual({ device: null });
      expect(mockOpenMessage).not.toHaveBeenCalled();
    });

    it('says nothing for the auto-connect single machine', async () => {
      mockStorageGet.mockImplementation((key: string) => (key === 'auto_connect' ? true : undefined));
      mockGetAvailableDevices.mockReturnValue([picked]);
      mockCurrentDevice.control.isConnected = false;
      mockYieldTo.mockResolvedValue(true);
      mockSelect.mockResolvedValueOnce({ success: false }).mockResolvedValueOnce({ success: true });

      const res = await getDevice();

      expect(res.device).toEqual(picked);
      expect(mockSelectDevice).not.toHaveBeenCalled();
      expect(mockOpenMessage).not.toHaveBeenCalledWith(connectedToast);
    });

    it('says nothing when the existing selection is reused', async () => {
      mockYieldTo.mockResolvedValue(true);
      mockGetReport.mockResolvedValue({ st_id: 0 });

      await getDevice();
      expect(mockOpenMessage).not.toHaveBeenCalled();
    });

    it('cancelled: puts the previous selection and default back and ends the flow quietly', async () => {
      const button = document.createElement('button');

      document.body.appendChild(button);
      button.focus();
      mockStorageGet.mockImplementation((key: string) => (key === 'selected-device' ? 'u1' : undefined));
      mockSelectDevice.mockImplementation(async () => {
        // the picker took focus while open
        (document.activeElement as HTMLElement)?.blur();

        return picked;
      });
      mockSelect.mockResolvedValue({ cancelled: true, success: false });

      expect(await getDevice(true)).toEqual({ device: null });
      expect(mockSetSelectedDevice.mock.calls).toEqual([[picked], [device]]);
      expect(mockStorageSet.mock.calls).toEqual([
        ['selected-device', 'u2'],
        ['selected-device', 'u1'],
      ]);
      expect(mockOpenMessage).not.toHaveBeenCalled();
      expect(mockSelectDevice).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(button);
      button.remove();
    });

    it('cancelled with no stored default: the default is removed again', async () => {
      mockSelectDevice.mockResolvedValue(picked);
      mockSelect.mockResolvedValue({ cancelled: true, success: false });

      expect(await getDevice(true)).toEqual({ device: null });
      expect(mockStorageRemoveAt).toHaveBeenCalledWith('selected-device');
    });

    it('cancelled while reconnecting the existing selection: no retry picker, no error', async () => {
      mockYieldTo.mockResolvedValue(true);
      mockCurrentDevice.control.isConnected = false;
      mockSelect.mockResolvedValue({ cancelled: true, success: false });

      expect(await getDevice()).toEqual({ device: null });
      expect(mockSelect).toHaveBeenCalledWith(device, { cancellable: true });
      expect(mockSelectDevice).not.toHaveBeenCalled();
      expect(mockGetReport).not.toHaveBeenCalled();
      expect(mockOpenMessage).not.toHaveBeenCalled();
      expect(mockSetSelectedDevice).not.toHaveBeenCalled();
    });
  });
});
