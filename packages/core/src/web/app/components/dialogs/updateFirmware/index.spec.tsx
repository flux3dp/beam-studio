import { sprintf } from 'sprintf-js';

import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockShowInputLightbox = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showInputLightbox: (...args: any[]) => mockShowInputLightbox(...args),
}));

const mockUploadToDevice = jest.fn();

jest.mock('@core/helpers/device/updateFirmware/upload', () => ({
  uploadToDevice: (...args: any[]) => mockUploadToDevice(...args),
}));

jest.mock('./FirmwareUpdate', () => () => null);

import { showUploadFirmwareDialog } from './index';

const device = { name: 'My beamo', uuid: 'u1' } as IDeviceInfo;

describe('showUploadFirmwareDialog', () => {
  const t = i18n.lang.update.firmware;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test.each([
    ['mainboard', t.upload_mainboard_title],
    ['headboard', t.upload_printer_board_title],
  ] as const)('%s: warns about the target machine and only accepts .bin', (type, caption) => {
    showUploadFirmwareDialog(device, type);

    expect(mockShowInputLightbox).toHaveBeenCalledTimes(1);

    const [id, args] = mockShowInputLightbox.mock.calls[0];

    expect(id).toBe('upload-firmware');
    expect(args).toMatchObject({
      accept: '.bin',
      caption,
      confirmText: t.confirm,
      fileError: t.board_file_error,
      inputHeader: `${sprintf(t.manual_board_warning, 'My beamo')} ${t.do_not_power_off}`,
      type: 'file',
    });
    expect(args.inputHeader).toContain('My beamo');

    // the upload itself is unchanged: same device, file and type
    const file = new File(['x'], 'a.bin');

    args.onSubmit({ item: () => file });
    expect(mockUploadToDevice).toHaveBeenCalledWith(device, file, type);
  });

  test('firmware (.fxfw): no header, no extension check', () => {
    showUploadFirmwareDialog(device, 'firmware');

    const [, args] = mockShowInputLightbox.mock.calls[0];

    expect(args.caption).toBe(t.upload_firmware_title);
    expect(args.accept).toBeUndefined();
    expect(args.fileError).toBeUndefined();
    expect(args.inputHeader).toBeUndefined();
  });
});
