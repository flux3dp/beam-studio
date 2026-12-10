import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { ILang } from '@core/interfaces/ILang';

import { exportTask } from './exportTask';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

const mockUploadFcode = jest.fn();

jest.mock('@core/app/actions/beambox/export-funcs', () => ({
  uploadFcode: (...args: unknown[]) => mockUploadFcode(...args),
}));

const mockCheckOldFirmware = jest.fn();

jest.mock('@core/helpers/device/checkOldFirmware', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockCheckOldFirmware(...args),
}));

jest.mock('@core/app/actions/beambox/constant', () => ({ adorModels: ['ado1'], allowedWorkarea: {} }));
jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({ executeFirmwareUpdate: jest.fn() }));
jest.mock('@core/app/actions/progress-caller', () => ({ popById: jest.fn() }));
jest.mock('@core/app/constants/addOn', () => ({ getAddOnInfo: () => ({}) }));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { getState: () => ({}) } }));
jest.mock('@core/app/svgedit/workarea', () => ({ model: 'fbg1' }));
jest.mock('@core/helpers/api/alert-config', () => ({ read: () => true }));
jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({ setStatus: jest.fn() }));
jest.mock('@core/helpers/is-dev', () => () => false);
jest.mock('@core/helpers/variableText', () => ({ hasVariableText: () => false }));

const lang = {
  beambox: { popup: { should_update_firmware_to_continue: '#814' } },
  update: { firmware: { force_update_message: 'force' }, update: 'Update' },
} as unknown as ILang;

describe('exportTask', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckOldFirmware.mockResolvedValue(true);
  });

  it('sends a BeamGo job without the Beambox firmware checks', async () => {
    await exportTask({ model: 'fbg1', version: 'V2.0.79' } as IDeviceInfo, false, lang);

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockCheckOldFirmware).not.toHaveBeenCalled();
    expect(mockUploadFcode).toHaveBeenCalledTimes(1);
  });

  it('still blocks other machines below the usable firmware version', async () => {
    await exportTask({ model: 'fbm1', version: '1.4.0' } as IDeviceInfo, false, lang);

    expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ message: '#814' }));
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });
});
