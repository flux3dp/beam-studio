const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

const mockShowDocumentSettings = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showDocumentSettings: (...args: any[]) => mockShowDocumentSettings(...args),
}));

import alertConstants from '@core/app/constants/alert-constants';
import i18n from '@core/helpers/i18n';

import { showUnavailableWorkareaAlert } from './showUnavailableWorkareaAlert';

describe('showUnavailableWorkareaAlert', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('offers Cancel as the focused default and Document Settings', () => {
    showUnavailableWorkareaAlert();
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const [args] = mockPopUp.mock.calls[0];

    expect(args).toMatchObject({
      id: 'workarea unavailable',
      message: i18n.lang.message.unavailableWorkarea,
      type: alertConstants.SHOW_POPUP_ERROR,
    });
    expect(args.message).toMatch(/^#804 /);
    expect(args.buttons).toHaveLength(2);
    expect(args.buttons[0]).toMatchObject({ autoFocus: true, isDismiss: true, label: i18n.lang.alert.cancel });
    expect(args.buttons[1]).toMatchObject({ label: i18n.lang.topbar.menu.document_setting, type: 'primary' });
    expect(args.buttons[1].autoFocus).toBeUndefined();
    expect(args.buttons[1].isDismiss).toBeUndefined();

    args.buttons[0].onClick();
    expect(mockShowDocumentSettings).not.toHaveBeenCalled();

    args.buttons[1].onClick();
    expect(mockShowDocumentSettings).toHaveBeenCalledWith({ focusWorkarea: true });
  });

  test('in Path Preview, says Document Settings ends the preview and ends it first', () => {
    const calls: string[] = [];
    const endsPreview = jest.fn(() => calls.push('end'));

    mockShowDocumentSettings.mockImplementation(() => calls.push('settings'));
    showUnavailableWorkareaAlert({ endsPreview });

    const [args] = mockPopUp.mock.calls[0];

    expect(args.message).toBe(
      `${i18n.lang.message.unavailableWorkarea}\n${i18n.lang.beambox.path_preview.settings_ends_preview}`,
    );

    args.buttons[0].onClick();
    expect(endsPreview).not.toHaveBeenCalled();

    args.buttons[1].onClick();
    expect(calls).toEqual(['end', 'settings']);
  });
});
