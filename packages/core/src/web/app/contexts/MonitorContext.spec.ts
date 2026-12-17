import Alert from '@core/app/actions/alert-caller';
import { DeviceOperationEvents } from '@core/app/constants/deviceEvents';
import { Mode } from '@core/app/constants/monitor-constants';
import DeviceMaster from '@core/helpers/device-master';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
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
jest.mock('@core/helpers/device-master', () => ({
  getReport: jest.fn(),
  quit: jest.fn(),
  restart: jest.fn(),
  resume: jest.fn(),
}));
jest.mock('@core/helpers/error-report/consent', () => ({}));
jest.mock('@core/helpers/output-error', () => ({}));
jest.mock('@core/helpers/variableText', () => ({}));
jest.mock('@core/implementations/dialog', () => ({}));

type Props = ConstructorParameters<typeof MonitorContextProvider>[0];

/** A BeamGo run is aborted and the user answers the error with Retry */
const retryAfterAbort = async (rerunnable: boolean | undefined, later?: Partial<IReport>, st_id = 128) => {
  const monitor = new MonitorContextProvider({
    device: { model: 'fbg1' },
    mode: Mode.WORKING,
    onClose: jest.fn(),
  } as Props);
  const report = { error: ['HARDWARE_ERROR', 'DOOR_OPENED'], prog: 0, rerunnable, st_id } as IReport;

  monitor.state = { ...monitor.state, report };
  monitor.applyTaskLens = jest.fn();
  await monitor.processReport(report);

  // the same error again, so the popup stays, but for another run this panel has not polled yet
  jest.mocked(DeviceMaster.getReport).mockResolvedValue({ ...report, ...later });

  await jest.mocked(Alert.popUp).mock.calls[0][0].onRetry!();
  await new Promise(process.nextTick);
};

describe('retry after an aborted run', () => {
  beforeEach(() => jest.clearAllMocks());

  test.each([
    ['a framing run or a job started on the machine', [false]],
    ['a job, then a framing run with the same error behind the same popup', [true, { rerunnable: false }]],
  ] as const)('%s is cleared but never turned into a job', async (_, args) => {
    await retryAfterAbort(...args);

    expect(DeviceMaster.quit).toHaveBeenCalledTimes(1);
    expect(DeviceMaster.restart).not.toHaveBeenCalled();
  });

  test('an abort another panel has already retried is left alone', async () => {
    await retryAfterAbort(true, { error: [], prog: 1, st_id: 64 });

    expect(DeviceMaster.quit).not.toHaveBeenCalled();
    expect(DeviceMaster.restart).not.toHaveBeenCalled();
  });

  test.each([true, undefined])('a job is rerun (rerunnable: %s, Promark sends none)', async (rerunnable) => {
    await retryAfterAbort(rerunnable);

    expect(DeviceMaster.quit).toHaveBeenCalledTimes(1);
    expect(DeviceMaster.restart).toHaveBeenCalledTimes(1);
  });
});

describe('retry on a door-open pause popup', () => {
  beforeEach(() => jest.clearAllMocks());

  test('still that pause: the job resumes', async () => {
    await retryAfterAbort(true, undefined, 48);

    expect(DeviceMaster.resume).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['another job, paused by hand', { error: [], st_id: 48 }],
    ['running again', { error: [], st_id: 16 }],
  ])('%s: left alone', async (_, later) => {
    await retryAfterAbort(true, later, 48);

    expect(DeviceMaster.resume).not.toHaveBeenCalled();
  });
});

test('rerun after another tab sent its job: this panel uploads its own again', async () => {
  const monitor = new MonitorContextProvider({
    device: { model: 'fbg1' },
    mode: Mode.WORKING,
    onClose: jest.fn(),
  } as Props);
  const rerun = monitor.onPlay;
  const onPlay = jest.spyOn(monitor, 'onPlay');

  monitor.state = { ...monitor.state, previewTask: {} as never, report: { prog: 1, st_id: 64 } as IReport };
  monitor.applyTaskLens = jest.fn();
  jest.mocked(DeviceMaster.restart).mockRejectedValueOnce({ error: ['STALE_JOB'] });
  onPlay.mockResolvedValueOnce(12);

  expect(await rerun()).toBe(12);
  expect(onPlay).toHaveBeenLastCalledWith(true);

  // not from Retry: the abort it answers may be the other tab's job
  jest.mocked(DeviceMaster.restart).mockRejectedValueOnce({ error: ['STALE_JOB'] });
  onPlay.mockClear();

  expect(await rerun(false, false)).toBeNull();
  expect(onPlay).not.toHaveBeenCalled();
});

describe('resume a paused BeamGo job', () => {
  const onJobStarted = jest.fn();
  const play = () => {
    const monitor = new MonitorContextProvider({
      device: { model: 'fbg1' },
      mode: Mode.WORKING,
      onClose: jest.fn(),
    } as Props);

    monitor.state = { ...monitor.state, report: { prog: 0.25, st_id: 48 } as IReport };

    return monitor.onPlay();
  };

  beforeAll(() => eventEmitterFactory.createEventEmitter('device').on(DeviceOperationEvents.JobStarted, onJobStarted));
  beforeEach(() => jest.clearAllMocks());

  test('refused: nothing started', async () => {
    jest.mocked(DeviceMaster.resume).mockRejectedValueOnce({ error: ['HARDWARE_ERROR', 'DOOR_OPENED'] });

    expect(await play()).toBeNull();
    expect(onJobStarted).not.toHaveBeenCalled();
    expect(Alert.popUp).not.toHaveBeenCalled();
  });

  test('accepted: the job counts as started', async () => {
    await play();

    expect(onJobStarted).toHaveBeenCalledTimes(1);
  });
});
