import * as React from 'react';

import Alert from '@core/app/actions/alert-caller';
import { galvoModels, promarkModels } from '@core/app/actions/beambox/constant';
import exportFuncs, { getConvertEngine } from '@core/app/actions/beambox/export-funcs';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import Progress from '@core/app/actions/progress-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import DeviceConstants from '@core/app/constants/device-constants';
import { DeviceOperationEvents } from '@core/app/constants/deviceEvents';
import { ItemType } from '@core/app/constants/monitor-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import { setVariableTextState, useVariableTextState } from '@core/app/stores/variableText';
import { acquireCanvasLock } from '@core/app/svgedit/canvases/canvasLock';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import { getBeamGoStartRefusal } from '@core/helpers/device/beamgo/startRefusal';
import doZSpeedLimitTest from '@core/helpers/device/doZSpeedLimitTest';
import { getJobRunInfo, setJobRunInfo } from '@core/helpers/device/jobRunInfo';
import { applyLensProfile, getJobLens } from '@core/helpers/device/promark/apply-lens-profile';
import promarkButtonHandler from '@core/helpers/device/promark/promark-button-handler';
import {
  hasFireWarning,
  isResumablePause,
  toErrorList,
  translateTaskError,
} from '@core/helpers/device/taskPausePrompt';
import DeviceMaster from '@core/helpers/device-master';
import { withErrorReportConsent } from '@core/helpers/error-report/consent';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import type { DispatchHandle } from '@core/helpers/job-history/capture';
import { stageMachineFileStart, stagePreviewTaskSend, stageRestart } from '@core/helpers/job-history/dashboardCapture';
import { tryLaunch } from '@core/helpers/job-history/locks';
import { observe as observeJobRun } from '@core/helpers/job-history/observer';
import type { PreparedJobSource } from '@core/helpers/job-history/types';
import {
  beginRun as beginMaintenanceRun,
  breakObservation as breakMaintenanceObservation,
  detachObserver as detachMaintenanceObserver,
  observeReport as observeMaintenanceReport,
} from '@core/helpers/maintenance/runTracker';
import MonitorStatus from '@core/helpers/monitor-status';
import OutputError from '@core/helpers/output-error';
import { galvoReconnectNotice, serviceNotice } from '@core/helpers/serviceNotice';
import type { VariableTextElemHandler } from '@core/helpers/variableText';
import { withVariableTextOnly } from '@core/helpers/variableText';
import VersionChecker from '@core/helpers/version-checker';
import dialog from '@core/implementations/dialog';
import type { IDeviceInfo, IReport } from '@core/interfaces/IDevice';
import type { IProgress } from '@core/interfaces/IProgress';
import type { TaskMetaData } from '@core/interfaces/ITask';
import type { JobLens, LensProfileKey } from '@core/interfaces/Promark';

const eventEmitter = eventEmitterFactory.createEventEmitter('monitor');
const deviceEventEmitter = eventEmitterFactory.createEventEmitter('device');

let monitorInstanceCount = 0;

let LANG = i18n.lang;
const updateLang = () => {
  LANG = i18n.lang;
};

const getErrorStatus = (error: unknown) =>
  error && typeof error === 'object' && 'status' in error ? error.status : undefined;

const getFirstBlobInArray = (array: any[]) => {
  const id = array.findIndex((elem) => elem instanceof Blob);

  if (id >= 0) {
    return array[id];
  }

  return null;
};

const findKeyInObjectArray = (array: any[], key: string) => {
  const res = array.filter((o) => o != null && Object.keys(o).includes(key));

  if (res.length > 0) {
    return res[0][key];
  }

  return null;
};

const {
  ABORTED,
  ALARM,
  COMPLETED,
  FATAL,
  IDLE,
  INIT,
  PAUSED,
  PAUSED_FROM_RUNNING,
  PAUSED_FROM_STARTING,
  PAUSING_FROM_RUNNING,
  PAUSING_FROM_STARTING,
  RECONNECTING,
  TOOLHEAD_CHANGE,
} = DeviceConstants.status;
const reportStates = new Set([
  PAUSED,
  PAUSED_FROM_STARTING,
  PAUSED_FROM_RUNNING,
  ABORTED,
  PAUSING_FROM_RUNNING,
  PAUSING_FROM_STARTING,
  ALARM,
  FATAL,
  TOOLHEAD_CHANGE,
  COMPLETED,
  RECONNECTING,
  INIT,
]);

export interface PreviewTask {
  fcodeBlob: Blob;
  fileName: string;
  /** Job history: what Go or Path Preview prepared (layers, source); preserved in the Promark cache */
  jobSource?: PreparedJobSource;
  /** Promark: the lens the task was generated for */
  lensProfileKey?: LensProfileKey;
  metadata: TaskMetaData;
  taskImageURL: string;
  taskTime: number;
  vtTaskTime?: number;
}

export interface VariableTextTask {
  fileTimeCost: number;
  taskCodeBlob: Blob;
}

/** The machine file opened in the Job tab: Start Job sends exactly this file, wherever the File tab has browsed since. */
export interface FilePreviewTarget {
  fileInfo: any[];
  fileName: string;
  path: string;
  serial: string;
}

interface Props {
  autoStart?: boolean;
  children?: React.ReactNode;
  device: IDeviceInfo;
  mode: Mode;
  onClose: () => void;
  previewTask?: PreviewTask;
  vtElemHandler?: VariableTextElemHandler;
  vtTaskTinfo?: VariableTextTask;
}

interface State {
  currentPath: string[];
  downloadProgress: null | { left: number; size: number };
  fileInfo: any[] | null;
  filePreviewTarget: FilePreviewTarget | null;
  highlightedItem: {
    name?: string;
    type?: ItemType;
  };
  /** The last status poll failed and the connection is being re-established; cleared by the next report. */
  isConnectionLost: boolean;
  /** The job notification offer is showing; kept here so it survives the Job tab remounting. */
  isNotificationOfferShown: boolean;
  /** Estimate in seconds of the last new run this Dashboard started (not a resume, not a failed start). */
  lastRunEstimate: null | number;
  /** Files in the folder the File tab currently shows, for actions on the selected file. */
  listedFiles: string[];
  mode: Mode;
  previewTask?: PreviewTask;
  report: IReport;
  shouldUpdateFileList: boolean;
  taskImageURL: null | string;
  taskTime: null | number;
  totalTaskTime: number;
  uploadProgress: null | number;
  workingTask: any;
}

