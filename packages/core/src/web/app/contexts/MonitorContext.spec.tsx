import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import Monitor from '@core/app/components/monitor/Monitor';
import AlertConstants from '@core/app/constants/alert-constants';
import DeviceConstants from '@core/app/constants/device-constants';
import { ItemType, Mode } from '@core/app/constants/monitor-constants';
import Control from '@core/helpers/api/control';
import { clearJobRunInfo, getJobRunInfo, setJobRunInfo } from '@core/helpers/device/jobRunInfo';
import type DeviceMaster from '@core/helpers/device-master';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import i18n from '@core/helpers/i18n';
import { tryLaunch } from '@core/helpers/job-history/locks';
import Websocket from '@core/helpers/websocket';
import type { IDeviceConnection, IReport } from '@core/interfaces/IDevice';

import { MonitorContextProvider } from './MonitorContext';

const mockWithVariableTextOnly = jest.fn();

jest.mock('@core/app/actions/beambox/export-funcs', () => ({ getConvertEngine: () => ({ convertEngine: jest.fn() }) }));
jest.mock('@core/helpers/variableText', () => ({
  withVariableTextOnly: (...args: unknown[]) => mockWithVariableTextOnly(...args),
}));
jest.mock('@core/helpers/device/doZSpeedLimitTest', () => jest.fn());
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/stores/variableText', () => ({
  setVariableTextState: jest.fn(),
  useVariableTextState: { getState: () => ({ autoAdvance: false }) },
}));
jest.mock('@core/app/actions/dialog-caller', () => ({}));
jest.mock('@core/helpers/api/camera', () => ({}));
jest.mock('@core/helpers/device/bb2FirmwareWarning', () => ({}));
jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { register: jest.fn() } }));
jest.mock('@core/helpers/websocket', () => jest.fn());
jest.mock('@core/helpers/api/swiftray-client', () => ({ swiftrayClient: { off: jest.fn() } }));

const mockApplyLensProfile = jest.fn();

jest.mock('@core/helpers/device/promark/apply-lens-profile', () => ({
  applyLensProfile: (...args: unknown[]) => mockApplyLensProfile(...args),
  getJobLens: jest.fn(),
}));
jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({ setStatus: jest.fn() }));

const mockConsent = jest.fn((alert: unknown, _options: unknown) => alert);

jest.mock('@core/helpers/error-report/consent', () => ({
  withErrorReportConsent: (alert: unknown, options: unknown) => mockConsent(alert, options),
}));
jest.mock('@core/helpers/output-error', () => ({}));
jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: () => false }));

const mockPopUp = jest.fn();
const mockPopById = jest.fn();
const mockCheckId = jest.fn(() => false);

jest.mock('@core/app/actions/alert-caller', () => ({
  checkIdExist: () => mockCheckId(),
  popById: (id: string) => mockPopById(id),
  popUp: (...args: any[]) => mockPopUp(...args),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: any[]) => mockOpenMessage(...args) },
  MessageLevel: { ERROR: 2, LOADING: 5, SUCCESS: 1 },
}));

const mockUpload = jest.fn();
const mockDownloadFile = jest.fn();
const mockStop = jest.fn();
const mockGo = jest.fn();
const mockGoFromFile = jest.fn();
const mockRestart = jest.fn();
const mockQuit = jest.fn();
const mockResume = jest.fn();
const mockDeleteFile = jest.fn();
const mockFileInfo = jest.fn();
const mockGetPreviewInfo = jest.fn();
const mockSetGalvoParameters = jest.fn();
const mockPause = jest.fn();
const mockGetReport = jest.fn(
  async (): Promise<Partial<IReport>> => ({
    st_id: DeviceConstants.status.IDLE,
    st_label: 'IDLE',
  }),
);
const mockReconnect = jest.fn(async () => ({ success: true }));

let mockConnection: { control: null | object; info: { serial: string; uuid: string } } = {
  control: {},
  info: { serial: 'S1', uuid: 'uuid' },
};

jest.mock('@core/helpers/device-master', () => ({
  get currentDevice() {
    return mockConnection;
  },
  deleteFile: (...args: any[]) => mockDeleteFile(...args),
  downloadFile: (...args: any[]) => mockDownloadFile(...args),
  fileInfo: (...args: any[]) => mockFileInfo(...args),
  getPreviewInfo: (...args: any[]) => mockGetPreviewInfo(...args),
  getReport: () => mockGetReport(),
  go: (...args: any[]) => mockGo(...args),
  goFromFile: (...args: any[]) => mockGoFromFile(...args),
  ls: async (path: string) =>
    path ? { directories: [], files: ['A.fc', 'B.fc'] } : { directories: ['SD'], files: [] },
  pause: () => mockPause(),
  quit: () => mockQuit(),
  reconnect: () => mockReconnect(),
  restart: (...args: any[]) => mockRestart(...args),
  resume: (...args: any[]) => mockResume(...args),
  setField: jest.fn(),
  setGalvoParameters: (...args: unknown[]) => mockSetGalvoParameters(...args),
  stop: (...args: any[]) => mockStop(...args),
  uploadToDirectory: (...args: unknown[]) => mockUpload(...args),
}));

const mockAccept = jest.fn();
const mockFail = jest.fn();
const dispatchHandle = async (..._args: unknown[]) => ({ accept: mockAccept, fail: mockFail, id: 'HOST-run' });
const mockStagePreviewTaskSend = jest.fn(dispatchHandle);
const mockStageMachineFileStart = jest.fn(dispatchHandle);
const mockStageRestart = jest.fn(dispatchHandle);

jest.mock('@core/helpers/job-history/dashboardCapture', () => ({
  stageMachineFileStart: (...args: any[]) => mockStageMachineFileStart(...args),
  stagePreviewTaskSend: (...args: any[]) => mockStagePreviewTaskSend(...args),
  stageRestart: (...args: any[]) => mockStageRestart(...args),
}));

const mockObserveJobRun = jest.fn();

jest.mock('@core/helpers/job-history/observer', () => ({
  observe: (...args: any[]) => mockObserveJobRun(...args),
}));

const mockBeginRun = jest.fn();
const mockObserveReport = jest.fn();
const mockDetachObserver = jest.fn();

jest.mock('@core/helpers/maintenance/runTracker', () => ({
  beginRun: (...args: any[]) => mockBeginRun(...args),
  breakObservation: jest.fn(),
  detachObserver: (...args: any[]) => mockDetachObserver(...args),
  observeReport: (...args: any[]) => mockObserveReport(...args),
}));

const mockWriteFileDialog = jest.fn();

jest.mock('@core/implementations/dialog', () => ({
  writeFileDialog: (...args: any[]) => mockWriteFileDialog(...args),
}));

const createProvider = () => {
  const provider = new MonitorContextProvider({
    device: { model: 'fbm1', name: 'machine', serial: 'S1', uuid: 'uuid' },
    mode: Mode.FILE,
  } as any);

  provider.state = { ...provider.state, currentPath: ['SD'], highlightedItem: { name: 'a.fc' } as any };
  provider.setState = jest.fn() as any;

  return provider;
};

