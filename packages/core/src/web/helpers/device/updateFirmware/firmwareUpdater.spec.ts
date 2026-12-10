const mockRefuse = jest.fn();
const mockUploadToDevice = jest.fn();

jest.mock('./upload', () => ({
  refuseIfFirmwareUploadPending: () => mockRefuse(),
  uploadToDevice: (...args: unknown[]) => mockUploadToDevice(...args),
}));

const mockShowFirmwareUpdateDialog = jest.fn();
const mockShowUploadFirmwareDialog = jest.fn();

jest.mock('@core/app/components/dialogs/updateFirmware', () => ({
  showFirmwareUpdateDialog: (...args: unknown[]) => mockShowFirmwareUpdateDialog(...args),
  showUploadFirmwareDialog: (...args: unknown[]) => mockShowUploadFirmwareDialog(...args),
}));

jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: jest.fn() }));
jest.mock('@core/app/actions/message-caller', () => ({ MessageLevel: {}, openMessage: jest.fn() }));

import firmwareUpdater from './firmwareUpdater';

const device = { name: 'Beamo' } as any;
const update = {
  changelog_en: '',
  changelog_zh: '',
  downloadUrl: 'https://x/fw',
  latestVersion: '9',
  needUpdate: true,
} as const;

describe('firmwareUpdater', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRefuse.mockReturnValue(false);
  });

  it('opens the update dialog when no upload is pending', () => {
    firmwareUpdater(update, device);
    expect(mockShowFirmwareUpdateDialog).toHaveBeenCalledTimes(1);

    firmwareUpdater({ needUpdate: false }, device, true);
    expect(mockShowUploadFirmwareDialog).toHaveBeenCalledWith(device, 'firmware');
  });

  it('opens nothing while another firmware upload is pending', () => {
    mockRefuse.mockReturnValue(true);
    firmwareUpdater(update, device);
    firmwareUpdater({ needUpdate: false }, device, true);

    expect(mockRefuse).toHaveBeenCalledTimes(2);
    expect(mockShowFirmwareUpdateDialog).not.toHaveBeenCalled();
    expect(mockShowUploadFirmwareDialog).not.toHaveBeenCalled();
    expect(mockUploadToDevice).not.toHaveBeenCalled();
  });
});
