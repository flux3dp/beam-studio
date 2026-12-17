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

jest.mock('@core/app/actions/progress-caller', () => ({ popById: jest.fn() }));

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
jest.mock('@core/helpers/variableText', () => ({ hasVariableText: () => false }));

import { exportTask } from './exportTask';

const run = (device: Partial<IDeviceInfo>) =>
  exportTask({ model: 'fbm1', version: '5.0.0', ...device } as IDeviceInfo, true, i18n.lang);

describe('exportTask', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckOldFirmware.mockResolvedValue(true);
    // every "don't show again" warning is suppressed
    mockRead.mockReturnValue(true);
    useDocumentStore.setState({ 'enable-job-origin': false, rotary_mode: false });
  });

  test('uploads when the old firmware suggestion passes', async () => {
    await run({});
    expect(mockCheckOldFirmware).toHaveBeenCalledWith('5.0.0');
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockUploadFcode).toHaveBeenCalledWith(expect.objectContaining({ model: 'fbm1' }), true);
  });

  test('sends a BeamGo job without the Beambox old firmware suggestion', async () => {
    await run({ model: 'fbg1', version: 'V2.0.79' });
    expect(mockCheckOldFirmware).not.toHaveBeenCalled();
    expect(mockUploadFcode).toHaveBeenCalledTimes(1);
  });

  test('stops when the old firmware suggestion is not dismissed', async () => {
    mockCheckOldFirmware.mockResolvedValue(false);
    await run({});
    expect(mockUploadFcode).not.toHaveBeenCalled();
  });

  test('leaves the firmware and work area blocks to checkExportBlockers', async () => {
    useDocumentStore.setState({ rotary_mode: true });
    await run({ model: 'fbm2', version: '4.1.1' });
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockUploadFcode).toHaveBeenCalledTimes(1);
  });

  test('still shows the job origin warning', async () => {
    useDocumentStore.setState({ 'enable-job-origin': true });
    mockRead.mockImplementation((key: string) => key !== 'skip-job-origin-warning');
    mockPopUp.mockImplementation(({ callbacks }) => callbacks());
    await run({});
    expect(mockPopUp).toHaveBeenCalledWith(
      expect.objectContaining({ message: i18n.lang.topbar.alerts.job_origin_warning }),
    );
    expect(mockUploadFcode).toHaveBeenCalledTimes(1);
  });
});