interface Context extends State {
  /** The File tab's tile container, focused after a file is deleted. */
  fileListRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  /** Delete a file from the machine; rejects when the machine refuses. The listing refreshes either way. */
  onDeleteFile: (path: string, name: string) => Promise<void>;
  onDownload: () => Promise<void>;
  onHighlightItem: (item: { name: string; type: ItemType }) => void;
  onPause: () => void;
  onPlay: (forceResend?: boolean) => Promise<null | number>;
  onSelectFile: (fileName: string, fileInfo: any) => Promise<void>;
  onSelectFolder: (folderName: string, absolute?: boolean) => void;
  /** Aborts the job; shows a message when the machine does not confirm it. */
  onStop: () => Promise<void>;
  setListedFiles: (files: string[]) => void;
  setMonitorMode: (value: Mode) => void;
  setNotificationOfferShown: (shown: boolean) => void;
  setShouldUpdateFileList: (val: boolean) => void;
  /** Brings the Job tab forward with the job the machine is on now (a resend started from this Dashboard). */
  showCurrentJob: () => Promise<void>;
  showUploadDialog: () => Promise<void>;
  uploadFile: (file: File) => Promise<void>;
}

export const MonitorContext = React.createContext<Context>(null as unknown as Context);

export class MonitorContextProvider extends React.Component<Props, State> {
  lastErrorId: null | string;

  fileListRef = React.createRef<HTMLDivElement>();

  modeBeforeCamera: Mode;

  reporter?: NodeJS.Timeout;

  isGettingReport: boolean;

  isClosed: boolean;
  private starting = false;
  private previewRevision = 0;
  private errorRevision = 0;
  private readonly target: Pick<IDeviceInfo, 'serial' | 'uuid'>;

  /** releases the canvas a variable-text job was prepared from */
  private releaseCanvas?: () => void;

  isPromark: boolean;
  isGalvo: boolean;

  autoStart?: boolean;

  /** Identifies this Dashboard's reports to the maintenance usage counter (`runTracker`). */
  readonly maintenanceObserverId = `monitor-${(monitorInstanceCount += 1)}`;

  constructor(props: Props) {
    super(props);

    const { autoStart, device, mode, previewTask, vtTaskTinfo } = props;
    const isPreviewingTask = mode === Mode.PREVIEW && previewTask;

    updateLang();
    this.isGettingReport = false;
    this.lastErrorId = null;
    this.modeBeforeCamera = mode;
    this.isClosed = false;
    this.autoStart = autoStart;
    this.target = { serial: device.serial, uuid: device.uuid };
    this.isPromark = promarkModels.has(device.model);
    this.isGalvo = galvoModels.has(device.model);
    this.state = {
      currentPath: [],
      downloadProgress: null,
      fileInfo: null,
      filePreviewTarget: null,
      highlightedItem: {},
      isConnectionLost: false,
      isNotificationOfferShown: false,
      lastRunEstimate: null,
      listedFiles: [],
      mode,
      previewTask,
      report: {} as IReport,
      shouldUpdateFileList: false,
      taskImageURL: isPreviewingTask ? previewTask.taskImageURL : null,
      taskTime: isPreviewingTask ? previewTask.taskTime : null,
      totalTaskTime: isPreviewingTask
        ? vtTaskTinfo?.fileTimeCost === undefined
          ? previewTask.taskTime
          : previewTask.taskTime + 4 + vtTaskTinfo.fileTimeCost
        : 0,
      uploadProgress: null,
      workingTask: null,
    };
  }

  private isMonitoringTarget = (): boolean => {
    const { serial, uuid } = this.target;
    const info = DeviceMaster.currentDevice?.info;

    return (
      !this.isClosed &&
      !!uuid &&
      info?.uuid === uuid &&
      info.serial === serial &&
      this.props.device.uuid === uuid &&
      this.props.device.serial === serial
    );
  };

  /** A fresh poll can use a reconnected control. A reply already in flight belongs to its original one. */
  private bindControl = () => {
    const connection = DeviceMaster.currentDevice;
    const control = connection?.control;

    return (allowDisconnect = false) =>
      this.isMonitoringTarget() &&
      DeviceMaster.currentDevice === connection &&
      (connection?.control === control || (allowDisconnect && !connection?.control));
  };

  getVariableTextTask = async (): Promise<null | VariableTextTask> => {
    if (!this.props.vtElemHandler) return null;

    const { device } = this.props;
    const { convertEngine } = getConvertEngine(device);
    const res = await withVariableTextOnly(this.props.vtElemHandler, () => convertEngine(device));

    if (res) return { fileTimeCost: res.fileTimeCost, taskCodeBlob: res.taskCodeBlob };

    return null;
  };

  getTaskWithVariableText = async (previewTask: PreviewTask) => {
    const variableTextTask = await this.getVariableTextTask();

    if (this.props.vtElemHandler) {
      // A cancelled conversion has no variable half. Never send or record only the static part.
      if (!variableTextTask?.taskCodeBlob?.size) return null;

      return {
        // Note: this only works for Promark
        taskBlob: new Blob([variableTextTask.taskCodeBlob, previewTask.fcodeBlob]),
        taskTime: variableTextTask.fileTimeCost + 4 + previewTask.taskTime,
      };
    }

    return { taskBlob: previewTask.fcodeBlob, taskTime: previewTask.taskTime };
  };

  // Use arrow function to bind 'this'
  onSwiftrayDisconnected = (): void => {
    if (!this.isMonitoringTarget()) return;

    this.handlePromarkConnection('disconnected');
    swiftrayClient.once('reconnected', (success: boolean) => {
      if (this.isMonitoringTarget()) {
        this.handlePromarkConnection('reconnected', success);
      }
    });
  };

  async componentDidMount(): Promise<void> {
    // a variable-text job is converted again for every run: keep the canvas it was prepared from
    if (this.props.vtElemHandler) this.releaseCanvas = acquireCanvasLock();

    await this.fetchInitialInfo();

    if (!this.isMonitoringTarget()) return;

    this.startReport();

    const { mode } = this.state;
    const { device } = this.props;

    if (this.isGalvo) {
      swiftrayClient.on('disconnected', this.onSwiftrayDisconnected);
    }

    if (mode === Mode.WORKING) {
      if (this.isGalvo) {
        const cachedTask = exportFuncs.getCachedPromarkTask(device.serial);

        if (cachedTask) {
          this.setState({
            previewTask: cachedTask,
            taskImageURL: cachedTask.taskImageURL,
            taskTime: cachedTask.taskTime,
            totalTaskTime: cachedTask.vtTaskTime
              ? cachedTask.vtTaskTime + 4 + cachedTask.taskTime
              : cachedTask.taskTime,
          });
        }
      } else {
        const taskInfo = await this.getWorkingTaskInfo();

        if (!taskInfo) return;

        const { imageBlob, taskTime } = this.getTaskInfo(taskInfo);
        const taskImageURL = imageBlob ? URL.createObjectURL(imageBlob) : null;

        this.setState({
          taskImageURL,
          taskTime,
          totalTaskTime: taskTime,
          workingTask: taskInfo,
        });
      }
    }
  }

