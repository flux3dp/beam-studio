const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

import alertConstants from '@core/app/constants/alert-constants';

import { showFirmwareTooOldAlert } from './showFirmwareTooOldAlert';

describe('showFirmwareTooOldAlert', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('says to update with an SD card and offers a focused OK only', () => {
    showFirmwareTooOldAlert('fatal-occurred');
    expect(mockPopUp).toHaveBeenCalledWith({
      buttons: [{ autoFocus: true, isDismiss: true, label: 'OK', onClick: expect.any(Function), type: 'primary' }],
      id: 'fatal-occurred',
      message: '#814 The firmware version is too old. Please update the firmware using an SD card.',
      type: alertConstants.SHOW_POPUP_ERROR,
    });
  });

  test('keeps the id optional', () => {
    showFirmwareTooOldAlert();
    expect(mockPopUp.mock.calls[0][0].id).toBeUndefined();
  });
});
