import { isTesting, TestState } from '@core/app/constants/connection-test';
import type { SetupPageButtonConfig } from '@core/app/pages/InitializeMachine/Components/SetupPageLayout';
import useI18n from '@core/helpers/useI18n';

const useNextButtonConfig = ({
  canStart = true,
  finishLabel,
  handleStartTest,
  handleStopTest,
  isPromark,
  onFinish,
  testState,
}: {
  /** False while there is nothing to test yet (empty IP), so the button cannot produce an error by itself */
  canStart?: boolean;
  /** Label of the button once the machine answered, when it does not finish setup (the editor's review comes next) */
  finishLabel?: string;
  handleStartTest: () => void;
  /** When given, a running test can be stopped instead of having to be waited out */
  handleStopTest?: () => void;
  isPromark: boolean;
  onFinish: () => void;
  testState: TestState;
}): SetupPageButtonConfig => {
  const lang = useI18n();
  const finish = finishLabel ?? (isPromark ? lang.initialize.next : lang.initialize.connect_machine_ip.finish_setting);
  let label = lang.initialize.connect_machine_ip.test_connection;
  let onClick = handleStartTest;
  let disabled = !canStart || isTesting(testState);
  let primary = true;

  // The camera check is optional and can take minutes to time out, so setup can be finished while it runs
  if ([TestState.CAMERA_TEST_FAILED, TestState.CAMERA_TESTING, TestState.TEST_COMPLETED].includes(testState)) {
    label = finish;
    onClick = onFinish;
    disabled = false;
  } else if ([TestState.CONNECTION_TEST_FAILED, TestState.IP_UNREACHABLE].includes(testState)) {
    // A badly formatted IP is not a failed attempt: the label stays until something was actually tested
    label = lang.initialize.retry;
  } else if (handleStopTest && isTesting(testState)) {
    // Up to half a minute of waiting: a typo noticed meanwhile should not have to be sat through
    label = lang.initialize.connect_machine_ip.stop_test;
    onClick = handleStopTest;
    disabled = false;
    primary = false;
  }

  const { stop_test, test_connection } = lang.initialize.connect_machine_ip;

  return { actionSlot: [test_connection, stop_test, lang.initialize.retry, finish], disabled, label, onClick, primary };
};

export default useNextButtonConfig;
