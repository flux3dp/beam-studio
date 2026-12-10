import { uploadToDevice } from './upload';

const mockOpenSteppingProgress = jest.fn();
const mockUpdate = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openSteppingProgress: (...args: unknown[]) => mockOpenSteppingProgress(...args),
  popById: (...args: unknown[]) => mockPopById(...args),
  update: (...args: unknown[]) => mockUpdate(...args),
}));

const mockSelect = jest.fn();
const mockUpdateFirmware = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  select: (...args: unknown[]) => mockSelect(...args),
  updateFirmware: (...args: unknown[]) => mockUpdateFirmware(...args),
}));

jest.mock('@core/helpers/i18n', () => ({
  lang: {
    topbar: { menu: { update_firmware: 'Update Firmware' } },
    update: {
      firmware: { awaiting_result: 'May still be updating.', do_not_power_off: 'Do not turn off.' },
      updating: 'Updating...',
    },
  },
}));

const mockOpenMessage = jest.fn();
const mockCloseMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  closeMessage: (...args: unknown[]) => mockCloseMessage(...args),
  MessageLevel: { INFO: 3, WARNING: 4 },
  openMessage: (...args: unknown[]) => mockOpenMessage(...args),
}));

const mockHandleUpdateFinish = jest.fn();

jest.mock('./handleUpdateFinish', () => ({
  handleUpdateFinish: (...args: unknown[]) => mockHandleUpdateFinish(...args),
}));

const device = { name: 'device' } as any;
const file = new File([''], 'firmware.fxfw');

describe('uploadToDevice', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSelect.mockResolvedValue({ success: true });
  });

  it('does nothing when the machine cannot be selected', async () => {
    mockSelect.mockResolvedValue({ success: false });
    await uploadToDevice(device, file);
    expect(mockOpenSteppingProgress).not.toHaveBeenCalled();
    expect(mockUpdateFirmware).not.toHaveBeenCalled();
  });

  it('shows a progress dialog that cannot be cancelled and warns not to power off', async () => {
    mockUpdateFirmware.mockImplementation(async (_file, _type, onProgress) => {
      onProgress({ percentage: 12.345 });
    });
    await uploadToDevice(device, file);

    const opened = mockOpenSteppingProgress.mock.calls[0][0];

    expect(opened.message).toBe('Updating...<br/>Do not turn off.');
    // no onCancel: the dialog then has no Cancel button, as nothing here can stop the upload
    expect(opened.onCancel).toBeUndefined();
    expect(mockUpdate).toHaveBeenCalledWith(
      'update-firmware',
      expect.objectContaining({ message: 'Updating... (12.35%)<br/>Do not turn off.', percentage: '12.35' }),
    );
    expect(mockHandleUpdateFinish).toHaveBeenCalledWith(true);
    expect(mockPopById).toHaveBeenCalledWith('update-firmware');
  });

  it('reports a failed upload and still closes the dialog', async () => {
    mockUpdateFirmware.mockRejectedValue(new Error('failed'));
    await uploadToDevice(device, file);
    expect(mockHandleUpdateFinish).toHaveBeenCalledWith(false);
    expect(mockPopById).toHaveBeenCalledWith('update-firmware');
  });

  describe('Hide Progress', () => {
    it('offers Hide only after 60 s without progress, never on Esc, with the power warning as explanation', async () => {
      await uploadToDevice(device, file);

      expect(mockOpenSteppingProgress.mock.calls[0][0]).toMatchObject({
        hideHint: 'May still be updating. Do not turn off.',
        id: 'update-firmware',
        revealOnEsc: false,
        stallRevealMs: 60000,
      });
    });

    it('keeps the power warning on screen once hidden and clears it before the result', async () => {
      let finishUpload!: () => void;

      mockUpdateFirmware.mockReturnValue(
        new Promise<void>((resolve) => {
          finishUpload = resolve;
        }),
      );

      const pending = uploadToDevice(device, file);

      await new Promise((resolve) => setTimeout(resolve, 0));
      mockOpenSteppingProgress.mock.calls[0][0].onHide();
      expect(mockOpenMessage).toHaveBeenCalledWith({
        content: 'May still be updating. Do not turn off.',
        duration: 0,
        key: 'firmware-update-pending',
        level: 4,
      });
      expect(mockCloseMessage).not.toHaveBeenCalled();

      finishUpload();
      await pending;
      expect(mockCloseMessage).toHaveBeenCalledWith('firmware-update-pending');
      expect(mockCloseMessage.mock.invocationCallOrder[0]).toBeLessThan(
        mockHandleUpdateFinish.mock.invocationCallOrder[0],
      );
      expect(mockHandleUpdateFinish).toHaveBeenCalledTimes(1);
      expect(mockHandleUpdateFinish).toHaveBeenCalledWith(true);
    });

    it('clears the warning before reporting a failure, once', async () => {
      mockUpdateFirmware.mockRejectedValue(new Error('failed'));
      await uploadToDevice(device, file);
      expect(mockCloseMessage).toHaveBeenCalledWith('firmware-update-pending');
      expect(mockHandleUpdateFinish).toHaveBeenCalledTimes(1);
      expect(mockHandleUpdateFinish).toHaveBeenCalledWith(false);
    });
  });
});
