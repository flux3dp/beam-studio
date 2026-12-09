import { renderHook } from '@testing-library/react';

import { TestState } from '@core/app/constants/connection-test';

import useNextButtonConfig from './useNextButtonConfig';

const handleStartTest = jest.fn();
const handleStopTest = jest.fn();
const onFinish = jest.fn();

const getConfig = (
  testState: TestState,
  options: { canStart?: boolean; handleStopTest?: () => void; isPromark?: boolean } = {},
) =>
  renderHook(() => useNextButtonConfig({ handleStartTest, isPromark: false, onFinish, testState, ...options })).result
    .current;

describe('test useNextButtonConfig', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('says what the button does before anything was tested', () => {
    const config = getConfig(TestState.NONE);

    expect(config).toMatchObject({ disabled: false, label: 'Test Connection', primary: true });
    config.onClick();
    expect(handleStartTest).toHaveBeenCalledTimes(1);
  });

  test('is disabled while there is nothing to test', () => {
    expect(getConfig(TestState.NONE, { canStart: false }).disabled).toBe(true);
  });

  test('is disabled while a test is running', () => {
    expect(getConfig(TestState.IP_TESTING).disabled).toBe(true);
    expect(getConfig(TestState.CONNECTION_TESTING).disabled).toBe(true);
  });

  test.each([TestState.IP_TESTING, TestState.CONNECTION_TESTING])(
    'can stop a running test when the page supports it (%s)',
    (state) => {
      const config = getConfig(state, { handleStopTest });

      expect(config).toMatchObject({ disabled: false, label: 'Stop Test', primary: false });
      config.onClick();
      expect(handleStopTest).toHaveBeenCalledTimes(1);
      expect(handleStartTest).not.toHaveBeenCalled();
    },
  );

  test('finishing wins over stopping once the machine answered', () => {
    expect(getConfig(TestState.CAMERA_TESTING, { handleStopTest }).label).toBe('Start Creating!');
  });

  test('a badly formatted IP is not a failed attempt', () => {
    expect(getConfig(TestState.IP_FORMAT_ERROR).label).toBe('Test Connection');
  });

  test.each([TestState.IP_UNREACHABLE, TestState.CONNECTION_TEST_FAILED])(
    'offers to retry after failure %s',
    (state) => {
      const config = getConfig(state);

      expect(config).toMatchObject({ disabled: false, label: 'Retry' });
      config.onClick();
      expect(handleStartTest).toHaveBeenCalledTimes(1);
    },
  );

  test.each([TestState.CAMERA_TESTING, TestState.CAMERA_TEST_FAILED, TestState.TEST_COMPLETED])(
    'can finish once the machine answered (%s)',
    (state) => {
      const config = getConfig(state);

      expect(config).toMatchObject({ disabled: false, label: 'Start Creating!' });
      config.onClick();
      expect(onFinish).toHaveBeenCalledTimes(1);
    },
  );

  test('Promark continues to its own settings instead of finishing', () => {
    expect(getConfig(TestState.TEST_COMPLETED, { isPromark: true }).label).toBe('Next');
  });
});
