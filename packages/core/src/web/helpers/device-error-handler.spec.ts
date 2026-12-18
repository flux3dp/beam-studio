jest.mock('@core/helpers/i18n', () => ({
  lang: {
    generic_error: { OPERATION_ERROR: 'Operation error [OE]' },
    monitor: {
      HARDWARE_ERROR_DOOR_OPENED: 'Close the door',
      HARDWARE_ERROR_FAN_FAILURE: 'Fan failure',
      unknown_machine_error: 'Unknown error (%s). Contact support.',
      USER_OPERATION: 'Follow the panel',
      USER_OPERATION_CHANGE_TOOLHEAD: 'Change the module',
    },
  },
}));

import DeviceErrorHandler from './device-error-handler';

const { translate } = DeviceErrorHandler;

describe('DeviceErrorHandler.translate', () => {
  test('object errors are stringified', () => {
    expect(translate({ foo: 'bar' })).toBe('{"foo":"bar"}');
  });

  test('generic errors', () => {
    expect(translate(['OPERATION_ERROR', 'X'])).toBe('Operation error [OE]');
  });

  test('known keys', () => {
    expect(translate(['HARDWARE_ERROR', 'DOOR_OPENED'])).toBe('Close the door');
    expect(translate('DOOR_OPENED')).toBe('Close the door');
    expect(translate('HARDWARE_ERROR_DOOR_OPENED')).toBe('Close the door');
    expect(translate(['USER_OPERATION', 'CHANGE_TOOLHEAD', 'HEADTYPE_X'])).toBe('Change the module');
  });

  test('HARDWARE_ERROR alias and main key fallbacks', () => {
    expect(translate(['SOME_STATE', 'FAN_FAILURE'])).toBe('Fan failure');
    expect(translate(['USER_OPERATION', 'NEW_THING'])).toBe('Follow the panel');
  });

  test('unknown errors name the code in a sentence', () => {
    expect(translate(['HARDWARE_ERROR', 'FOO_BAR'])).toBe('Unknown error (HARDWARE_ERROR FOO_BAR). Contact support.');
    expect(translate('SOMETHING_ELSE')).toBe('Unknown error (SOMETHING_ELSE). Contact support.');
  });

  test('the code is HTML-escaped', () => {
    expect(translate(['<b>', 'a&b', '"q\''])).toBe('Unknown error (&lt;b&gt; a&amp;b &quot;q&#39;). Contact support.');
  });

  test('empty input stays empty', () => {
    expect(translate([])).toBe('');
    expect(translate('')).toBe('');
    expect(translate(['', ''])).toBe('');
  });
});