  componentDidUpdate(prevProps: Props, prevState: State): void {
    const { previewTask, report, taskImageURL } = this.state;

    if (prevState.taskImageURL && prevState.taskImageURL !== taskImageURL) {
      if (previewTask && prevState.taskImageURL !== previewTask.taskImageURL) {
        URL.revokeObjectURL(prevState.taskImageURL);
      }
    }

    if (report.st_id === IDLE && this.autoStart) {
      this.autoStart = false;

      if (this.state.mode === Mode.PREVIEW && !this.state.filePreviewTarget && previewTask === this.props.previewTask) {
        void this.onPlay();
      }
    }
  }

  componentWillUnmount(): void {
    this.releaseCanvas?.();
    this.clearErrorPopup();
    this.stopReport();
    detachMaintenanceObserver(this.maintenanceObserverId);

    const { taskImageURL } = this.state;

    if (taskImageURL) URL.revokeObjectURL(taskImageURL);

    swiftrayClient.off('disconnected', this.onSwiftrayDisconnected);
    this.isClosed = true;
  }

  handlePromarkConnection(type: string, success?: boolean): void {
    const id = 'promark-connection';
    const { onClose } = this.props;

    Alert.popById(id);
    Progress.popById(id);

    if (type === 'Promark') {
      // Promark disconnected
      Alert.popUp(
        withErrorReportConsent(
          { id, message: i18n.lang.message.promark_disconnected },
          { device: this.props.device, errorCode: '#850', includeDeviceLog: false },
        ),
      );
    } else if (type === 'disconnected') {
      // Swiftray disconnected
      Progress.openNonstopProgress({
        id,
        message: serviceNotice('Swiftray', 'interrupted'),
        onCancel: onClose,
      });
      this.setState((prev) => ({
        report: { ...prev.report, st_id: DeviceConstants.status.ABORTED },
      }));
    } else if (success) {
      // Swiftray and the machine reconnected
      Alert.popUp({
        buttonType: AlertConstants.CONFIRM_CANCEL,
        id,
        message: serviceNotice('Swiftray', 'restored'),
        onCancel: onClose,
        onConfirm: () => {},
      });
    } else {
      // Swiftray reconnected, but the machine connection is unconfirmed.
      Alert.popUp({
        buttonLabels: [i18n.lang.alert.confirm],
        buttonType: AlertConstants.CUSTOM,
        callbacks: [onClose],
        id,
        message: galvoReconnectNotice(this.props.device.model),
      });
    }
  }

  startReport(): void {
    if (this.reporter) {
      clearInterval(this.reporter);
    }

    if (this.isClosed) return;

    const reporter = setInterval(async () => {
      if (this.isGettingReport || !this.isMonitoringTarget()) return;

      const isCurrent = this.bindControl();

      try {
        this.isGettingReport = true;

        const report = await DeviceMaster.getReport();

        if (reporter === this.reporter && isCurrent()) await this.processReport(report);
      } catch (error) {
        // The close handler can clear this control before the poll rejects. Reconnect that machine only.
        if (reporter !== this.reporter || !isCurrent(true) || getErrorStatus(error) === 'raw') {
          return;
        }

        console.error('Monitor report error:', error);
        this.stopReport();
        this.clearErrorPopup();
        this.setState({ isConnectionLost: true });
        breakMaintenanceObservation(this.maintenanceObserverId);

        const res = await DeviceMaster.reconnect();

        if (!this.isMonitoringTarget() || this.reporter) return;

        if (res.success) {
          this.startReport();
        } else {
          const { onClose } = this.props;
          const askRetryReconnect = () =>
            new Promise<boolean>((resolve) => {
              Alert.popUp({
                buttonType: AlertConstants.RETRY_CANCEL,
                id: 'monitor-reconnect',
                message: LANG.monitor.ask_reconnect,
                onCancel: () => resolve(false),
                onRetry: async () => {
                  if (!this.isMonitoringTarget() || this.reporter) return resolve(false);

                  const res2 = await DeviceMaster.reconnect();

                  if (!this.isMonitoringTarget() || this.reporter) return resolve(false);

                  if (res2.success) {
                    Alert.popById('connection-error');
                    resolve(true);
                  } else {
                    const doRetry = await askRetryReconnect();

                    resolve(doRetry);
                  }
                },
                type: AlertConstants.SHOW_POPUP_ERROR,
              });
            });

          if (!Alert.checkIdExist('monitor-reconnect')) {
            const doRetry = await askRetryReconnect();

            if (!this.isMonitoringTarget() || this.reporter) return;

            if (doRetry) {
              this.startReport();
            } else {
              onClose();
            }
          }
        }
      } finally {
        this.isGettingReport = false;
      }
    }, 1500);

    this.reporter = reporter;
  }

  stopReport(): void {
    clearInterval(this.reporter);
    this.reporter = undefined;
  }

  async fetchInitialInfo(): Promise<void> {
    if (!this.isMonitoringTarget()) return;

    const isCurrent = this.bindControl();

    try {
      const report = await DeviceMaster.getReport();

      if (isCurrent()) await this.processReport(report);
    } catch (error) {
      console.log('monitor fetch initial info error:\n', error);

      if (isCurrent(true) && getErrorStatus(error) === 'fatal') {
        await DeviceMaster.reconnect();
      }
    }
  }

  clearErrorPopup = (): void => {
    if (this.lastErrorId) {
      this.errorRevision += 1;
      Alert.popById(this.lastErrorId);
      this.lastErrorId = null;
    }
  };

  async processReport(report: IReport): Promise<void> {
    // A partial response during reconnect is not a new machine state.
    if (!this.isMonitoringTarget() || !Number.isFinite(report?.st_id)) return;

    const { isConnectionLost, mode, report: currentReport } = this.state;

    // every report here is a fresh answer from the machine: the usage counter's only time source
    // (first: it never throws, so the job history observer below cannot keep a report from it)
    observeMaintenanceReport(this.props.device, report.st_id, this.maintenanceObserverId);
    // job history follows the runs this tab started on this machine
    observeJobRun(this.props.device.uuid, report, 'monitor');

    if (isConnectionLost) this.setState({ isConnectionLost: false });

    const keys = Object.keys(report) as Array<keyof IReport>;

    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];