describe('test MonitorContextProvider onDownload', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('should save the downloaded file without an alert', async () => {
    const provider = createProvider();
    const blob = new Blob(['content']);

    mockDownloadFile.mockResolvedValue(['binary', blob]);
    mockWriteFileDialog.mockResolvedValue('/path/a.fc');

    await provider.onDownload();

    expect(mockDownloadFile).toHaveBeenCalledWith('SD', 'a.fc', expect.any(Function));
    expect(mockWriteFileDialog).toHaveBeenCalledTimes(1);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('should not alert when the save dialog is cancelled', async () => {
    const provider = createProvider();

    mockDownloadFile.mockResolvedValue(['binary', new Blob(['content'])]);
    mockWriteFileDialog.mockResolvedValue(null);

    await provider.onDownload();

    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('should reset the progress and alert when downloading from the machine fails', async () => {
    const provider = createProvider();

    mockDownloadFile.mockRejectedValue(new Error('timeout'));

    await provider.onDownload();

    expect(mockWriteFileDialog).not.toHaveBeenCalled();
    expect(provider.setState).toHaveBeenCalledWith({ downloadProgress: null });
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledWith({
      message: "Couldn't download the file from the machine. Please try again.",
      type: AlertConstants.SHOW_POPUP_ERROR,
    });
  });

  it('should alert when writing the file fails', async () => {
    const provider = createProvider();

    mockDownloadFile.mockResolvedValue(['binary', new Blob(['content'])]);
    mockWriteFileDialog.mockRejectedValue(new Error('EACCES'));

    await provider.onDownload();

    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledWith({
      message: "Couldn't download the file from the machine. Please try again.",
      type: AlertConstants.SHOW_POPUP_ERROR,
    });
  });
});

describe('test MonitorContextProvider onDeleteFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deletes once, refreshes the listing and clears the selection', async () => {
    const provider = createProvider();

    provider.state = { ...provider.state, highlightedItem: { name: 'a.fc', type: ItemType.FILE } };
    mockDeleteFile.mockResolvedValue({});

    await provider.onDeleteFile('SD', 'a.fc');

    expect(mockDeleteFile).toHaveBeenCalledTimes(1);
    expect(mockDeleteFile).toHaveBeenCalledWith('SD', 'a.fc');
    expect(provider.setState).toHaveBeenCalledWith({ shouldUpdateFileList: true });
    expect(provider.setState).toHaveBeenCalledWith({ highlightedItem: {} });
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('refreshes the listing and rejects when the machine refuses', async () => {
    const provider = createProvider();

    mockDeleteFile.mockRejectedValue(new Error('refused'));

    await expect(provider.onDeleteFile('SD', 'a.fc')).rejects.toThrow('refused');
    expect(provider.setState).toHaveBeenCalledWith({ shouldUpdateFileList: true });
    expect(provider.setState).not.toHaveBeenCalledWith({ highlightedItem: {} });
  });
});

describe('test MonitorContextProvider onSelectFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('stays in the File tab and rejects when the file info cannot be read', async () => {
    const provider = createProvider();

    mockFileInfo.mockResolvedValue(null);

    await expect(provider.onSelectFile('a.fc', undefined)).rejects.toThrow();
    expect(mockFileInfo).toHaveBeenCalledWith('SD', 'a.fc');
    expect(provider.setState).not.toHaveBeenCalled();
  });
});

describe('test MonitorContextProvider onStop', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('sends one abort and shows nothing when the machine confirms', async () => {
    const provider = createProvider();

    mockStop.mockResolvedValue({ status: 'ok' });

    await provider.onStop();

    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockStop).toHaveBeenCalledWith();
    expect(mockOpenMessage).not.toHaveBeenCalled();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('shows an error message and never a success when the abort is not confirmed', async () => {
    const provider = createProvider();

    mockStop.mockRejectedValue(new Error('timeout'));

    await expect(provider.onStop()).resolves.toBeUndefined();

    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledWith({
      content: "Couldn't confirm that the job stopped. Check the machine.",
      level: 2,
    });
    expect(provider.setState).not.toHaveBeenCalled();
  });
});

