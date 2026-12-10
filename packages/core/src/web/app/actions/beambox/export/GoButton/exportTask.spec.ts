import { useDocumentStore } from '@core/app/stores/documentStore';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

const mockUploadFcode = jest.fn();

jest.mock('@core/app/actions/beambox/export-funcs', () => ({
  uploadFcode: (...args: any[]) => mockUploadFcode(...args),
}));

const mockExecuteFirmwareUpdate = jest.fn();

jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({
  executeFirmwareUpdate: (...args: any[]) => mockExecuteFirmwareUpdate(...args),
}));

jest.mock('@core/app/actions/progress-caller', () => ({ popById: jest.fn() }));

const mockWorkarea = { model: 'fbm1' };

jest.mock('@core/app/svgedit/workarea', () => mockWorkarea);

const mockRead = jest.fn();

jest.mock('@core/helpers/api/alert-config', () => ({
  read: (...args: any[]) => mockRead(...args),
  write: jest.fn(),
}));

const mockCheckOldFirmware = jest.fn();

jest.mock(
  '@core/helpers/device/checkOldFirmware',
  () =>
    (...args: any[]) =>
      mockCheckOldFirmware(...args),
);
jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({ setStatus: jest.fn() }));

// the shared mock is always dev; the Ador firmware blocks only run outside dev. The default export
// is replaced in place because other modules call it while this spec is still importing.
jest.mock('@core/helpers/is-dev', () => ({
  ...jest.requireActual('@mocks/@core/helpers/is-dev'),
  __esModule: true,
  default: jest.fn(() => true),
}));
jest.mock('@core/helpers/variableText', () => ({ hasVariableText: () => false }));

const mockShowFirmwareTooOldAlert = jest.fn();

jest.mock('../showFirmwareTooOldAlert', () => ({
  showFirmwareTooOldAlert: (...args: any[]) => mockShowFirmwareTooOldAlert(...args),
}));

const mockShowUnavailableWorkareaAlert = jest.fn();

jest.mock('../showUnavailableWorkareaAlert', () => ({
  showUnavailableWorkareaAlert: (...args: any[]) => mockShowUnavailableWorkareaAlert(...args),
}));

import isDev from '@core/helpers/is-dev';

import { exportTask } from './exportTask';

const mockIsDev = isDev as jest.Mock;

const run = (device: Partial<IDeviceInfo>) =>
  exportTask({ model: 'fbm1', version: '5.0.0', ...device } as IDeviceInfo, true, i18n.lang);

const forceUpdateIds = () => mockPopUp.mock.calls.map(([args]) => args.id);

describe('exportTask start checks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWorkarea.model = 'fbm1';
    mockIsDev.mockReturnValue(false);
    mockCheckOldFirmware.mockResolvedValue(true);
    // every "don't show again" warning is suppressed
    mockRead.mockReturnValue(true);
    useDocumentStore.setState({ 'enable-job-origin': false, rotary_mode: false });
  });

  test('uploads when every check passes', async () => {
    await run({});
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockUploadFcode).toHaveBeenCalledWith(expect.objectContaining({ model: 'fbm1' }), true);
  });

  test('forces an update on 4.1.1', async () => {
    await run({ version: '4.1.1' });
    expect(forceUpdateIds()).toEqual(['4.1.1-version-alert']);
    expect(mockPopUp.mock.calls[0][0].message).toBe(i18n.lang.update.firmware.force_update_message);
    mockPopUp.mock.calls[0][0].callbacks();
    expect(mockExecuteFirmwareUpdate).toHaveBeenCalledTimes(1);
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });

  test('forces an update for rotary on 4.1.5 / 4.1.6', async () => {
    useDocumentStore.setState({ rotary_mode: true });
    await run({ version: '4.1.6' });
    expect(forceUpdateIds()).toEqual(['4.1.5,6-rotary-alert']);
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });

  test('forces an update on Ador firmware without FCODE_V3 outside dev only', async () => {
    mockWorkarea.model = 'ado1';
    await run({ model: 'ado1', version: '5.1.17' });
    expect(forceUpdateIds()).toEqual(['ador-fcode-v3']);
    expect(mockUploadFcode).not.toHaveBeenCalled();

    jest.clearAllMocks();
    mockIsDev.mockReturnValue(true);
    await run({ model: 'ado1', version: '5.1.17' });
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockUploadFcode).toHaveBeenCalledTimes(1);
  });

  test('forces an update for Ador rotary', async () => {
    mockWorkarea.model = 'ado1';
    useDocumentStore.setState({ rotary_mode: true });
    await run({ model: 'ado1', version: '5.3.1' });
    expect(forceUpdateIds()).toEqual(['ador-rotary']);
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });

  test('stops with #814 below the usable version', async () => {
    await run({ version: '1.4.8' });
    expect(mockShowFirmwareTooOldAlert).toHaveBeenCalledWith('fatal-occurred');
    expect(mockCheckOldFirmware).not.toHaveBeenCalled();
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });

  test('stops when the old firmware suggestion is not dismissed', async () => {
    mockCheckOldFirmware.mockResolvedValue(false);
    await run({});
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });

  test('stops with #804 when the work area is not allowed on the machine', async () => {
    mockWorkarea.model = 'fbm2';
    await run({});
    expect(mockShowUnavailableWorkareaAlert).toHaveBeenCalledTimes(1);
    expect(mockShowUnavailableWorkareaAlert).toHaveBeenCalledWith();
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });
});
