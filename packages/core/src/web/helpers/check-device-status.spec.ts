import DeviceConstants from '@core/app/constants/device-constants';
import type { AlertButton, IAlert } from '@core/interfaces/IAlert';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import checkDeviceStatus from './check-device-status';

const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
  popUpError: (...args: any[]) => mockPopUpError(...args),
}));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: any[]) => mockOpenNonstopProgress(...args),
  popById: (...args: any[]) => mockPopById(...args),
}));

const mockEndPreview = jest.fn();
const mockPreviewState: { currentDevice: null | { uuid: string }; isPreviewMode: boolean; isStarting: boolean } = {
  currentDevice: null,
  isPreviewMode: false,
  isStarting: false,
};

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({
  get currentDevice() {
    return mockPreviewState.currentDevice;
  },
  end: (...args: any[]) => mockEndPreview(...args),
  get isPreviewMode() {
    return mockPreviewState.isPreviewMode;
  },
  get isStarting() {
    return mockPreviewState.isStarting;
  },
}));

const mockYieldTo = jest.fn();

jest.mock('@core/helpers/device/background', () => ({ yieldTo: (...args: any[]) => mockYieldTo(...args) }));

const mockSelect = jest.fn();
const mockKick = jest.fn();
const mockStop = jest.fn();
const mockQuit = jest.fn();
const mockGetReport = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  getReport: (...args: any[]) => mockGetReport(...args),
  kick: (...args: any[]) => mockKick(...args),
  quit: (...args: any[]) => mockQuit(...args),
  select: (...args: any[]) => mockSelect(...args),
  stop: (...args: any[]) => mockStop(...args),
}));

const { status } = DeviceConstants;
const kickStatuses = [
  status.TASK_CARTDRIDGE_IO,
  status.TASK_RAW,
  status.TASK_SCAN,
  status.TASK_MAINTAIN,
  status.TASK_REDLIGHT,
];
const jobStatuses = [
  status.RUNNING,
  status.PAUSED,
  status.PAUSED_FROM_STARTING,
  status.PAUSED_FROM_RUNNING,
  status.PAUSING_FROM_STARTING,
  status.PAUSING_FROM_RUNNING,
];

const makeDevice = (stId: null | number | undefined, extra: Partial<IDeviceInfo> = {}): IDeviceInfo =>
  ({ name: 'machine', st_id: stId, uuid: 'uuid-1', ...extra }) as IDeviceInfo;

const lastAlert = (): IAlert => mockPopUp.mock.calls.at(-1)![0];
const getButtons = (): AlertButton[] => lastAlert().buttons!;

/** Lets the awaits before the prompt (yieldTo, select) settle */
const flush = () => jest.advanceTimersByTimeAsync(0);

/** The shape every take-over question shares: [action, Cancel], Cancel being the safe default */
const expectCancelIsDefault = (actionLabel: string) => {
  const alert = lastAlert();
  const [action, cancel] = getButtons();

  expect(getButtons()).toHaveLength(2);
  expect(action.label).toBe(actionLabel);
  expect(action.type).toBeUndefined();
  expect(action.className).toBeUndefined();
  expect(action.autoFocus).toBeUndefined();
  expect(action.isDismiss).toBeUndefined();
  expect(cancel).toEqual(
    expect.objectContaining({ autoFocus: true, isDismiss: true, label: 'Cancel', type: 'primary' }),
  );
  // the generated Yes / No buttons are gone
  expect(alert.buttonType).toBeUndefined();
  expect(alert.onYes).toBeUndefined();
};