describe('test MonitorContextProvider onPlay', () => {
  const { COMPLETED, IDLE, PAUSED_FROM_RUNNING } = DeviceConstants.status;
  const monitorEmitter = eventEmitterFactory.createEventEmitter('monitor');
  const onMonitorPlay = jest.fn();
  const taskBlob = new Blob(['task']);
  const previewTask = {
    fcodeBlob: taskBlob,
    fileName: 'canvas job',
    metadata: {},
    taskImageURL: 'blob:canvas',
    taskTime: 120,
  } as any;
  const fileInfo = ['A.fc', { TIME_COST: 60 }, new Blob(['img'])];

  const createPlayProvider = (state: Record<string, unknown>, variableText = false, model = 'fbm1') => {
    const provider = new MonitorContextProvider({
      device: { model, name: 'machine', serial: 'S1', uuid: 'uuid', version: '4.0.0' },
      mode: Mode.PREVIEW,
      previewTask,
      vtElemHandler: variableText ? { extract: jest.fn(), revert: jest.fn() } : undefined,
    } as any);

    provider.state = { ...provider.state, ...state };
    provider.setState = jest.fn((update: any) => {
      provider.state = { ...provider.state, ...(typeof update === 'function' ? update(provider.state) : update) };
    }) as any;

    return provider;
  };

  beforeAll(() => {
    monitorEmitter.on('PLAY', onMonitorPlay);
    URL.createObjectURL = jest.fn(() => 'blob:file');
  });
  afterAll(() => monitorEmitter.off('PLAY', onMonitorPlay));

  beforeEach(() => {
    jest.clearAllMocks();
    mockConnection = { control: {}, info: { serial: 'S1', uuid: 'uuid' } };
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  describe('reported machine errors', () => {
    const { ALARM, FATAL, PAUSED, PAUSED_FROM_STARTING, PAUSING_FROM_RUNNING, PAUSING_FROM_STARTING, RUNNING } =
      DeviceConstants.status;
    const cause = ['HARDWARE_ERROR', 'BACK_OPENED'];
    const report = (stId: number, session = 1, error = cause) => ({ error, session, st_id: stId }) as IReport;
    const monitor = () => createPlayProvider({ mode: Mode.WORKING, report: report(RUNNING) });

    it.each([PAUSED, PAUSED_FROM_RUNNING, PAUSED_FROM_STARTING])(
      'requires a fresh Resume for each pause (%i)',
      async (status) => {
        const provider = monitor();

        await provider.processReport(report(status));
        await provider.processReport(report(status));
        expect(mockPopUp).toHaveBeenCalledTimes(1);

        const alert = mockPopUp.mock.calls[0][0];

        expect(alert).toMatchObject({
          buttons: [
            { autoFocus: true, isDismiss: true, label: i18n.lang.alert.cancel },
            { label: i18n.lang.monitor.resume },
          ],
          device: provider.props.device,
          id: cause.join('_'),
          machineStatus: status,
          message: expect.stringMatching(/^#920 /),
        });
        expect(alert.buttons[1].autoFocus).toBeFalsy();
        expect(mockResume).not.toHaveBeenCalled();
        await alert.buttons[1].onClick();
        await provider.processReport(report(status));
        expect(mockPopUp).toHaveBeenCalledTimes(2);
        await alert.buttons[1].onClick();
        expect(mockResume).toHaveBeenCalledTimes(1);
        await mockPopUp.mock.calls[1][0].buttons[1].onClick();
        expect(mockResume).toHaveBeenCalledTimes(2);
        expect(mockGo).not.toHaveBeenCalled();
      },
    );

    it.each([ALARM, FATAL, PAUSING_FROM_RUNNING, PAUSING_FROM_STARTING])(
      'replaces a pause with status %i without Resume',
      async (status) => {
        const provider = monitor();

        await provider.processReport(report(PAUSED));
        mockCheckId.mockReturnValueOnce(true);
        await provider.processReport(report(status));
        mockCheckId.mockReset().mockReturnValue(false);
        expect(mockPopById).toHaveBeenCalledWith(cause.join('_'));

        const alert = mockPopUp.mock.calls[1][0];

        expect(alert.machineStatus).toBe(status);
        expect(alert.buttons).toBeUndefined();
        expect(alert.onRetry).toBeUndefined();
        await mockPopUp.mock.calls[0][0].buttons[1].onClick();
        expect(mockResume).not.toHaveBeenCalled();

        if ([ALARM, FATAL].includes(status)) {
          expect(alert.buttonLabels).toEqual([i18n.lang.alert.abort]);
          await alert.callbacks[0]();
          expect(mockStop).toHaveBeenCalledTimes(1);
        }
      },
    );

    it('rejects stale actions after a new session, a changed connection or a cleared warning', async () => {
      const provider = monitor();

      await provider.processReport(report(PAUSED));
      await provider.processReport(report(PAUSED, 2));
      await mockPopUp.mock.calls[0][0].buttons[1].onClick();
      await provider.processReport(report(RUNNING, 2));
      await provider.processReport(report(PAUSED, 2));
      await mockPopUp.mock.calls[1][0].buttons[1].onClick();
      mockConnection.control = {};
      await mockPopUp.mock.calls[2][0].buttons[1].onClick();
      expect(mockResume).not.toHaveBeenCalled();
    });

    describe('BeamGo actions after another panel may have handled the error', () => {
      const { ABORTED } = DeviceConstants.status;
      const tilt = ['HARDWARE_ERROR', 'TILT'];
      const beamGo = () => createPlayProvider({ mode: Mode.WORKING, report: report(RUNNING) }, false, 'fbg1');

      it.each([
        { error: tilt, resume: true, status: PAUSED },
        { error: [], resume: false, status: PAUSED },
        { error: cause, resume: false, status: PAUSED },
        { error: tilt, resume: false, status: RUNNING },
      ])('checks the current pause before resuming ($status, $error)', async ({ error, resume, status }) => {
        const provider = beamGo();

        await provider.processReport({ ...report(PAUSED, 1, tilt), session: undefined });

        const alert = mockPopUp.mock.calls[0][0];

        expect(alert.message).toBe(i18n.lang.monitor.HARDWARE_ERROR_TILT);
        mockGetReport.mockResolvedValueOnce({ error, st_id: status });
        await alert.buttons[1].onClick();
        expect(mockGetReport).toHaveBeenCalledTimes(1);
        expect(mockResume).toHaveBeenCalledTimes(resume ? 1 : 0);
      });

      it('ignores a check that completed on a replaced connection', async () => {
        const provider = beamGo();

        await provider.processReport(report(PAUSED));
        mockGetReport.mockImplementationOnce(async () => {
          mockConnection.control = {};

          return report(PAUSED);
        });
        await mockPopUp.mock.calls[0][0].buttons[1].onClick();
        expect(mockResume).not.toHaveBeenCalled();
      });

      it.each([
        { quit: false, rerunnable: true, status: RUNNING },
        { quit: true, rerunnable: false, status: ABORTED },
        { quit: true, rerunnable: true, status: ABORTED },
      ])(
        'retries only a rerunnable abort without resending ($status, $rerunnable)',
        async ({ quit, rerunnable, status }) => {
          const provider = beamGo();
          const play = jest.spyOn(provider, 'onPlay').mockResolvedValue(null);

          await provider.processReport(report(ABORTED, 1, tilt));
          mockGetReport.mockResolvedValueOnce({ ...report(status, 1, tilt), rerunnable });
          await mockPopUp.mock.calls[0][0].onRetry();
          expect(mockQuit).toHaveBeenCalledTimes(quit ? 1 : 0);

          if (quit && rerunnable) expect(play).toHaveBeenCalledWith(false, false);
          else expect(play).not.toHaveBeenCalled();
        },
      );
    });

    it('leads with fire even after a panel instruction and retains every code and the original ID', async () => {
      const provider = monitor();
      const errors = ['USER_OPERATION', 'ROTARY_PAUSE', ...cause, 'FIRE_DETECTED', 'HOMING_PULLOFF_FAILED'];

      await provider.processReport(report(PAUSED, 1, errors));

      const alert = mockPopUp.mock.calls[0][0];

      expect(alert.id).toBe(errors.join('_'));
      expect(alert.message.match(/#\d+/g)).toEqual(['#912', '#920', '#904']);
      expect(alert.type).toBe(AlertConstants.SHOW_POPUP_ERROR);
      expect(mockResume).not.toHaveBeenCalled();
    });

    it('keeps generic report controls, escapes unknown tokens and handles bare firmware details', async () => {
      const provider = monitor();

      await provider.processReport(report(PAUSED, 1, ['<unknown>']));
      expect(mockPopUp.mock.calls[0][0].message).toContain('(&lt;unknown&gt;)');
      await provider.processReport(report(PAUSED, 1, ['HOMING_APPROACH_FAILED']));
      expect(mockPopUp.mock.calls[1][0]).toMatchObject({
        buttonLabels: [i18n.lang.monitor.resume, i18n.lang.monitor.bug_report, i18n.lang.alert.cancel],
        id: 'HOMING_APPROACH_FAILED',
        message: expect.stringMatching(/^#904 /),
      });
      expect(mockConsent).toHaveBeenCalledTimes(2);
      await provider.processReport(report(PAUSED, 1, ['USER_OPERATION', 'REMOVE_CARTRIDGE']));
      expect(mockPopUp.mock.calls[2][0].buttons).toBeUndefined();
      expect(mockResume).not.toHaveBeenCalled();
    });
  });

  it('starts the canvas job with DeviceMaster.go when no machine file is previewed', async () => {
    const provider = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });

    mockGo.mockResolvedValue(null);

    await expect(provider.onPlay()).resolves.toBe(120);

    expect(mockGo).toHaveBeenCalledTimes(1);
    expect(mockGo).toHaveBeenCalledWith(
      taskBlob,
      expect.any(Function),
      120,
      undefined,
      expect.any(Function),
      expect.any(Function),
    );
    expect(mockGoFromFile).not.toHaveBeenCalled();
    expect(onMonitorPlay).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['upload_unconfirmed', { error: 'DISCONNECTED', status: 'fatal' }, 'DISCONNECTED'],
    ['start_rejected', { error: ['ALARM', 'A1'], status: 'error' }, 'ALARM_A1'],
    ['start_unknown', { error: 'TIMEOUT', status: 'error', text: 'TIMEOUT' }, 'TIMEOUT'],
    ['start_unknown', { error: ['DISCONNECTED'], status: 'fatal' }, 'DISCONNECTED'],
    ['start_unknown', { error: ['TASK_ERROR', 'TIMEOUT'], status: 'error' }, 'TASK_ERROR_TIMEOUT'],
    ['start_unknown', { error: ['ALARM', null], status: 'error' }, 'ALARM'],
    ['start_unknown', { error: ['L_UNKNOWN_ERROR'], status: 'error' }, 'L_UNKNOWN_ERROR'],
  ] as const)('shows #830 %s for %j without retrying', async (reason, error, detail) => {
    // Exercise the real Dashboard → guarded DeviceMaster.go → Control queue with a simulated socket.
    const { default: master } = jest.requireActual<{ default: typeof DeviceMaster }>('@core/helpers/device-master');
    const control = new Control('uuid');
    const uploadFailed = reason === 'upload_unconfirmed';
    const send = jest.fn((command: string) => {
      if (command.startsWith('file upload')) {
        control.emit('command-message', { sent: taskBlob.size, status: 'uploading' });

        if (!uploadFailed) return control.emit('command-message', { status: 'ok' });
      }

      return control.emit(error.status === 'fatal' ? 'command-fatal' : 'command-error', error);
    });

    jest.mocked(Websocket).mockImplementationOnce((options) => {
      queueMicrotask(() => options.onMessage!({ status: 'connected' }));

      return { send } as unknown as ReturnType<typeof Websocket>;
    });
    await control.connect();
    mockConnection.control = control;

    const original = master.currentDevice;

    master.currentDevice = mockConnection as IDeviceConnection;
    mockGo.mockImplementationOnce(master.go.bind(master));

    try {
      const provider = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });

      await expect(provider.onPlay()).resolves.toBeNull();
      expect(send.mock.calls).toEqual([
        [`file upload application/fcode ${taskBlob.size}`],
        ...(uploadFailed ? [] : [['play start']]),
      ]);
      expect(provider.setState).toHaveBeenCalledWith({ uploadProgress: 100 });
      expect(provider.state.uploadProgress).toBeNull();
      expect(mockFail.mock.calls[0][0]).toBe(error);
      expect(mockAccept).not.toHaveBeenCalled();
      expect(onMonitorPlay).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp.mock.calls[0][0]).toMatchObject({
        message: i18n.lang.support.receipt[reason],
        technicalDetail: detail,
      });
      expect(mockConsent).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/^#830 /) }), {
        device: provider.props.device,
        errorCode: `#830_${detail}`,
      });
    } finally {
      master.currentDevice = original;
    }
  });

  it.each(['cancelled', 'failed', 'empty'])('never sends the static half when variable text is %s', async (outcome) => {
    const provider = createPlayProvider({ report: { st_id: IDLE } }, true);

    if (outcome === 'failed') {
      mockWithVariableTextOnly.mockRejectedValueOnce(new Error('conversion failed'));
    } else {
      mockWithVariableTextOnly.mockResolvedValueOnce(
        outcome === 'empty' ? { fileTimeCost: 0, taskCodeBlob: new Blob([]) } : null,
      );
    }

    mockGo.mockResolvedValue(null);
    await expect(provider.onPlay()).resolves.toBeNull();
    expect(mockStagePreviewTaskSend).not.toHaveBeenCalled();
    expect(mockGo).not.toHaveBeenCalled();
    expect(mockBeginRun).not.toHaveBeenCalled();
    expect(onMonitorPlay).not.toHaveBeenCalled();
  });

  it('can retry variable text after cancellation and records the same combined blob it sends', async () => {
    const provider = createPlayProvider({ report: { st_id: IDLE } }, true);
    const variable = new Blob(['variable']);

    mockWithVariableTextOnly
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ fileTimeCost: 2, taskCodeBlob: variable });
    mockGo.mockResolvedValue(null);
    await provider.onPlay();
    await expect(provider.onPlay()).resolves.toBe(126);
    expect(mockGo).toHaveBeenCalledTimes(1);

    const combined = mockGo.mock.calls[0][0];

    expect(combined.size).toBe(variable.size + taskBlob.size);
    expect(mockStagePreviewTaskSend).toHaveBeenCalledWith(
      provider.props.device,
      previewTask,
      expect.objectContaining({ taskBlob: combined, taskTime: 126 }),
    );
  });

  it('a denied launch lock leaves Start retryable and stages nothing', async () => {
    const provider = createPlayProvider({ report: { st_id: IDLE } });

    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: jest.fn().mockRejectedValue(new Error('lock refused')) },
    });
    try {
      await expect(provider.onPlay()).resolves.toBeNull();
      expect(mockStagePreviewTaskSend).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(navigator, 'locks');
    }

    mockGo.mockResolvedValue(null);
    await expect(provider.onPlay()).resolves.toBe(120);
  });

  it('changing machines while applying the field cannot send the lens correction to the replacement', async () => {
    const provider = createPlayProvider({ report: { st_id: IDLE } });

    provider.isPromark = true;
    mockApplyLensProfile.mockImplementationOnce(async (target) => {
      await target.setField(110);
      mockConnection = { control: {}, info: { serial: 'S2', uuid: 'new' } };
      await target.setGalvoParameters({});

      return true;
    });

    await expect(provider.onPlay(true)).resolves.toBeNull();
    expect(mockApplyLensProfile).toHaveBeenCalledTimes(1);
    expect(mockSetGalvoParameters).not.toHaveBeenCalled();
    expect(mockGo).not.toHaveBeenCalled();
    expect(mockFail).toHaveBeenCalledTimes(1);
  });

  it('an accepted start is attributed to its original machine when discovery changes while waiting for the reply', async () => {
    const provider = createPlayProvider({ report: { st_id: IDLE } });
    const original = { ...provider.props.device };

    mockGo.mockImplementationOnce(async () => {
      provider.props.device.serial = 'S2';
      provider.props.device.uuid = 'new';
    });
    await expect(provider.onPlay()).resolves.toBe(120);
    expect(mockAccept).toHaveBeenCalledTimes(1);
    expect(mockBeginRun).toHaveBeenCalledWith(original, undefined);
    expect(getJobRunInfo(original.uuid)?.fileName).toBe(previewTask.fileName);
  });

  it('does not send operations meant for this Dashboard to a different machine', async () => {
    const provider = createPlayProvider({
      currentPath: ['SD'],
      highlightedItem: { name: 'A.fc', type: ItemType.FILE },
      mode: Mode.FILE,
    });

    mockConnection = { control: {}, info: { serial: 'S2', uuid: 'new' } };
    provider.onPause();
    await provider.onStop();
    await expect(provider.onDeleteFile('SD', 'A.fc')).rejects.toThrow();
    await provider.onDownload();
    expect(mockPause).not.toHaveBeenCalled();
    expect(mockStop).not.toHaveBeenCalled();
    expect(mockDeleteFile).not.toHaveBeenCalled();
    expect(mockDownloadFile).not.toHaveBeenCalled();
  });

  it('shares the launch lock with resend and Easy API without blocking resume', async () => {
    const preview = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });
    const paused = createPlayProvider({ mode: Mode.WORKING, report: { st_id: PAUSED_FROM_RUNNING } });

    await tryLaunch(preview.props.device, async () => {
      await expect(preview.onPlay()).resolves.toBeNull();
      expect(mockStagePreviewTaskSend).not.toHaveBeenCalled();
      expect(mockGo).not.toHaveBeenCalled();
      await paused.onPlay();
      expect(mockResume).toHaveBeenCalledTimes(1);
    });
  });

  it('does not emit PLAY when the canvas job fails to start', async () => {
    const provider = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });

    mockGo.mockRejectedValue(new Error('refused'));

    await expect(provider.onPlay()).resolves.toBeNull();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp.mock.calls[0][0].message).toBe(i18n.lang.message.unable_to_start);
    expect(onMonitorPlay).not.toHaveBeenCalled();
  });

  it('restarts a completed job and resumes a paused one', async () => {
    mockRestart.mockResolvedValue({});
    await createPlayProvider({ mode: Mode.WORKING, report: { st_id: COMPLETED } }).onPlay();
    expect(mockRestart).toHaveBeenCalledTimes(1);
    expect(mockRestart).toHaveBeenCalledWith(undefined, expect.any(Function));

    await createPlayProvider({ mode: Mode.WORKING, report: { st_id: PAUSED_FROM_RUNNING } }).onPlay();
    expect(mockResume).toHaveBeenCalledTimes(1);
    expect(mockGo).not.toHaveBeenCalled();
    expect(mockGoFromFile).not.toHaveBeenCalled();
  });

  it('rerun after another tab sent its job: this panel uploads its own again', async () => {
    const rerun = (...args: boolean[]) =>
      createPlayProvider({ mode: Mode.WORKING, report: { st_id: COMPLETED } }).onPlay(...args);

    mockGo.mockResolvedValue(null);
    mockRestart.mockRejectedValueOnce({ error: ['STALE_JOB'] });
    await expect(rerun()).resolves.toBe(120);
    expect(mockGo).toHaveBeenCalledTimes(1);

    // not from Retry: the abort it answers may be the other tab's job
    mockRestart.mockRejectedValueOnce({ error: ['STALE_JOB'] });
    await expect(rerun(false, false)).resolves.toBeNull();
    expect(mockGo).toHaveBeenCalledTimes(1);
  });

  it('cancels a restart when the machine has a different completed session after staging', async () => {
    const provider = createPlayProvider({ mode: Mode.WORKING, report: { session: 1, st_id: COMPLETED } });
    const start = provider.onPlay();

    provider.setState({ report: { session: 2, st_id: COMPLETED } as IReport });
    await expect(start).resolves.toBeNull();
    expect(mockRestart).not.toHaveBeenCalled();
    expect(mockFail).toHaveBeenCalledTimes(1);
    expect(mockAccept).not.toHaveBeenCalled();
    expect(onMonitorPlay).not.toHaveBeenCalled();
  });

  const openFile = async (path: string[], state: Record<string, unknown> = {}) => {
    const provider = createPlayProvider({ currentPath: [...path], mode: Mode.FILE, report: { st_id: IDLE }, ...state });

    await provider.onSelectFile('A.fc', fileInfo);

    return provider;
  };

  it('a delayed preview cannot replace the file the user opened next', async () => {
    const provider = createPlayProvider({ currentPath: ['SD'], mode: Mode.FILE, report: { st_id: IDLE } });
    let release!: () => void;

    mockFileInfo.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(fileInfo))));

    const pending = provider.onSelectFile('A.fc', undefined);

    await provider.onSelectFile('B.fc', ['B.fc', { TIME_COST: 5 }, new Blob()]);
    release();
    await pending;
    expect(provider.state.filePreviewTarget?.fileName).toBe('B.fc');
    expect(provider.state.totalTaskTime).toBe(5);
    mockGoFromFile.mockResolvedValueOnce({ status: 'ok' });
    await provider.onPlay();
    expect(mockGoFromFile).toHaveBeenCalledWith('SD', 'B.fc', expect.any(Function));
  });

  it.each(['folder', 'tab', 'control'])('ignores an obsolete file preview after changing %s', async (change) => {
    const provider = createPlayProvider({ currentPath: ['SD'], mode: Mode.FILE, report: { st_id: IDLE } });

    mockFileInfo.mockResolvedValueOnce(fileInfo);

    const pending = provider.onSelectFile('A.fc', undefined);

    if (change === 'folder') provider.onSelectFolder('USB', true);

    if (change === 'tab') provider.setMonitorMode(Mode.HISTORY);

    if (change === 'control') mockConnection.control = {};

    await pending;
    expect(provider.state.filePreviewTarget).toBeNull();
    expect(provider.state.mode).toBe(change === 'tab' ? Mode.HISTORY : Mode.FILE);
  });

  it('a newly busy report during staging cancels the pending file launch', async () => {
    const provider = await openFile(['SD']);
    const start = provider.onPlay();

    await provider.processReport({ st_id: DeviceConstants.status.RUNNING } as IReport);
    await expect(start).resolves.toBeNull();
    expect(mockGoFromFile).not.toHaveBeenCalled();
    expect(mockFail).toHaveBeenCalledTimes(1);
    expect(mockAccept).not.toHaveBeenCalled();
  });

  it('auto-start for a prepared task cannot be transferred to a later file preview', async () => {
    const provider = await openFile(['SD']);

    provider.autoStart = true;
    provider.componentDidUpdate(provider.props, provider.state);
    await Promise.resolve();
    expect(provider.autoStart).toBe(false);
    expect(mockStageMachineFileStart).not.toHaveBeenCalled();
    expect(mockGoFromFile).not.toHaveBeenCalled();
  });

  it('auto-start still consumes the prepared preview exactly once', async () => {
    const provider = createPlayProvider({ report: { st_id: IDLE } });
    const play = jest.spyOn(provider, 'onPlay').mockResolvedValue(120);

    try {
      provider.autoStart = true;
      provider.componentDidUpdate(provider.props, provider.state);
      provider.componentDidUpdate(provider.props, provider.state);
      expect(play).toHaveBeenCalledTimes(1);
    } finally {
      play.mockRestore();
    }
  });

  it('keeps one start bound to A while history is staged and B is opened', async () => {
    const provider = await openFile(['SD']);
    let release!: () => void;

    mockStageMachineFileStart.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });

      return dispatchHandle();
    });
    mockGoFromFile.mockResolvedValue({ status: 'ok' });

    const start = provider.onPlay();

    provider.setMonitorMode(Mode.FILE);
    await provider.onSelectFile('B.fc', ['B.fc', { TIME_COST: 5 }, new Blob()]);
    await expect(provider.onPlay()).resolves.toBeNull();
    release();
    await expect(start).resolves.toBe(60);
    expect(mockStageMachineFileStart).toHaveBeenCalledTimes(1);
    expect(mockGoFromFile).toHaveBeenCalledTimes(1);
    expect(mockGoFromFile).toHaveBeenCalledWith('SD', 'A.fc', expect.any(Function));
    expect(getJobRunInfo('uuid')?.fileName).toBe('A.fc');
    expect(mockAccept).toHaveBeenCalledTimes(1);
  });

  it.each(['close', 'control', 'serial', 'uuid', 'connection'])(
    'cancels a staged file on %s change',
    async (change) => {
      const provider = await openFile(['SD']);
      const start = provider.onPlay();

      if (change === 'close') provider.isClosed = true;

      if (change === 'control') mockConnection.control = {};

      if (change === 'serial') mockConnection.info.serial = 'another';

      if (change === 'uuid') mockConnection.info.uuid = 'another';

      if (change === 'connection') mockConnection = { ...mockConnection };

      await expect(start).resolves.toBeNull();
      expect(mockGoFromFile).not.toHaveBeenCalled();
      expect(mockAccept).not.toHaveBeenCalled();
      expect(mockFail).toHaveBeenCalledTimes(1);
      expect(onMonitorPlay).not.toHaveBeenCalled();
    },
  );

  it('an existing machine file returns an info array and requires confirmation before overwrite', async () => {
    const provider = createPlayProvider({ currentPath: ['SD'], mode: Mode.FILE });

    mockFileInfo.mockResolvedValueOnce(fileInfo);
    mockPopUp.mockImplementation(({ onNo }) => onNo());
    try {
      await provider.uploadFile(new File(['replacement'], 'A.fc'));
      expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ buttonType: AlertConstants.YES_NO }));
    } finally {
      mockPopUp.mockReset();
    }
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('ends loading with an error when FileReader fails before upload', async () => {
    const provider = createPlayProvider({ currentPath: ['SD'], mode: Mode.FILE });
    const read = jest.spyOn(FileReader.prototype, 'readAsArrayBuffer').mockImplementationOnce(function (
      this: FileReader,
    ) {
      this.dispatchEvent(new ProgressEvent('error'));
    });

    mockFileInfo.mockResolvedValue(null);
    try {
      await provider.uploadFile(new File(['bytes'], 'A.fc'));
      expect(provider.state.uploadProgress).toBeNull();
      expect(mockUpload).not.toHaveBeenCalled();
      expect(mockOpenMessage).toHaveBeenLastCalledWith(expect.objectContaining({ level: 2 }));
    } finally {
      read.mockRestore();
    }
  });

  it.each(['empty', 'rejected', 'success'])('settles directory upload feedback for %s files', async (result) => {
    const provider = createPlayProvider({ currentPath: ['SD'], mode: Mode.FILE });

    mockFileInfo.mockResolvedValue(null);

    if (result === 'rejected') mockUpload.mockRejectedValueOnce(new Error('refused'));

    await provider.uploadFile(new File(result === 'empty' ? [] : ['bytes'], 'A.fc'));
    expect(provider.state.uploadProgress).toBeNull();
    expect(mockUpload).toHaveBeenCalledTimes(result === 'empty' ? 0 : 1);
    expect(mockOpenMessage).toHaveBeenCalledTimes(2);
    expect(mockOpenMessage).toHaveBeenLastCalledWith(expect.objectContaining({ level: result === 'success' ? 1 : 2 }));
  });

  it('starts the opened machine file after a trip to Camera', async () => {
    const provider = await openFile(['SD', 'Recent']);

    expect(provider.state.mode).toBe(Mode.FILE_PREVIEW);
    provider.setMonitorMode(Mode.CAMERA);
    // the Job tab key while a file is bound and the machine is idle (Monitor.tsx)
    provider.setMonitorMode(Mode.FILE_PREVIEW);
    mockGoFromFile.mockResolvedValue({ status: 'ok' });

    await expect(provider.onPlay()).resolves.toBe(60);

    expect(mockGoFromFile).toHaveBeenCalledTimes(1);
    expect(mockGoFromFile).toHaveBeenCalledWith('SD/Recent', 'A.fc', expect.any(Function));
    expect(mockGo).not.toHaveBeenCalled();
    expect(onMonitorPlay).toHaveBeenCalledTimes(1);
  });

  it('still starts the opened file after the File tab browsed elsewhere', async () => {
    const provider = await openFile(['SD']);

    provider.setMonitorMode(Mode.FILE);
    provider.onSelectFolder('USB', true);
    provider.setMonitorMode(Mode.FILE_PREVIEW);
    mockGoFromFile.mockResolvedValue({ status: 'ok' });

    await provider.onPlay();

    expect(mockGoFromFile).toHaveBeenCalledWith('SD', 'A.fc', expect.any(Function));
  });

  it('never sends the canvas job while a machine file is opened', async () => {
    const provider = await openFile(['SD'], { previewTask });

    provider.setMonitorMode(Mode.PREVIEW);
    mockGoFromFile.mockResolvedValue({ status: 'ok' });

    await provider.onPlay();
    await provider.onPlay(true);

    expect(mockGo).not.toHaveBeenCalled();
    expect(mockGoFromFile).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['rejects', () => mockGoFromFile.mockRejectedValue(new Error('timeout'))],
    ['returns an error', () => mockGoFromFile.mockResolvedValue({ status: 'error' })],
  ])('shows an error and starts nothing when the machine file %s', async (_, arrange) => {
    const provider = await openFile(['SD']);

    arrange();

    await expect(provider.onPlay()).resolves.toBeNull();

    expect(mockPopUp).toHaveBeenCalledWith({
      message: "Couldn't start this machine file. Reopen it in File and try again.",
      type: AlertConstants.SHOW_POPUP_ERROR,
    });
    expect(mockGo).not.toHaveBeenCalled();
    expect(mockRestart).not.toHaveBeenCalled();
    expect(onMonitorPlay).not.toHaveBeenCalled();
  });

  it('starts nothing in the file preview mode when no file is bound', async () => {
    const provider = createPlayProvider({ fileInfo, mode: Mode.FILE_PREVIEW, report: { st_id: IDLE } });

    await expect(provider.onPlay()).resolves.toBeNull();

    expect(mockGoFromFile).not.toHaveBeenCalled();
    expect(mockGo).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(onMonitorPlay).not.toHaveBeenCalled();
  });

  describe('run details for job notifications', () => {
    beforeEach(() => {
      clearJobRunInfo('uuid');
      jest.spyOn(Date, 'now').mockReturnValue(5000);
    });

    afterEach(() => {
      jest.mocked(Date.now).mockRestore();
    });

    it('records the canvas job name, start time and estimate on a successful start', async () => {
      const provider = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });

      mockGo.mockResolvedValue(null);
      await provider.onPlay();

      expect(getJobRunInfo('uuid')).toEqual({ fileName: 'canvas job', startedAt: 5000 });
      expect(provider.state.lastRunEstimate).toBe(120);
    });

    it('records the machine file name on a successful file start', async () => {
      const provider = await openFile(['SD']);

      mockGoFromFile.mockResolvedValue({ status: 'ok' });
      await provider.onPlay();

      expect(getJobRunInfo('uuid')).toEqual({ fileName: 'A.fc', startedAt: 5000 });
      expect(provider.state.lastRunEstimate).toBe(60);
    });

    it('records nothing when the start fails', async () => {
      const provider = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });

      mockGo.mockRejectedValue(new Error('refused'));
      await provider.onPlay();

      expect(getJobRunInfo('uuid')).toBeUndefined();
      expect(provider.state.lastRunEstimate).toBeNull();
    });

    it('keeps the name with a fresh start time on restart, and leaves a resume alone', async () => {
      setJobRunInfo('uuid', { fileName: 'Sign', startedAt: 1000 });

      const resumed = createPlayProvider({ mode: Mode.WORKING, report: { st_id: PAUSED_FROM_RUNNING } });

      await resumed.onPlay();
      expect(getJobRunInfo('uuid')).toEqual({ fileName: 'Sign', startedAt: 1000 });
      expect(resumed.state.lastRunEstimate).toBeNull();

      const restarted = createPlayProvider({ mode: Mode.WORKING, report: { st_id: COMPLETED }, totalTaskTime: 400 });

      mockRestart.mockResolvedValue({});
      await restarted.onPlay();
      expect(getJobRunInfo('uuid')).toEqual({ fileName: 'Sign', startedAt: 5000 });
      expect(restarted.state.lastRunEstimate).toBe(400);
    });
  });

  describe('attributed runs for the maintenance usage counter (Phase 2 PRD §8.1)', () => {
    it('begins a run for an accepted canvas start, file start and restart, bound to this Dashboard', async () => {
      const canvas = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });

      mockGo.mockResolvedValue(null);
      await canvas.onPlay();

      expect(mockBeginRun).toHaveBeenCalledTimes(1);
      expect(mockBeginRun).toHaveBeenCalledWith(canvas.props.device, canvas.maintenanceObserverId);

      const file = await openFile(['SD']);

      mockGoFromFile.mockResolvedValue({ status: 'ok' });
      await file.onPlay();

      const restarted = createPlayProvider({ mode: Mode.WORKING, report: { st_id: COMPLETED } });

      mockRestart.mockResolvedValue({});
      await restarted.onPlay();

      expect(mockBeginRun).toHaveBeenCalledTimes(3);
    });

    it('begins no run for a resume or a start the machine refused', async () => {
      await createPlayProvider({ mode: Mode.WORKING, report: { st_id: PAUSED_FROM_RUNNING } }).onPlay();

      mockGo.mockRejectedValue(new Error('refused'));
      await createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } }).onPlay();

      const file = await openFile(['SD']);

      mockGoFromFile.mockResolvedValue({ status: 'error' });
      await file.onPlay();

      expect(mockBeginRun).not.toHaveBeenCalled();
    });

    it('passes every fresh report to the counter, and detaches when the Dashboard closes', async () => {
      const provider = createPlayProvider({ mode: Mode.WORKING, report: { st_id: IDLE } });

      await provider.processReport({ error: [], st_id: DeviceConstants.status.RUNNING } as any);

      expect(mockObserveReport).toHaveBeenCalledWith(
        provider.props.device,
        DeviceConstants.status.RUNNING,
        provider.maintenanceObserverId,
      );

      URL.revokeObjectURL = jest.fn();
      provider.componentWillUnmount();

      expect(mockDetachObserver).toHaveBeenCalledWith(provider.maintenanceObserverId);
    });

    it('gives every Dashboard its own observer id', () => {
      expect(createPlayProvider({}).maintenanceObserverId).not.toBe(createPlayProvider({}).maintenanceObserverId);
    });
  });

  describe('job history', () => {
    it('stages the exact bytes before sending and publishes the run once accepted', async () => {
      const provider = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });

      mockGo.mockResolvedValue(null);
      await provider.onPlay();

      expect(mockStagePreviewTaskSend).toHaveBeenCalledWith(provider.props.device, previewTask, {
        lens: undefined,
        taskBlob,
        taskTime: 120,
      });
      expect(mockStagePreviewTaskSend.mock.invocationCallOrder[0]).toBeLessThan(mockGo.mock.invocationCallOrder[0]);
      expect(mockAccept).toHaveBeenCalledTimes(1);
      expect(mockFail).not.toHaveBeenCalled();
    });

    it('hands a failed start to history to tell a refusal from a lost answer', async () => {
      const provider = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });
      const error = { error: 'TIMEOUT', status: 'error' };

      mockGo.mockRejectedValue(error);
      await provider.onPlay();

      expect(mockFail).toHaveBeenCalledWith(error);
      expect(mockAccept).not.toHaveBeenCalled();
      // the Dashboard's own error feedback is unchanged
      expect(mockPopUp).toHaveBeenCalledTimes(1);
    });

    it('records a machine file start as a receipt, and a refused one not at all', async () => {
      const provider = await openFile(['SD']);

      mockGoFromFile.mockResolvedValue({ status: 'ok' });
      await provider.onPlay();
      expect(mockStageMachineFileStart).toHaveBeenCalledWith(provider.props.device, {
        fileName: 'A.fc',
        imageUrl: 'blob:file',
        taskTime: 60,
      });
      expect(mockAccept).toHaveBeenCalledTimes(1);

      mockGoFromFile.mockResolvedValue({ status: 'error' });
      await provider.onPlay();
      expect(mockFail).toHaveBeenCalledTimes(1);
    });

    it('records a restart as a new run and a resume not at all', async () => {
      setJobRunInfo('uuid', { fileName: 'Sign', startedAt: 1000 });
      mockRestart.mockResolvedValue({});
      await createPlayProvider({ mode: Mode.WORKING, report: { st_id: COMPLETED }, totalTaskTime: 400 }).onPlay();
      // the image the Dashboard shows for the machine's job
      expect(mockStageRestart).toHaveBeenCalledWith(expect.anything(), {
        fileName: 'Sign',
        imageUrl: 'blob:canvas',
        taskTime: 400,
      });
      expect(mockAccept).toHaveBeenCalledTimes(1);

      await createPlayProvider({ mode: Mode.WORKING, report: { st_id: PAUSED_FROM_RUNNING } }).onPlay();
      expect(mockStageRestart).toHaveBeenCalledTimes(1);
      expect(mockStagePreviewTaskSend).not.toHaveBeenCalled();
      clearJobRunInfo('uuid');
    });

    it('passes every report to the run observer of this machine', async () => {
      const provider = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });
      const report = { error: [], prog: 1, st_id: IDLE } as any;

      await provider.processReport(report);

      expect(mockObserveJobRun).toHaveBeenCalledWith('uuid', report, 'monitor');
    });
  });

  describe('the History tab', () => {
    const { RUNNING } = DeviceConstants.status;
    const runningJob = ['B.fc', { TIME_COST: 90 }, new Blob(['running'])];
    const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

    beforeEach(() => mockGetPreviewInfo.mockResolvedValue(runningJob));

    it('ignores a late working preview after returning to the idle canvas preview', async () => {
      const provider = createPlayProvider({ mode: Mode.HISTORY, report: { st_id: RUNNING } });
      const pending = provider.enterWorkingMode(undefined, { keepTab: true });

      await provider.processReport({ st_id: IDLE } as IReport);
      await pending;
      expect(provider.state.taskImageURL).toBe('blob:canvas');
      expect(provider.state.totalTaskTime).toBe(120);
      expect(provider.state.mode).toBe(Mode.HISTORY);
    });

    it('a failed working preview does not reject or overwrite a newer file preview', async () => {
      const provider = createPlayProvider({ mode: Mode.HISTORY, report: { st_id: RUNNING } });

      mockGetPreviewInfo.mockRejectedValueOnce(new Error('disconnected'));

      const pending = provider.showCurrentJob();

      await provider.onSelectFile('A.fc', fileInfo);
      await expect(pending).resolves.toBeUndefined();
      expect(provider.state.mode).toBe(Mode.FILE_PREVIEW);
      expect(provider.state.totalTaskTime).toBe(60);
    });

    it('stays in front while a run starts and progresses; the run is loaded behind it once', async () => {
      const provider = createPlayProvider({ mode: Mode.HISTORY, report: { st_id: IDLE } });

      await provider.processReport({ error: [], prog: 0.1, st_id: RUNNING } as any);
      await flush();
      expect(provider.state.mode).toBe(Mode.HISTORY);
      expect(provider.state.taskImageURL).toBe('blob:file');
      expect(provider.state.totalTaskTime).toBe(90);

      await provider.processReport({ error: [], prog: 0.2, st_id: RUNNING } as any);
      await flush();
      expect(provider.state.mode).toBe(Mode.HISTORY);
      expect(mockGetPreviewInfo).toHaveBeenCalledTimes(1);
    });

    it('a tab the user picked while the run was loading is kept', async () => {
      const provider = createPlayProvider({ mode: Mode.HISTORY, report: { st_id: IDLE } });

      await provider.processReport({ error: [], prog: 0.1, st_id: RUNNING } as any);
      // the Job tab's key while the machine runs (Monitor.tsx)
      provider.setMonitorMode(Mode.WORKING);
      await flush();
      expect(provider.state.mode).toBe(Mode.WORKING);
    });

    it('when the run ends behind it, the Job tab gets its own task back and History stays', async () => {
      const provider = createPlayProvider({ mode: Mode.HISTORY, report: { prog: 1, st_id: RUNNING } });

      await provider.processReport({ error: [], st_id: IDLE } as any);
      expect(provider.state.mode).toBe(Mode.HISTORY);
      expect(provider.state.taskImageURL).toBe('blob:canvas');
      expect(provider.state.totalTaskTime).toBe(120);
    });

    it('an idle machine leaves it alone', async () => {
      const provider = createPlayProvider({ mode: Mode.HISTORY, report: { prog: 0, st_id: IDLE } });

      await provider.processReport({ error: [], prog: 1, st_id: IDLE } as any);
      await flush();
      expect(provider.state.mode).toBe(Mode.HISTORY);
      expect(mockGetPreviewInfo).not.toHaveBeenCalled();
    });

    it('a resend started from it brings the Job tab forward with the run', async () => {
      const provider = createPlayProvider({ mode: Mode.HISTORY, report: { st_id: IDLE } });

      await provider.showCurrentJob();
      expect(provider.state.mode).toBe(Mode.WORKING);
      expect(provider.state.taskImageURL).toBe('blob:file');
    });
  });

  describe('both run observers', () => {
    it.each(['closed', 'switched', 'replaced control'])('drops a late initial report when %s', async (change) => {
      const provider = createPlayProvider({ mode: Mode.FILE, report: { st_id: IDLE } });

      mockGetReport.mockResolvedValueOnce({ st_id: COMPLETED });

      const pending = provider.fetchInitialInfo();

      if (change === 'closed') provider.componentWillUnmount();

      if (change === 'switched') mockConnection = { control: {}, info: { serial: 'S2', uuid: 'new' } };

      if (change === 'replaced control') mockConnection.control = {};

      await pending;
      expect(mockObserveReport).not.toHaveBeenCalled();
      expect(mockObserveJobRun).not.toHaveBeenCalled();
      expect(provider.state.report.st_id).toBe(IDLE);
    });

    it.each(['closed', 'switched', 'stopped', 'active', 'disconnected'])(
      'a failed poll reconnects only its live Dashboard (%s)',
      async (change) => {
        jest.useFakeTimers();

        const provider = createPlayProvider({ mode: Mode.FILE, report: { st_id: IDLE } });

        try {
          mockGetReport.mockRejectedValueOnce({ status: 'fatal' });
          provider.startReport();
          jest.advanceTimersByTime(1500);

          if (change === 'closed') provider.componentWillUnmount();

          if (change === 'switched') mockConnection = { control: {}, info: { serial: 'S2', uuid: 'new' } };

          if (change === 'stopped') provider.stopReport();

          if (change === 'disconnected') mockConnection.control = null;

          await jest.advanceTimersByTimeAsync(0);

          const live = change === 'active' || change === 'disconnected';

          expect(mockReconnect).toHaveBeenCalledTimes(live ? 1 : 0);
          expect(provider.state.isConnectionLost).toBe(live);

          if (live) {
            mockConnection.control = {};
            await jest.advanceTimersByTimeAsync(1500);
            expect(provider.state.isConnectionLost).toBe(false);
            expect(mockObserveJobRun).toHaveBeenCalledTimes(1);
          }
        } finally {
          provider.stopReport();
          jest.useRealTimers();
        }
      },
    );

    it('keeps the last report through an incomplete reconnect reply', async () => {
      const report: IReport = {
        Beam_Air: 0,
        error: [],
        laser_pwr: 0,
        prog: 0.42,
        raw_laser: 0,
        st_id: DeviceConstants.status.RUNNING,
        st_label: 'RUNNING',
        traveled: 0,
      };
      const provider = createPlayProvider({ isConnectionLost: true, mode: Mode.WORKING, report });

      await provider.processReport({} as IReport);
      expect(provider.state.isConnectionLost).toBe(true);
      expect(provider.state.report).toBe(report);
      expect(mockObserveReport).not.toHaveBeenCalled();

      await provider.processReport(report);
      expect(provider.state.isConnectionLost).toBe(false);
    });

    it('hands every report to the usage counter first, then to job history', async () => {
      const provider = createPlayProvider({ mode: Mode.WORKING, report: { st_id: IDLE } });
      const report = { error: [], prog: 0.5, st_id: DeviceConstants.status.RUNNING } as any;

      await provider.processReport(report);

      expect(mockObserveReport).toHaveBeenCalledWith(
        provider.props.device,
        DeviceConstants.status.RUNNING,
        provider.maintenanceObserverId,
      );
      expect(mockObserveJobRun).toHaveBeenCalledWith('uuid', report, 'monitor');
      expect(mockObserveReport.mock.invocationCallOrder[0]).toBeLessThan(mockObserveJobRun.mock.invocationCallOrder[0]);
    });

    it('publishes an accepted start to job history and begins one usage run for it', async () => {
      const provider = createPlayProvider({ mode: Mode.PREVIEW, report: { st_id: IDLE } });

      mockGo.mockResolvedValue(null);
      await provider.onPlay();

      expect(mockAccept).toHaveBeenCalledTimes(1);
      expect(mockBeginRun).toHaveBeenCalledTimes(1);
      expect(mockBeginRun).toHaveBeenCalledWith(provider.props.device, provider.maintenanceObserverId);
    });
  });

  it('shows the opened file again, not the canvas job, when a job ends', async () => {
    const provider = await openFile(['SD'], { previewTask });

    provider.setState({ mode: Mode.WORKING });
    provider.exitWorkingMode();

    expect(provider.state.mode).toBe(Mode.FILE_PREVIEW);
    expect(provider.state.totalTaskTime).toBe(60);
  });
});