      if (currentReport[key] === undefined || JSON.stringify(currentReport[key]) !== JSON.stringify(report[key])) {
        // console.log(key, 'changed');
        // the machine was busy at the last report: a run it is still on is no new run
        const wasBusy = currentReport.st_id > 0;

        if (report.st_id > 0 && (mode !== Mode.WORKING || key === 'session')) {
          const keepsCameraMode = mode === Mode.CAMERA && MonitorStatus.allowedCameraStatus.includes(report.st_id);
          const keepsFileMode = mode === Mode.FILE_PREVIEW || mode === Mode.FILE;

          if (mode === Mode.HISTORY) {
            // History stays in front, never pulled away by the run's progress: a run that has just
            // begun is loaded behind it, so the Job tab shows it when the user goes back
            if (!wasBusy) this.enterWorkingMode(undefined, { keepTab: true });
          } else if (!keepsCameraMode && !keepsFileMode) {
            console.log('to work mode');
            this.enterWorkingMode();
          }
        } else if (report.st_id === IDLE && !this.isGalvo) {
          if (
            mode === Mode.WORKING ||
            (mode === Mode.CAMERA && this.modeBeforeCamera === Mode.WORKING) ||
            (mode === Mode.HISTORY && wasBusy)
          ) {
            this.exitWorkingMode();
          }
        }

        this.setState({ report });
        break;
      }
    }

    const error = toErrorList(report.error);

    if (error.length === 0) {
      this.clearErrorPopup();

      return;
    }

    console.error(error);

    if (error[0] === 'TIMEOUT') {
      this.clearErrorPopup();
      try {
        await DeviceMaster.reconnect();
      } catch (e) {
        if (!this.isMonitoringTarget()) return;

        console.error('Error when reconnect in monitor', e);

        const { device, onClose } = this.props;

        Alert.popUp(
          withErrorReportConsent(
            {
              device,
              id: 'monitor-error',
              message: LANG.message.connectionTimeout,
              type: AlertConstants.SHOW_POPUP_ERROR,
            },
            { device, errorCode: '#805', includeDeviceLog: false },
          ),
        );

        onClose();
      }

      return;
    }

    const errorId = error.join('_');

    // popById queues a React update. The old entry can still appear in checkIdExist
    // while replacing a pause with an alarm or a new session reporting the same code.
    const replacing =
      this.lastErrorId === errorId &&
      (currentReport.st_id !== report.st_id || currentReport.session !== report.session);

    if (this.lastErrorId && (this.lastErrorId !== errorId || replacing)) {
      this.clearErrorPopup();
    }

    if (error[0] === 'DISCONNECTED') {
      if (this.lastErrorId === 'DISCONNECTED') {
        return;
      }

      this.handlePromarkConnection('Promark');
      this.lastErrorId = 'DISCONNECTED';

      return;
    }

    if (reportStates.has(report.st_id) && !this.lastErrorId && (replacing || !Alert.checkIdExist(errorId))) {
      const paused = isResumablePause(report.st_id, error);
      const pausing = [PAUSING_FROM_RUNNING, PAUSING_FROM_STARTING].includes(report.st_id);
      const revision = this.errorRevision;
      const isConnected = this.bindControl();
      const isCurrent = () =>
        isConnected() &&
        !this.state.isConnectionLost &&
        this.state.report.session === report.session &&
        this.state.report.st_id === report.st_id &&
        this.lastErrorId === errorId &&
        this.errorRevision === revision;

      const handleRetry = async () => {
        if (!isCurrent()) return;

        // Another panel can change the BeamGo job before the next monitor poll.
        const now = this.props.device.model === 'fbg1' ? await DeviceMaster.getReport().catch(() => null) : report;

        if (!isCurrent()) return;

        this.clearErrorPopup();

        if (!now || now.st_id !== report.st_id || now.session !== report.session) return;

        const latest = toErrorList(now.error);

        if (latest.length !== error.length || latest.some((part, index) => part !== error[index])) return;

        if (report.st_id === ABORTED) {
          await DeviceMaster.quit();

          if (!isConnected() || now.rerunnable === false) return;

          // The aborted job may be another tab’s. Never resend this panel’s design on retry.
          this.onPlay(false, false);
        } else if (paused) {
          await this.resume();
        }
      };

      const handleReport = async () => {
        const getContent = async () => {
          const contents: Array<Blob | string> = [];
          const bxLogs = OutputError.getOutput();

          contents.push(...bxLogs);

          this.stopReport();

          const { device } = this.props;
          const vc = VersionChecker(device.version);
          const playerLogName = vc.meetRequirement('NEW_PLAYER') ? 'playerd.log' : 'fluxplayerd.log';

          Progress.openSteppingProgress({ id: 'get_log', message: 'downloading' });

          const logFiles = await DeviceMaster.getLogsTexts(
            [playerLogName, 'fluxrobotd.log'],
            (progress: { completed: number; size: number }) =>
              Progress.update('get_log', {
                message: 'downloading',
                percentage: (progress.completed / progress.size) * 100,
              }),
          );

          Progress.popById('get_log');
          this.startReport();

          const logKeys = Object.keys(logFiles);

          for (let i = 0; i < logKeys.length; i += 1) {
            const key = logKeys[i];
            const blob = getFirstBlobInArray(logFiles[key]);

            if (blob) {
              contents.push(`\n===\n${key}\n===\n`);
              contents.push(blob);
            }
          }

          return new Blob(contents);
        };

        await dialog.writeFileDialog(getContent, LANG.beambox.popup.bug_report, 'devicelogs.txt', [
          {
            extensions: ['txt'],
            name: getOS() === 'MacOS' ? 'txt (*.txt)' : 'txt',
          },
        ]);
      };
      const categorized = error[0] === 'HARDWARE_ERROR' || error[0] === 'USER_OPERATION';
      const incident = {
        device: this.props.device,
        id: errorId,
        machineStatus: report.st_id,
        message: translateTaskError(error),
        type: AlertConstants.SHOW_POPUP_ERROR,
      };
      const reportOptions = { device: this.props.device, errorCode: errorId };

      this.lastErrorId = errorId;

      if ([ALARM, FATAL].includes(report.st_id)) {
        Alert.popUp(
          withErrorReportConsent(
            {
              ...incident,
              buttonLabels: [LANG.alert.abort],
              callbacks: [() => isCurrent() && this.onStop()],
              primaryButtonIndex: 0,
            },
            reportOptions,
          ),
        );
      } else if (categorized) {
        if (error[0] === 'USER_OPERATION' && !hasFireWarning(error)) {
          incident.type = AlertConstants.SHOW_POPUP_INSTRUCTION;
        }

        if (pausing || error[1] === 'REMOVE_CARTRIDGE') {
          Alert.popUp(incident);
        } else if (paused) {
          Alert.popUp({
            ...incident,
            buttons: [
              { autoFocus: true, isDismiss: true, label: LANG.alert.cancel },
              { label: LANG.monitor.resume, onClick: handleRetry, type: 'primary' },
            ],
          });
        } else {
          Alert.popUp({ ...incident, buttonType: AlertConstants.RETRY_CANCEL, onRetry: handleRetry });
        }
      } else {
        const controls = pausing
          ? { buttonLabels: [LANG.monitor.bug_report, LANG.alert.cancel], callbacks: [handleReport, () => {}] }
          : {
              buttonLabels: [
                paused ? LANG.monitor.resume : LANG.alert.retry,
                LANG.monitor.bug_report,
                LANG.alert.cancel,
              ],
              callbacks: [handleRetry, handleReport, () => {}],
            };

        Alert.popUp(withErrorReportConsent({ ...incident, ...controls, primaryButtonIndex: 0 }, reportOptions));
      }
    }
  }

  async getWorkingTaskInfo(): Promise<null | unknown[]> {
    const revision = ++this.previewRevision;
    const isCurrent = this.bindControl();

    try {
      const res = await DeviceMaster.getPreviewInfo();

      return revision === this.previewRevision && isCurrent() && Array.isArray(res) ? res : null;
    } catch (error) {
      console.error('Error when getting working task info', error);

      return null;
    }
  }

  getTaskInfo(info: any[]): { imageBlob: Blob; taskTime: number } {
    console.log('Loading task info', info);

    const imageBlob = getFirstBlobInArray(info);
    const taskTime = findKeyInObjectArray(info, 'TIME_COST') || findKeyInObjectArray(info, 'time_cost');

    return { imageBlob, taskTime };
  }

  /**
   * Loads the machine's current job into the Job tab and brings that tab forward. With `keepTab`, the tab
   * showing when the job has loaded stays in front (the job is set up behind the History tab).
   */
  enterWorkingMode = async (
    task?: { taskImageURL: string; taskTime: number },
    { keepTab = false }: { keepTab?: boolean } = {},
  ): Promise<void> => {
    if (!task) {
      const previousMode = this.state.mode;
      const taskInfo = await this.getWorkingTaskInfo();

      if (!taskInfo) return;

      const { imageBlob, taskTime: newTaskTime } = this.getTaskInfo(taskInfo);
      let { taskImageURL, taskTime, totalTaskTime } = this.state;

      if (imageBlob) {
        taskImageURL = URL.createObjectURL(imageBlob);
      }

      if (!this.isGalvo) {
        taskTime = newTaskTime;
        totalTaskTime = newTaskTime ?? 0;
      }

      this.setState({
        // read after the wait: the user may have changed tabs meanwhile
        mode: keepTab || this.state.mode !== previousMode ? this.state.mode : Mode.WORKING,
        taskImageURL,
        taskTime,
        totalTaskTime,
      });
    } else {
      this.previewRevision += 1;
      this.setState({
        mode: keepTab ? this.state.mode : Mode.WORKING,
        taskImageURL: task.taskImageURL,
        taskTime: task.taskTime,
        totalTaskTime: task.taskTime,
      });
    }
  };

  /** A run started from this Dashboard's job history (Resend): the Job tab comes forward with it */
  showCurrentJob = (): Promise<void> => this.enterWorkingMode();

  exitWorkingMode = (): void => {
    this.previewRevision += 1;

    const { filePreviewTarget, mode, previewTask } = this.state;
    // Camera and History stay in front; only the Job tab's task behind them changes
    const sideTab = mode === Mode.CAMERA || mode === Mode.HISTORY ? mode : null;

    // an opened machine file stays the Job tab's task: Start sends it, so it is also what is shown
    if (filePreviewTarget) {
      const { imageBlob, taskTime } = this.getTaskInfo(filePreviewTarget.fileInfo);
      const taskImageURL = imageBlob ? URL.createObjectURL(imageBlob) : null;

      this.setState({
        mode: sideTab ?? Mode.FILE_PREVIEW,
        taskImageURL,
        taskTime,
        totalTaskTime: taskTime,
      });
      this.modeBeforeCamera = Mode.FILE_PREVIEW;
    } else if (previewTask) {
      this.setState({
        mode: sideTab ?? Mode.PREVIEW,
        taskImageURL: previewTask.taskImageURL,
        taskTime: previewTask.taskTime,
        totalTaskTime: previewTask.taskTime,
      });
      this.modeBeforeCamera = Mode.PREVIEW;
    } else {
      this.setState({
        mode: sideTab ?? Mode.FILE,
      });
      this.modeBeforeCamera = Mode.FILE;
    }
  };

  onHighlightItem = (item: { name: string; type: ItemType }): void => {
    const { highlightedItem } = this.state;

    if (!highlightedItem || highlightedItem.name !== item.name || highlightedItem.type !== item.type) {
      this.setState({ highlightedItem: item });
    } else {
      this.setState({ highlightedItem: {} });
    }
  };

  setMonitorMode = (value: Mode): void => {
    this.setState({ mode: value });
  };

  onSelectFolder = (folderName: string, absolute = false): void => {
    this.previewRevision += 1;

    let { currentPath } = this.state;

    if (!absolute) {
      currentPath.push(folderName);
    } else if (folderName === '') {
      currentPath = [];
    } else {
      currentPath = folderName.split('/');
    }

    this.setState({
      currentPath,
      highlightedItem: {},
    });
    console.info('Current Path', currentPath);
  };

  onSelectFile = async (fileName: string, fileInfo: any): Promise<void> => {
    if (!this.isMonitoringTarget()) return;

    const revision = ++this.previewRevision;
    const isCurrent = this.bindControl();
    const { currentPath, mode } = this.state;
    const path = currentPath.join('/');
    const isLatest = () => revision === this.previewRevision && this.state.mode === mode && isCurrent();
    let info: unknown;

    try {
      info = fileInfo ?? (await DeviceMaster.fileInfo(path, fileName));
    } catch (error) {
      if (isLatest()) throw error;

      return;
    }

    if (!isLatest()) return;

    // stay in the File tab: the caller tells the user the preview could not be read
    if (!Array.isArray(info)) throw new Error(`No file info for ${path}/${fileName}`);

    console.info(info);

    const { imageBlob, taskTime } = this.getTaskInfo(info);
    const taskImageURL = imageBlob ? URL.createObjectURL(imageBlob) : null;

    console.log(info);
    this.setState({
      fileInfo: info,
      filePreviewTarget: { fileInfo: info, fileName, path, serial: this.props.device.serial },
      mode: Mode.FILE_PREVIEW,
      taskImageURL,
      taskTime,
      totalTaskTime: taskTime,
    });
  };

  setShouldUpdateFileList = (val: boolean): void => {
    this.setState({ shouldUpdateFileList: val });
  };

  private doesFileExistInDirectory = async (path: string, fileName: string) => {
    const name = fileName.replace(/\.gcode$/, '.fc');

    try {
      const res = await DeviceMaster.fileInfo(path, name);

      return Array.isArray(res);
    } catch {
      return false;
    }
  };

  uploadFile = async (file: File): Promise<void> => {
    const { currentPath } = this.state;
    const path = currentPath.join('/');
    const isCurrent = this.bindControl();

    if (!path || !isCurrent()) {
      return;
    }

    const name = file.name.split(/[\\/]/).at(-1)!.replace(/ /g, '_');
    const fileExist = await this.doesFileExistInDirectory(path, name);

    if (!isCurrent()) return;

    if (fileExist) {
      const res = await new Promise((resolve) => {
        Alert.popUp({
          buttonType: AlertConstants.YES_NO,
          message: LANG.monitor.fileExistContinue,
          onNo: () => resolve(false),
          onYes: () => resolve(true),
          type: AlertConstants.SHOW_POPUP_INFO,
        });
      });

      if (!res || !isCurrent()) {
        return;
      }
    }

    const ext = name.split('.').at(-1);

    if (ext !== 'fc' && ext !== 'gcode') {
      Alert.popUp({ message: LANG.monitor.extensionNotSupported, type: AlertConstants.SHOW_POPUP_INFO });

      return;
    }

    const key = 'monitor.upload.file';

    this.setState({ uploadProgress: 0 });
    MessageCaller.openMessage({ content: LANG.beambox.popup.progress.uploading, key, level: MessageLevel.LOADING });

    try {
      const data = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = reader.onabort = () => reject(reader.error);
        reader.readAsArrayBuffer(file);
      });

      if (!data.byteLength) throw new Error('Empty file');

      if (!isCurrent() || !DeviceMaster.currentDevice?.control) {
        throw new Error('Upload cancelled');
      }

      const blob = new Blob([data], { type: ext === 'fc' ? 'application/fcode' : 'text/gcode' });

      await DeviceMaster.uploadToDirectory(blob, path, name, ({ step, total }: IProgress) => {
        this.setState({ uploadProgress: Math.floor((step / total) * 100) });
      });
      this.setShouldUpdateFileList(true);
      MessageCaller.openMessage({
        content: LANG.beambox.popup.successfully_uploaded,
        duration: 2,
        key,
        level: MessageLevel.SUCCESS,
      });
    } catch {
      MessageCaller.openMessage({
        content: LANG.beambox.ai_generate.upload.error,
        duration: 3,
        key,
        level: MessageLevel.ERROR,
      });
    } finally {
      this.setState({ uploadProgress: null });
    }
  };

  showUploadDialog = async (): Promise<void> => {
    const isCurrent = this.bindControl();
    const path = this.state.currentPath.join('/');
    const file = (await dialog.getFileFromDialog({
      filters: [{ extensions: ['fc'], name: 'task' }],
    })) as File;

    if (!file || !isCurrent() || path !== this.state.currentPath.join('/')) {
      return;
    }

    await this.uploadFile(file);
  };

  onDownload = async (): Promise<void> => {
    try {
      const {
        currentPath,
        highlightedItem: { name },
      } = this.state;

      if (!name) return;

      if (!this.isMonitoringTarget()) throw new Error('Download cancelled');

      const path = currentPath.join('/');
      const file = await DeviceMaster.downloadFile(path, name, (p) => {
        this.setState({ downloadProgress: p });
      });

      this.setState({ downloadProgress: null });

      const getContent = async () => file[1] as Blob;

      await dialog.writeFileDialog(getContent, name, name, [
        {
          extensions: ['*'],
          name: i18n.lang.topmenu.file.all_files,
        },
      ]);
    } catch (e) {
      console.error('Error when downloading file', e);
      this.setState({ downloadProgress: null });
      // cancelling the save dialog resolves with null and does not get here
      Alert.popUp({ message: LANG.monitor.download_failed, type: AlertConstants.SHOW_POPUP_ERROR });
    }
  };

  setListedFiles = (files: string[]): void => {
    this.setState({ listedFiles: files });
  };

  /** Called by DeleteFileModal once the user confirms; path and name are captured when it opened. */
  onDeleteFile = async (path: string, name: string): Promise<void> => {
    if (!this.isMonitoringTarget()) throw new Error('Delete cancelled');

    try {
      await DeviceMaster.deleteFile(path, name);
    } finally {
      this.setShouldUpdateFileList(true);
    }

    const { currentPath, highlightedItem } = this.state;

    if (currentPath.join('/') === path && highlightedItem.type === ItemType.FILE && highlightedItem.name === name) {
      this.setState({ highlightedItem: {} });
    }
  };

  /**
   * Promark: sends the lens the task was generated for, right before every start. What is on the
   * machine cannot be trusted by then: the task may have been exported long ago, and another tab, a
   * red light preview or the settings dialog can have sent another lens since.
   */
  private applyTaskLens = async (isCurrent: () => boolean): Promise<void> => {
    if (!this.isPromark) return;

    const applied = await applyLensProfile(
      {
        setField: (...args) => DeviceMaster.setField(...args),
        setGalvoParameters: (data) => {
          if (!isCurrent()) throw new Error('Start cancelled');

          return DeviceMaster.setGalvoParameters(data);
        },
      },
      this.props.device,
      { key: this.state.previewTask?.lensProfileKey },
    );

    // refused: a job is starting or running, and the machine is on some other lens
    if (!applied) throw Object.assign(new Error('LENS_REJECTED'), { error: ['LENS_REJECTED'] });
  };

  /**
   * Promark: the same lens, sent along with the start. Swiftray applies it in the request that starts
   * the job, which closes the gap `applyTaskLens` leaves: another tab's lens arriving while the task
   * uploads. `applyTaskLens` still runs first, for a Swiftray that does not read the lens of a start
   * and to fail before the upload when the machine is busy.
   */
  private getTaskLens = (): JobLens | undefined =>
    this.isPromark ? getJobLens(this.props.device, { key: this.state.previewTask?.lensProfileKey }) : undefined;

  /**
   * Starts the machine file bound to the Job tab by `onSelectFile`, never the folder the File tab shows now.
   * Resolves false, after telling the user, when there is no such file or the machine does not start it.
   */
  private startFilePreviewTarget = async (
    target: FilePreviewTarget | null,
    dispatch: DispatchHandle,
    isCurrent: () => boolean,
  ): Promise<boolean> => {
    try {
      if (!isCurrent() || !target || target.serial !== this.props.device.serial) {
        throw new Error('No machine file opened to start');
      }

      const res = (await DeviceMaster.goFromFile(target.path, target.fileName, isCurrent)) as
        | undefined
        | { status?: string };

      if (String(res?.status ?? '').toLowerCase() === 'error') throw new Error(`Unable to start ${target.fileName}`);

      void dispatch.accept();

      return true;
    } catch (error) {
      await dispatch.fail(error);

      if (this.isClosed) return false;

      console.error('Failed to start the machine file', error);
      Alert.popUp({ message: LANG.monitor.file_start_failed, type: AlertConstants.SHOW_POPUP_ERROR });

      return false;
    }
  };

  /**
   * A new run started: what its notifications say (name, elapsed time), what the notification offer
   * reads, and a new attributed run for the maintenance usage counter (never on resume).
   */
  private recordNewRun = (device: IDeviceInfo, fileName: string | undefined, estimate: number): void => {
    const attached = this.isMonitoringTarget();

    setJobRunInfo(device.uuid, { fileName, startedAt: Date.now() });

    if (attached) this.setState({ lastRunEstimate: estimate });

    beginMaintenanceRun(device, attached ? this.maintenanceObserverId : undefined);
  };

  setNotificationOfferShown = (shown: boolean): void => {
    this.setState({ isNotificationOfferShown: shown });
  };

  onPlay = async (forceResend = false, resendIfStale = true): Promise<null | number> => {
    if (this.isClosed || this.starting) return null;

    const { device } = this.props;
    const { filePreviewTarget, mode, previewTask, report } = this.state;
    const isControlCurrent = this.bindControl();
    const { session, st_id: status } = report;
    const isCurrent = () =>
      isControlCurrent() &&
      !!DeviceMaster.currentDevice?.control &&
      !this.state.isConnectionLost &&
      // A Promark framing task can transition to idle while stopping the frame for a forced send.
      ((forceResend && status !== IDLE && this.state.report.st_id === IDLE) ||
        (this.state.report.st_id === status && this.state.report.session === session));

    this.starting = true;

    try {
      const start = async () => {
        // Even a non-waiting Web Lock is granted asynchronously. Do not start a replacement preview.
        if (
          !isCurrent() ||
          this.state.mode !== mode ||
          this.state.filePreviewTarget !== filePreviewTarget ||
          this.state.previewTask !== previewTask ||
          this.state.report.st_id !== report.st_id
        ) {
          if (!this.isClosed) {
            Alert.popUp({ message: LANG.message.unable_to_start, type: AlertConstants.SHOW_POPUP_ERROR });
          }

          return null;
        }

        return this.startRun(forceResend, isCurrent, resendIfStale);
      };

      // Resuming a paused run is independent of the lock for new launches.
      if (!forceResend && report.st_id !== IDLE && !MonitorStatus.isAbortedOrCompleted(report)) return await start();

      const { acquired, result } = await tryLaunch(device, start);

      if (!acquired) Alert.popUp({ message: LANG.message.unable_to_start, type: AlertConstants.SHOW_POPUP_ERROR });

      if (result == null && this.isPromark && this.isMonitoringTarget()) promarkButtonHandler.setStatus('listening');

      return result ?? null;
    } catch (error) {
      // Preparation or the lock request failed before a dispatch handle was available.
      console.error('Could not prepare the job for Start', error);

      if (this.isPromark && this.isMonitoringTarget()) promarkButtonHandler.setStatus('listening');

      if (!this.isClosed) Alert.popUp({ message: LANG.message.unable_to_start, type: AlertConstants.SHOW_POPUP_ERROR });

      return null;
    } finally {
      this.starting = false;
    }
  };

  private startRun = async (
    forceResend: boolean,
    isCurrent: () => boolean,
    resendIfStale: boolean,
  ): Promise<null | number> => {
    // Discovery can update the selected object while an accepted start is awaiting its reply.
    const device = { ...this.props.device };
    const { mode, previewTask, report, taskImageURL } = this.state;
    const filePreviewTarget = this.state.filePreviewTarget && { ...this.state.filePreviewTarget };
    let { totalTaskTime } = this.state;
    // a machine file opened in the Job tab wins over the canvas job: Start sends what the tab shows
    const startsMachineFile = mode === Mode.FILE_PREVIEW || (filePreviewTarget !== null && mode === Mode.PREVIEW);

    this.clearErrorPopup();

    if (report.st_id === IDLE || forceResend) {
      const vc = VersionChecker(device.version);

      console.log(device.version);

      if (vc.meetRequirement('RELOCATE_ORIGIN')) {
        await DeviceMaster.setOriginX(0);

        if (!isCurrent()) return null;

        await DeviceMaster.setOriginY(0);

        if (!isCurrent()) return null;
      }

      if (!startsMachineFile && (mode === Mode.PREVIEW || forceResend)) {
        if (!previewTask) return null;

        const prepared = await this.getTaskWithVariableText(previewTask);

        if (!prepared || !isCurrent()) return null;

        const { taskBlob, taskTime } = prepared;

        if (previewTask.metadata['3D_CURVE_TASK'] === '1' && device.model !== 'fbm2') {
          this.stopReport();

          const res = await doZSpeedLimitTest(device);

          this.startReport();

          if (!res) return null;
        }

        totalTaskTime = taskTime;
        this.setState({ totalTaskTime });

        // job history: staged with the exact bytes before any of them leaves
        const dispatch = await stagePreviewTaskSend(device, previewTask, {
          lens: this.getTaskLens(),
          taskBlob,
          taskTime,
        });
        let receiptKind: keyof typeof LANG.support.receipt | undefined;

        try {
          if (!isCurrent()) throw new Error('Start cancelled');

          await this.applyTaskLens(isCurrent);

          if (!isCurrent()) throw new Error('Start cancelled');

          await DeviceMaster.go(
            taskBlob,
            ({ step, total }: IProgress) => {
              this.setState({ uploadProgress: Math.floor((step / total) * 100) });
            },
            totalTaskTime,
            this.getTaskLens(),
            isCurrent,
            (reason) => {
              receiptKind = reason;
            },
          );
          void dispatch.accept();

          const { advanceBy, autoAdvance, current } = useVariableTextState.getState();

          if (autoAdvance) setVariableTextState({ current: current + advanceBy });

          this.setState({ uploadProgress: null });
          setTimeout(() => promarkButtonHandler.setStatus('listening'), 1000);
        } catch (error) {
          void dispatch.fail(error);
          this.setState({ uploadProgress: null });

          const refusal = getBeamGoStartRefusal(this.props.device, error);

          if (refusal) {
            Alert.popUp({ message: refusal, type: AlertConstants.SHOW_POPUP_ERROR });
            promarkButtonHandler.setStatus('listening');

            return null;
          }

          const codes = toErrorList((error as null | { error?: unknown })?.error);

          Alert.popUp(
            withErrorReportConsent(
              {
                device: this.props.device,
                message: receiptKind ? LANG.support.receipt[receiptKind] : LANG.message.unable_to_start,
                receiptKind,
                technicalDetail: codes.filter((code) => code.trim()).join('_'),
                type: AlertConstants.SHOW_POPUP_ERROR,
              },
              {
                device: this.props.device,
                errorCode: ['#830', ...codes].join('_'),
              },
            ),
          );

          // Without a confirmed start, do not count a run through PLAY / JobStarted.
          return null;
        }

        this.recordNewRun(device, previewTask.fileName, totalTaskTime);
      } else if (startsMachineFile) {
        const dispatch = await stageMachineFileStart(device, {
          fileName: filePreviewTarget?.fileName ?? '',
          imageUrl: taskImageURL,
          taskTime: totalTaskTime,
        });

        // nothing started: no PLAY / JobStarted, and never a fallback to the canvas job or a restart
        if (!(await this.startFilePreviewTarget(filePreviewTarget, dispatch, isCurrent))) return null;

        this.recordNewRun(device, filePreviewTarget?.fileName, totalTaskTime);
      } else {
        return null;
      }
    } else if (MonitorStatus.isAbortedOrCompleted(report)) {
      // a restart is a new run of whatever job the machine holds: recorded without bytes of its own
      const dispatch = await stageRestart(device, {
        fileName: getJobRunInfo(device.uuid)?.fileName,
        imageUrl: taskImageURL,
        taskTime: totalTaskTime,
      });

      try {
        if (!isCurrent()) throw new Error('Restart cancelled');

        await this.applyTaskLens(isCurrent);

        if (!isCurrent()) throw new Error('Restart cancelled');

        await DeviceMaster.restart(this.getTaskLens(), isCurrent);
        void dispatch.accept();
      } catch (error) {
        void dispatch.fail(error);

        // another tab's job is on the machine now: send this panel's own again
        if (resendIfStale && (error as { error?: string[] }).error?.[0] === 'STALE_JOB' && this.state.previewTask) {
          return this.startRun(true, isCurrent, false);
        }

        // never rerun on whatever lens happens to be on the machine
        console.error('Failed to rerun the task with its lens', error);
        Alert.popUp({
          message: getBeamGoStartRefusal(this.props.device, error) ?? LANG.message.unable_to_start,
          type: AlertConstants.SHOW_POPUP_ERROR,
        });

        return null;
      }

      // the same job again: keep its name, start the clock anew
      this.recordNewRun(device, getJobRunInfo(device.uuid)?.fileName, totalTaskTime);
    } else if ([PAUSED, PAUSED_FROM_RUNNING, PAUSED_FROM_STARTING].includes(report.st_id)) {
      if (!(await this.resume())) return null;
    } else {
      return null;
    }

    eventEmitter.emit('PLAY');
    deviceEventEmitter.emit(DeviceOperationEvents.JobStarted, device);

    return totalTaskTime;
  };

  /** BeamGo refuses to resume while the door or tilt error is still reported */
  private resume = async (): Promise<boolean> => {
    try {
      await DeviceMaster.resume();

      return true;
    } catch (error) {
      console.error('Failed to resume', error);

      // a hardware error comes back with the next report, in its own popup
      if ((error as { error?: string[] })?.error?.[0] !== 'HARDWARE_ERROR') {
        Alert.popUp({ message: LANG.message.unable_to_start, type: AlertConstants.SHOW_POPUP_ERROR });
      }

      return false;
    }
  };

  onPause = (): void => {
    if (this.isMonitoringTarget()) void DeviceMaster.pause();
  };

  onStop = async (): Promise<void> => {
    try {
      if (!this.isMonitoringTarget()) throw new Error('Device selection changed');

      await DeviceMaster.stop();
    } catch (error) {
      // never claim the job stopped: the displayed state keeps following the machine's report
      console.error('Failed to stop the job', error);
      MessageCaller.openMessage({ content: LANG.monitor.stop_unconfirmed, level: MessageLevel.ERROR });
    }
  };

  render(): React.JSX.Element {
    const { children, onClose } = this.props;
    const {
      fileListRef,
      onDeleteFile,
      onDownload,
      onHighlightItem,
      onPause,
      onPlay,
      onSelectFile,
      onSelectFolder,
      onStop,
      setListedFiles,
      setMonitorMode,
      setNotificationOfferShown,
      setShouldUpdateFileList,
      showCurrentJob,
      showUploadDialog,
      uploadFile,
    } = this;

    return (
      <MonitorContext
        value={{
          onClose,
          ...this.state,
          fileListRef,
          onDeleteFile,
          onDownload,
          onHighlightItem,
          onPause,
          onPlay,
          onSelectFile,
          onSelectFolder,
          onStop,
          setListedFiles,
          setMonitorMode,
          setNotificationOfferShown,
          setShouldUpdateFileList,
          showCurrentJob,
          showUploadDialog,
          uploadFile,
        }}
      >
        {children}
      </MonitorContext>
    );
  }
}
