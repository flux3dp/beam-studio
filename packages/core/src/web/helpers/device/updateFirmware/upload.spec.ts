import { refuseIfFirmwareUploadPending, uploadToDevice } from './upload';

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
      firmware: {
        awaiting_result: 'May still be updating.',
        do_not_power_off: 'Do not turn off.',
        upload_already_pending: 'Wait for the update on %s.',
      },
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

  describe('one pending upload per tab', () => {
    const pendingNotice = (name: string) => ({
      content: `Wait for the update on ${name}.`,
      duration: 8,
      key: 'firmware-upload-already-pending',
      level: 3,
    });
    const holdUpload = () => {
      let finish!: () => void;
      let fail!: (e: Error) => void;

      mockUpdateFirmware.mockReturnValueOnce(
        new Promise<void>((resolve, reject) => {
          finish = resolve;
          fail = reject;
        }),
      );

      return { fail: (e: Error) => fail(e), finish: () => finish() };
    };
    const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

    it('refuses a second upload, to any machine and of any type, while the first is pending', async () => {
      const upload = holdUpload();
      const first = uploadToDevice({ name: 'Beamo A', serial: 'A1', uuid: 'a' } as any, file);

      await flush();
      // hidden or not, at 100 % or not: still pending
      mockOpenSteppingProgress.mock.calls[0][0].onHide();
      await uploadToDevice({ name: 'Beamo A', serial: 'A1', uuid: 'a' } as any, file, 'mainboard');
      await uploadToDevice({ name: 'Ador B', serial: 'B1', uuid: 'b' } as any, file, 'headboard');

      expect(mockOpenMessage).toHaveBeenCalledWith(pendingNotice('Beamo A'));
      expect(mockOpenMessage.mock.calls.filter(([m]) => m.key === 'firmware-upload-already-pending')).toHaveLength(2);
      expect(mockSelect).toHaveBeenCalledTimes(1);
      expect(mockOpenSteppingProgress).toHaveBeenCalledTimes(1);
      expect(mockUpdateFirmware).toHaveBeenCalledTimes(1);
      expect(refuseIfFirmwareUploadPending()).toBe(true);

      upload.finish();
      await first;
      expect(mockHandleUpdateFinish).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(refuseIfFirmwareUploadPending()).toBe(false);
    });

    it('refuses a second submission made at the same moment, before the machine is selected', async () => {
      let selected!: (value: { success: boolean }) => void;

      mockSelect.mockReturnValueOnce(
        new Promise((resolve) => {
          selected = resolve;
        }),
      );

      const first = uploadToDevice(device, file);

      await uploadToDevice(device, file);
      expect(mockSelect).toHaveBeenCalledTimes(1);
      selected({ success: true });
      await first;
      expect(mockUpdateFirmware).toHaveBeenCalledTimes(1);
    });

    it('names the machine by serial, then by ID, when it has no name', async () => {
      const upload = holdUpload();
      const first = uploadToDevice({ serial: '', uuid: 'uuid-1' } as any, file);

      await flush();
      expect(refuseIfFirmwareUploadPending()).toBe(true);
      expect(mockOpenMessage).toHaveBeenLastCalledWith(pendingNotice('uuid-1'));
      upload.finish();
      await first;

      const upload2 = holdUpload();
      const second = uploadToDevice({ serial: 'S9', uuid: 'uuid-2' } as any, file);

      await flush();
      refuseIfFirmwareUploadPending();
      expect(mockOpenMessage).toHaveBeenLastCalledWith(pendingNotice('S9'));
      upload2.finish();
      await second;
    });

    it('releases the guard after a failed upload', async () => {
      const upload = holdUpload();
      const first = uploadToDevice(device, file);

      await flush();
      upload.fail(new Error('failed'));
      await first;
      expect(mockHandleUpdateFinish).toHaveBeenCalledWith(false);
      expect(refuseIfFirmwareUploadPending()).toBe(false);
    });

    it('releases the guard when the machine cannot be selected, or selecting throws', async () => {
      mockSelect.mockResolvedValueOnce({ success: false });
      await uploadToDevice(device, file);
      expect(refuseIfFirmwareUploadPending()).toBe(false);

      mockSelect.mockRejectedValueOnce(new Error('select'));
      await expect(uploadToDevice(device, file)).rejects.toThrow('select');
      expect(refuseIfFirmwareUploadPending()).toBe(false);
      expect(mockOpenMessage).not.toHaveBeenCalled();
    });
  });
});