describe('checkDeviceStatus', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockPreviewState.currentDevice = null;
    mockPreviewState.isPreviewMode = false;
    mockPreviewState.isStarting = false;
    mockYieldTo.mockResolvedValue(true);
    mockSelect.mockResolvedValue({ success: true });
    mockKick.mockResolvedValue(undefined);
    mockStop.mockResolvedValue(undefined);
    mockQuit.mockResolvedValue(undefined);
    mockEndPreview.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('resolves undefined without a device', async () => {
    expect(await checkDeviceStatus(null as unknown as IDeviceInfo)).toBeUndefined();
    expect(mockYieldTo).not.toHaveBeenCalled();
  });

  it.each([null, undefined, status.IDLE])('resolves true without asking when st_id is %s', async (stId) => {
    expect(await checkDeviceStatus(makeDevice(stId))).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('resolves false without asking when a background task is not given up', async () => {
    mockYieldTo.mockResolvedValue(false);

    expect(await checkDeviceStatus(makeDevice(status.RUNNING))).toBe(false);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  describe("this app's own camera preview on the same machine", () => {
    beforeEach(() => {
      mockPreviewState.isPreviewMode = true;
      mockPreviewState.currentDevice = { uuid: 'uuid-1' };
    });

    it('asks to end the preview, naming the preview, with Cancel as the default', async () => {
      const promise = checkDeviceStatus(makeDevice(status.TASK_RAW));

      await flush();

      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(lastAlert().message).toBe('Camera preview is using this machine. End the preview?');
      expect(lastAlert().id).toBeUndefined();
      expectCancelIsDefault('End Preview');
      expect(mockEndPreview).not.toHaveBeenCalled();

      getButtons()[1].onClick!();
      expect(await promise).toBe(false);
      expect(mockEndPreview).not.toHaveBeenCalled();
      expect(mockYieldTo).not.toHaveBeenCalled();
    });

    it('ends the preview and resolves true on End Preview', async () => {
      const promise = checkDeviceStatus(makeDevice(status.TASK_RAW));

      await flush();
      getButtons()[0].onClick!();

      expect(await promise).toBe(true);
      expect(mockEndPreview).toHaveBeenCalledWith({ shouldWaitForEnd: true });
    });

    it('asks while the preview is still starting, too', async () => {
      mockPreviewState.isPreviewMode = false;
      mockPreviewState.isStarting = true;

      const promise = checkDeviceStatus(makeDevice(status.IDLE));

      await flush();
      expect(lastAlert().message).toBe('Camera preview is using this machine. End the preview?');

      getButtons()[1].onClick!();
      expect(await promise).toBe(false);
    });
  });

  it('ends a preview on another machine without asking and goes on', async () => {
    mockPreviewState.isPreviewMode = true;
    mockPreviewState.currentDevice = { uuid: 'another' };

    expect(await checkDeviceStatus(makeDevice(status.IDLE))).toBe(true);
    expect(mockEndPreview).toHaveBeenCalledWith();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  describe('machine held by another connection outside a job', () => {
    it.each(kickStatuses)('asks to disconnect it for st_id %s, with Cancel as the default', async (stId) => {
      const promise = checkDeviceStatus(makeDevice(stId));

      await flush();

      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(lastAlert().id).toBe('kick');
      expect(lastAlert().message).toBe(
        'This machine is in use by another connection, such as a camera preview or maintenance from another computer. Disconnect it?',
      );
      expect(lastAlert().messageIcon).toBe('warning');
      expectCancelIsDefault('Disconnect');

      getButtons()[1].onClick!();
      expect(await promise).toBe(false);
      expect(mockSelect).not.toHaveBeenCalled();
      expect(mockKick).not.toHaveBeenCalled();
    });

    it('kicks the other connection and resolves true on Disconnect', async () => {
      const device = makeDevice(status.TASK_RAW);
      const promise = checkDeviceStatus(device);

      await flush();
      getButtons()[0].onClick!();
      await jest.advanceTimersByTimeAsync(500);

      expect(await promise).toBe(true);
      expect(mockSelect).toHaveBeenCalledWith(device);
      expect(mockKick).toHaveBeenCalledTimes(1);
      expect(mockStop).not.toHaveBeenCalled();
    });

    it('resolves false when the machine cannot be selected', async () => {
      mockSelect.mockResolvedValue({ success: false });

      const promise = checkDeviceStatus(makeDevice(status.TASK_MAINTAIN));

      await flush();
      getButtons()[0].onClick!();

      expect(await promise).toBe(false);
      expect(mockKick).not.toHaveBeenCalled();
    });
  });

  describe('finished or stopped job left on the machine', () => {
    it.each([status.COMPLETED, status.ABORTED])('quits it without asking for st_id %s', async (stId) => {
      expect(await checkDeviceStatus(makeDevice(stId))).toBe(true);
      expect(mockQuit).toHaveBeenCalledTimes(1);
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    it('resolves false when the machine cannot be selected', async () => {
      mockSelect.mockResolvedValue({ success: false });

      expect(await checkDeviceStatus(makeDevice(status.COMPLETED))).toBe(false);
      expect(mockQuit).not.toHaveBeenCalled();
    });
  });

  describe('machine running or pausing a job', () => {
    it.each(jobStatuses)('resolves true without asking for st_id %s when pausing is allowed', async (stId) => {
      expect(await checkDeviceStatus(makeDevice(stId), true)).toBe(true);
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockStop).not.toHaveBeenCalled();
    });

    it.each(jobStatuses)('asks to stop the job for st_id %s, with Cancel as the default', async (stId) => {
      const promise = checkDeviceStatus(makeDevice(stId));

      await flush();

      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(lastAlert().id).toBe('abort');
      expect(lastAlert().message).toBe(
        "This machine has a job in progress. Stop the job? A stopped job can't be resumed.",
      );
      expect(lastAlert().messageIcon).toBe('warning');
      expectCancelIsDefault('Stop job');

      getButtons()[1].onClick!();
      expect(await promise).toBe(false);
      expect(mockSelect).not.toHaveBeenCalled();
      expect(mockStop).not.toHaveBeenCalled();
      expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
    });

    it.each([
      [0.42, '42% done'],
      [0.429, '42% done'],
      [0.01, '1% done'],
      [0.999, '99% done'],
      [1, '99% done'],
    ])('says how far the job is when st_prog is %s', async (progress, expected) => {
      const promise = checkDeviceStatus(makeDevice(status.RUNNING, { st_prog: progress }));

      await flush();

      expect(lastAlert().message).toBe(
        `This machine has a job in progress (${expected}). Stop the job? A stopped job can't be resumed.`,
      );

      getButtons()[1].onClick!();
      await promise;
    });

    it.each([undefined, null, 0, 0.004, -0.2, 1.5, 42, Number.NaN, '0.42'])(
      'leaves the percentage out when st_prog is %s',
      async (progress) => {
        const promise = checkDeviceStatus(makeDevice(status.PAUSED, { st_prog: progress as number }));

        await flush();

        expect(lastAlert().message).toBe(
          "This machine has a job in progress. Stop the job? A stopped job can't be resumed.",
        );

        getButtons()[1].onClick!();
        await promise;
      },
    );

    it('stops the job and resolves true once the machine is idle', async () => {
      mockGetReport
        .mockResolvedValueOnce({ st_id: status.ABORTING })
        .mockResolvedValueOnce({ st_id: status.ABORTED })
        .mockResolvedValue({ st_id: status.IDLE });

      const device = makeDevice(status.RUNNING);
      const promise = checkDeviceStatus(device);

      await flush();
      getButtons()[0].onClick!();
      await flush();

      expect(mockSelect).toHaveBeenCalledWith(device);
      expect(mockStop).toHaveBeenCalledTimes(1);
      expect(mockKick).not.toHaveBeenCalled();
      // says what it is waiting for; no onCancel and no dialog timeout: only the wait itself ends it
      expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(1);
      expect(mockOpenNonstopProgress).toHaveBeenCalledWith({ id: 'device-master-abort', message: 'Stopping the job…' });
      expect(mockPopById).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(3000);

      expect(await promise).toBe(true);
      // an aborted job is quit so that the machine goes back to idle
      expect(mockQuit).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenCalledWith('device-master-abort');
      expect(mockPopUpError).not.toHaveBeenCalled();

      // the poll has stopped
      const reportCalls = mockGetReport.mock.calls.length;

      await jest.advanceTimersByTimeAsync(10000);
      expect(mockGetReport).toHaveBeenCalledTimes(reportCalls);
    });

    describe('when the machine does not go back to idle', () => {
      const startAbort = async () => {
        let result: boolean | undefined;
        const promise = checkDeviceStatus(makeDevice(status.RUNNING));

        promise.then((value) => {
          result = value;
        });
        await flush();
        getButtons()[0].onClick!();
        await flush();

        return { getResult: () => result, promise };
      };

      const expectGivenUp = async (promise: Promise<boolean | undefined>) => {
        expect(await promise).toBe(false);
        expect(mockPopById).toHaveBeenCalledWith('device-master-abort');
        expect(mockPopUpError).toHaveBeenCalledTimes(1);
        expect(mockPopUpError).toHaveBeenCalledWith({
          message: "The machine didn't respond to the stop command. Check its status in the Dashboard and try again.",
        });
      };

      it('keeps waiting for 30 s, then stops asking, resolves false and says what to do', async () => {
        mockGetReport.mockResolvedValue({ st_id: status.ABORTING });

        const { getResult, promise } = await startAbort();

        await jest.advanceTimersByTimeAsync(29000);
        expect(getResult()).toBeUndefined();
        expect(mockPopById).not.toHaveBeenCalled();
        expect(mockPopUpError).not.toHaveBeenCalled();

        await jest.advanceTimersByTimeAsync(1000);
        await expectGivenUp(promise);

        const reportCalls = mockGetReport.mock.calls.length;

        expect(reportCalls).toBeGreaterThan(20);
        await jest.advanceTimersByTimeAsync(60000);
        expect(mockGetReport).toHaveBeenCalledTimes(reportCalls);
        expect(mockPopUpError).toHaveBeenCalledTimes(1);
      });

      it('gives up after 30 s when the abort command itself never answers', async () => {
        mockStop.mockReturnValue(new Promise(() => {}));

        const { getResult, promise } = await startAbort();

        await jest.advanceTimersByTimeAsync(29999);
        expect(getResult()).toBeUndefined();

        await jest.advanceTimersByTimeAsync(1);
        await expectGivenUp(promise);
        expect(mockGetReport).not.toHaveBeenCalled();
      });

      it('gives up after 30 s when every report fails', async () => {
        mockGetReport.mockRejectedValue(new Error('timeout'));

        const { promise } = await startAbort();

        await jest.advanceTimersByTimeAsync(30000);
        await expectGivenUp(promise);
      });

      it('gives up when forced, too, instead of never answering', async () => {
        mockGetReport.mockResolvedValue({ st_id: status.RUNNING });

        const promise = checkDeviceStatus(makeDevice(status.RUNNING), false, true);

        await jest.advanceTimersByTimeAsync(30000);
        await expectGivenUp(promise);
        expect(mockPopUp).not.toHaveBeenCalled();
      });
    });

    it('still resolves true when the abort is not confirmed but the machine goes idle', async () => {
      mockStop.mockRejectedValue(new Error('not confirmed'));
      mockGetReport
        .mockRejectedValueOnce(new Error('timeout'))
        .mockResolvedValueOnce({ st_id: status.ABORTED })
        .mockResolvedValue({ st_id: status.IDLE });

      const promise = checkDeviceStatus(makeDevice(status.PAUSED));

      await flush();
      getButtons()[0].onClick!();
      await jest.advanceTimersByTimeAsync(3000);

      expect(await promise).toBe(true);
      expect(mockQuit).toHaveBeenCalledTimes(1);
      expect(mockPopUpError).not.toHaveBeenCalled();
    });

    it('does not ask again while a report is still on its way', async () => {
      let answer: (report: { st_id: number }) => void = () => {};

      mockGetReport.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        }),
      );

      const promise = checkDeviceStatus(makeDevice(status.RUNNING));

      await flush();
      getButtons()[0].onClick!();
      await jest.advanceTimersByTimeAsync(5000);
      expect(mockGetReport).toHaveBeenCalledTimes(1);

      answer({ st_id: status.IDLE });
      expect(await promise).toBe(true);
    });

    it('stops the job without asking when forced', async () => {
      mockGetReport.mockResolvedValue({ st_id: status.IDLE });

      const promise = checkDeviceStatus(makeDevice(status.RUNNING), false, true);

      await jest.advanceTimersByTimeAsync(1000);

      expect(await promise).toBe(true);
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockStop).toHaveBeenCalledTimes(1);
    });

    it('resolves false when the machine cannot be selected', async () => {
      mockSelect.mockResolvedValue({ success: false });

      const promise = checkDeviceStatus(makeDevice(status.RUNNING));

      await flush();
      getButtons()[0].onClick!();

      expect(await promise).toBe(false);
      expect(mockStop).not.toHaveBeenCalled();
    });
  });

  it('says the machine is busy for any other status and resolves false', async () => {
    expect(await checkDeviceStatus(makeDevice(status.STARTING))).toBe(false);
    expect(mockPopUp).toHaveBeenCalledWith({
      caption: 'Machine Busy',
      message:
        "It's running another job. Try again when it finishes. If the machine isn't actually doing anything, restart it.",
    });
  });
});
