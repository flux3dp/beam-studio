import { isTesting, TestState } from '@core/app/constants/connection-test';
import type { SetupPageButtonConfig } from '@core/app/pages/InitializeMachine/Components/SetupPageLayout';
import useI18n from '@core/helpers/useI18n';

const useNextButtonConfig = ({
  canStart = true,
  handleStartTest,
  isPromark,
  onFinish,
  testState,
}: {
  /** False while there is nothing to test yet (empty IP), so the button cannot produce an error by itself */
  canStart?: boolean;
  handleStartTest: () => void;
  isPromark: boolean;
  onFinish: () => void;
  testState: TestState;
}): SetupPageButtonConfig => {
  const lang = useI18n();
  let label = lang.initialize.connect_machine_ip.test_connection;
  let onClick = handleStartTest;
  let disabled = !canStart || isTesting(testState);

  // The camera check is optional and can take minutes to time out, so setup can be finished while it runs
  if ([TestState.CAMERA_TEST_FAILED, TestState.CAMERA_TESTING, TestState.TEST_COMPLETED].includes(testState)) {
    label = isPromark ? lang.initialize.next : lang.initialize.connect_machine_ip.finish_setting;
    onClick = onFinish;
    disabled = false;
  } else if ([TestState.CONNECTION_TEST_FAILED, TestState.IP_UNREACHABLE].includes(testState)) {
    // A badly formatted IP is not a failed attempt: the label stays until something was actually tested
    label = lang.initialize.retry;
  }

  return { disabled, label, onClick, primary: true };
};

export default useNextButtonConfig;
