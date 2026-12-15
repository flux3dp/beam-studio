import Alert from '@core/app/actions/alert-caller';
import { Mode } from '@core/app/constants/monitor-constants';
import DeviceMaster from '@core/helpers/device-master';
import type { IReport } from '@core/interfaces/IDevice';

import { MonitorContextProvider } from './MonitorContext';

jest.mock('@core/app/actions/alert-caller', () => ({
  checkIdExist: () => false,
  popById: jest.fn(),
  popUp: jest.fn(),
}));
jest.mock('@core/app/actions/beambox/export-funcs', () => ({}));
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/stores/variableText', () => ({}));
jest.mock('@core/helpers/api/swiftray-client', () => ({}));
jest.mock('@core/helpers/device/doZSpeedLimitTest', () => ({}));
jest.mock('@core/helpers/device/promark/apply-lens-profile', () => ({}));
jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({}));
jest.mock('@core/helpers/device-master', () => ({ quit: jest.fn(), restart: jest.fn() }));
jest.mock('@core/helpers/error-report/consent', () => ({}));
jest.mock('@core/helpers/output-error', () => ({}));
jest.mock('@core/helpers/variableText', () => ({}));
jest.mock('@core/implementations/dialog', () => ({}));

type Props = ConstructorParameters<typeof MonitorContextProvider>[0];

/** The door opens on a BeamGo, the run is aborted, and the user answers the error with Retry */
const retryAfterAbort = async (framingRun: boolean) => {
  const monitor = new MonitorContextProvider({
    device: { model: 'fbg1' },
    mode: Mode.WORKING,
    onClose: jest.fn(),
  } as Props);
  const report = { error: ['HARDWARE_ERROR', 'DOOR_OPENED'], prog: 0, st_id: 128 } as IReport;

  monitor.state = { ...monitor.state, report };
  monitor.applyTaskLens = jest.fn();
  monitor.setFramingRun(framingRun);
  await monitor.processReport(report);
  await jest.mocked(Alert.popUp).mock.calls[0][0].onRetry!();
  await new Promise(process.nextTick);
};

describe('retry after an aborted run', () => {
  beforeEach(() => jest.clearAllMocks());

  test('a framing run is cleared but never turned into a job', async () => {
    await retryAfterAbort(true);

    expect(DeviceMaster.quit).toHaveBeenCalledTimes(1);
    expect(DeviceMaster.restart).not.toHaveBeenCalled();
  });

  test('a job is rerun', async () => {
    await retryAfterAbort(false);

    expect(DeviceMaster.quit).toHaveBeenCalledTimes(1);
    expect(DeviceMaster.restart).toHaveBeenCalledTimes(1);
  });
});