jest.mock('@core/app/actions/tabController', () => ({
  isFocused: true,
  offBlurred: jest.fn(),
  offFocused: jest.fn(),
  onBlurred: jest.fn(),
  onFocused: jest.fn(),
}));
jest.mock('bcp-47', () => ({ parse: () => ({}) }));
jest.mock('@core/helpers/shortcuts', () => ({ on: jest.fn() }));
jest.mock('@core/helpers/device/framing', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ destroy: jest.fn(), on: jest.fn() })),
  getFramingOptions: () => [],
}));
jest.mock('@core/app/components/monitor/MaintenanceReminder', () => () => null);
jest.mock('@core/app/components/monitor/NotificationOffer', () => () => null);
jest.mock('@core/app/components/monitor/MonitorCamera', () => () => null);
jest.mock('@core/app/components/monitor/MonitorTabExtraContent', () => () => null);
jest.mock('@core/app/components/monitor/widgets/SelectedItemRow', () => () => null);
jest.mock('@core/app/components/JobHistory/DashboardJobActions', () => () => null);
jest.mock('@core/app/components/JobHistory/DashboardHistoryTab', () => () => null);

describe('Dashboard file start while history is pending', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    URL.createObjectURL = jest.fn(() => 'blob:img');
    URL.revokeObjectURL = jest.fn();
    mockConnection = { control: {}, info: { serial: 'S1', uuid: 'uuid' } };
    mockFileInfo.mockImplementation(async (_, name) => [name, { TIME_COST: 60 }, new Blob(['img'])]);
    mockGoFromFile.mockResolvedValue({ status: 'ok' });
  });

  it.each(['switch', 'close'])(
    'handles %s from the open dialog',
    async (action) => {
      const device = {
        ...mockConnection.info,
        model: 'fbm1',
        name: 'machine',
        version: '3.2.1',
      } as React.ComponentProps<typeof Monitor>['device'];
      let release!: () => void;

      mockStageMachineFileStart.mockImplementationOnce(async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });

        return dispatchHandle();
      });

      const app = render(
        <MonitorContextProvider device={device} mode={Mode.FILE} onClose={() => app.unmount()}>
          <Monitor device={device} />
        </MonitorContextProvider>,
      );

      fireEvent.doubleClick(await screen.findByText('SD'));
      fireEvent.doubleClick(await screen.findByText('A.fc'));
      fireEvent.click(await screen.findByRole('button', { name: /Start Job/ }));
      await waitFor(() =>
        expect(mockStageMachineFileStart).toHaveBeenCalledWith(device, expect.objectContaining({ fileName: 'A.fc' })),
      );

      if (action === 'switch') {
        fireEvent.click(screen.getByRole('tab', { name: /File/ }));
        fireEvent.doubleClick(await screen.findByRole('option', { name: /B.fc/ }));
      } else {
        fireEvent.click(screen.getByRole('button', { name: /close/i }));
        expect(screen.queryByRole('dialog')).toBeNull();
      }

      await act(async () => release());

      if (action === 'switch') {
        expect(mockGoFromFile).toHaveBeenCalledWith('SD', 'A.fc', expect.any(Function));
        expect(mockAccept).toHaveBeenCalledTimes(1);
      } else {
        expect(mockGoFromFile).not.toHaveBeenCalled();
        expect(mockFail).toHaveBeenCalledTimes(1);
      }
    },
    15000,
  );
});
