import * as React from 'react';

import Alert from '@core/app/actions/alert-caller';
import { galvoModels, promarkModels } from '@core/app/actions/beambox/constant';
import exportFuncs, { getConvertEngine } from '@core/app/actions/beambox/export-funcs';
import Progress from '@core/app/actions/progress-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import DeviceConstants from '@core/app/constants/device-constants';
import { DeviceOperationEvents } from '@core/app/constants/deviceEvents';
import type { ItemType } from '@core/app/constants/monitor-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import { setVariableTextState, useVariableTextState } from '@core/app/stores/variableText';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import { getBeamGoStartRefusal } from '@core/helpers/device/beamgo/startRefusal';
import doZSpeedLimitTest from '@core/helpers/device/doZSpeedLimitTest';
import { applyLensProfile, getJobLens } from '@core/helpers/device/promark/apply-lens-profile';
import promarkButtonHandler from '@core/helpers/device/promark/promark-button-handler';
import DeviceErrorHandler from '@core/helpers/device-error-handler';
import DeviceMaster from '@core/helpers/device-master';
import { withErrorReportConsent } from '@core/helpers/error-report/consent';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import MonitorStatus from '@core/helpers/monitor-status';
import OutputError from '@core/helpers/output-error';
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

let LANG = i18n.lang;
const updateLang = () => {
  LANG = i18n.lang;
};

const getFirstBlobInArray = (array: any[]) => {
  const id = array.findIndex((elem) => elem instanceof Blob);

  if (id >= 0) {
    return array[id];
  }

  return null;
};

const findKeyInObjectArray = (array: any[], key: string) => {
  const res = array.filter((o) => Object.keys(o).includes(key));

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
  highlightedItem: {
    name?: string;
    type?: ItemType;
  };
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
  onClose: () => void;
  onDeleteFile: () => void;
  onDownload: () => Promise<void>;
  onHighlightItem: (item: { name: string; type: ItemType }) => void;
  onPause: () => void;
  onPlay: (forceResend?: boolean) => Promise<null | number>;
  onSelectFile: (fileName: string, fileInfo: any) => Promise<void>;
  onSelectFolder: (folderName: string, absolute?: boolean) => void;
  onStop: () => void;
  setMonitorMode: (value: Mode) => void;
  setShouldUpdateFileList: (val: boolean) => void;
  showUploadDialog: () => Promise<void>;
  uploadFile: (file: File) => Promise<void>;
}

export const MonitorContext = React.createContext<Context>(null as unknown as Context);

export class MonitorContextProvider extends React.Component<Props, State> {
  lastErrorId: null | string;

  modeBeforeCamera: Mode;

  reporter?: NodeJS.Timeout;

  isGettingReport: boolean;

  isClosed: boolean;

  isPromark: boolean;
  isGalvo: boolean;

  autoStart?: boolean;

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
    this.isPromark = promarkModels.has(device.model);
    this.isGalvo = galvoModels.has(device.model);
    this.state = {
      currentPath: [],
      downloadProgress: null,
      fileInfo: null,
      highlightedItem: {},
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

  getVariableTextTask = async (): Promise<null | VariableTextTask> => {
    if (!this.props.vtElemHandler) return null;

    const { device } = this.props;
    const { convertEngine } = getConvertEngine(device);
    const res = await withVariableTextOnly(this.props.vtElemHandler, () => convertEngine(device));

    if (res) return { fileTimeCost: res.fileTimeCost, taskCodeBlob: res.taskCodeBlob };

    return null;
  };

  getTaskWithVariableText = async () => {
    const variableTextTask = await this.getVariableTextTask();

    if (variableTextTask?.taskCodeBlob) {
      return {
        // Note: this only works for Promark
        taskBlob: new Blob([variableTextTask.taskCodeBlob, this.state.previewTask!.fcodeBlob]),
        taskTime: variableTextTask.fileTimeCost + 4 + this.state.previewTask!.taskTime,
      };
    }

    return { taskBlob: this.state.previewTask!.fcodeBlob, taskTime: this.state.previewTask!.taskTime };
  };

  // Use arrow function to bind 'this'
  onSwiftrayDisconnected = (): void => {
    this.handlePromarkConnection('disconnected');
    swiftrayClient.once('reconnected', (success: boolean) => {
      if (!this.isClosed) {
        this.handlePromarkConnection('reconnected', success);
      }
    });
  };

  async componentDidMount(): Promise<void> {
    await this.fetchInitialInfo();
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
        const { imageBlob, taskTime } = this.getTaskInfo(taskInfo);
        let taskImageURL = null;

        if (imageBlob) {
          taskImageURL = URL.createObjectURL(imageBlob);
        }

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
      this.onPlay();
    }
  }

  componentWillUnmount(): void {
    this.stopReport();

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
        message: i18n.lang.message.swiftray_disconnected,
        onCancel: onClose,
      });
      this.setState((prev) => ({
        report: { ...prev.report, st_id: DeviceConstants.status.ABORTED },
      }));
    } else if (success) {
      // Swiftray and Promark reconnected
      Alert.popUp({
        buttonType: AlertConstants.CONFIRM_CANCEL,
        id,
        message: i18n.lang.message.swiftray_reconnected,
        onCancel: onClose,
        onConfirm: () => {},
      });
    } else {
      // Swiftray reconnected but Promark not
      Alert.popUp({
        buttonLabels: [i18n.lang.alert.confirm],
        buttonType: AlertConstants.CUSTOM,
        callbacks: [onClose],
        id,
        message: i18n.lang.message.swiftray_reconnected,
      });
    }
  }

  startReport(): void {
    if (this.reporter) {
      clearInterval(this.reporter);
    }

    if (this.isClosed) return;

    this.reporter = setInterval(async () => {
      try {
        if (this.isGettingReport) {
          return;
        }

        this.isGettingReport = true;

        const report = await DeviceMaster.getReport();

        this.processReport(report);
      } catch (error) {
        if (error && error.status === 'raw') {
          return;
        }

        console.error('Monitor report error:', error);
        this.stopReport();

        const res = await DeviceMaster.reconnect();

        console.log(res);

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
                  const res2 = await DeviceMaster.reconnect();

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
  }

  stopReport(): void {
    clearInterval(this.reporter);
    this.reporter = undefined;
  }

  async fetchInitialInfo(): Promise<void> {
    try {
      const report = await DeviceMaster.getReport();

      this.processReport(report);
    } catch (error) {
      console.log('monitor fetch initial info error:\n', error);

      if (error.status === 'fatal') {
        await DeviceMaster.reconnect();
      }
    }
  }

  clearErrorPopup = (): void => {
    if (this.lastErrorId) {
      Alert.popById(this.lastErrorId);
      this.lastErrorId = null;
    }
  };

  async processReport(report: IReport): Promise<void> {
    const { mode, report: currentReport } = this.state;
    const keys = Object.keys(report) as Array<keyof IReport>;

    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];

      if (currentReport[key] === undefined || JSON.stringify(currentReport[key]) !== JSON.stringify(report[key])) {
        // console.log(key, 'changed');
        if (report.st_id > 0 && (mode !== Mode.WORKING || key === 'session')) {
          const keepsCameraMode = mode === Mode.CAMERA && MonitorStatus.allowedCameraStatus.includes(report.st_id);
          const keepsFileMode = mode === Mode.FILE_PREVIEW || mode === Mode.FILE;

          if (!keepsCameraMode && !keepsFileMode) {
            console.log('to work mode');
            this.enterWorkingMode();
          }
        } else if (report.st_id === IDLE && !this.isGalvo) {
          if (mode === Mode.WORKING || (mode === Mode.CAMERA && this.modeBeforeCamera === Mode.WORKING)) {
            this.exitWorkingMode();
          }
        }

        this.setState({ report });
        break;
      }
    }

    if (!report.error || report.error.length === 0) {
      this.clearErrorPopup();

      return;
    }

    let { error } = report;

    error = Array.isArray(error) ? error : [error];
    console.error(error);

    if (error[0] === 'TIMEOUT') {
      try {
        await DeviceMaster.reconnect();
      } catch (e) {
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

    if (this.lastErrorId && this.lastErrorId !== errorId) {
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

    if (reportStates.has(report.st_id)) {
      const handleRetry = async () => {
        this.clearErrorPopup();

        const pauseStates = [
          PAUSED,
          PAUSED_FROM_STARTING,
          PAUSED_FROM_RUNNING,
          PAUSING_FROM_STARTING,
          PAUSING_FROM_RUNNING,
        ];

        const isBeamGo = this.props.device.model === 'fbg1';
        // BeamGo, asked now: the popup can outlive its report, and the poll may be behind
        const now = isBeamGo ? await DeviceMaster.getReport() : report;

        if (report.st_id === ABORTED) {
          // another panel has dealt with this abort already
          if (now.st_id !== ABORTED) return;

          await DeviceMaster.quit();

          if (now.rerunnable === false) return;

          // the aborted job may be another tab's: never answer its error by sending this panel's
          this.onPlay(false, false);
        } else if (pauseStates.includes(report.st_id)) {
          // BeamGo keeps the error on a pause it caused: without one this is another pause, or none
          if (isBeamGo && !(pauseStates.includes(now.st_id) && now.error?.length)) return;

          await this.resume();
        }
      };

      const handleReport = async () => {
        const getContent = async () => {
          const contents = [];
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
      const errorMessage = DeviceErrorHandler.translate(error);
      // HARDWARE_ERROR / USER_OPERATION are reported by firmware as what they are and never reach the
      // ALARM/FATAL or generic branches, so only those two offer the diagnostic upload (PRD §7.4).
      const reportOptions = { device: this.props.device, errorCode: errorId };

      if (!Alert.checkIdExist(errorId) && !this.lastErrorId) {
        if ([ALARM, FATAL].includes(report.st_id)) {
          Alert.popUp(
            withErrorReportConsent(
              {
                buttonLabels: [LANG.alert.abort],
                callbacks: [() => DeviceMaster.stop()],
                id: errorId,
                message: errorMessage,
                primaryButtonIndex: 0,
                type: AlertConstants.SHOW_POPUP_ERROR,
              },
              reportOptions,
            ),
          );
        } else if (error[0] === 'HARDWARE_ERROR' || error[0] === 'USER_OPERATION') {
          if (error[1] !== 'REMOVE_CARTRIDGE') {
            Alert.popUp({
              buttonType: AlertConstants.RETRY_CANCEL,
              id: errorId,
              message: errorMessage,
              onRetry: handleRetry,
              type:
                error[0] === 'USER_OPERATION' ? AlertConstants.SHOW_POPUP_INSTRUCTION : AlertConstants.SHOW_POPUP_ERROR,
            });
          } else {
            Alert.popUp({
              id: errorId,
              message: errorMessage,
              type:
                error[0] === 'USER_OPERATION' ? AlertConstants.SHOW_POPUP_INSTRUCTION : AlertConstants.SHOW_POPUP_ERROR,
            });
          }
        } else {
          Alert.popUp(
            withErrorReportConsent(
              {
                buttonLabels: [LANG.alert.retry, LANG.monitor.bug_report, LANG.alert.cancel],
                callbacks: [handleRetry, handleReport, () => {}],
                id: errorId,
                message: errorMessage,
                primaryButtonIndex: 0,
                type: AlertConstants.SHOW_POPUP_ERROR,
              },
              reportOptions,
            ),
          );
        }

        this.lastErrorId = errorId;
      }
    }
  }

  async getWorkingTaskInfo(): Promise<any> {
    const res = await DeviceMaster.getPreviewInfo();

    if (res == null) {
      console.error('Error when getting working task info');
    }

    return res;
  }

  getTaskInfo(info: any[]): { imageBlob: Blob; taskTime: number } {
    console.log('Loading task info', info);

    const imageBlob = getFirstBlobInArray(info);
    const taskTime = findKeyInObjectArray(info, 'TIME_COST') || findKeyInObjectArray(info, 'time_cost');

    return { imageBlob, taskTime };
  }

  enterWorkingMode = async (task?: { taskImageURL: string; taskTime: number }): Promise<void> => {
    if (!task) {
      const taskInfo = await this.getWorkingTaskInfo();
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
        mode: Mode.WORKING,
        taskImageURL,
        taskTime,
        totalTaskTime,
      });
    } else {
      this.setState({
        mode: Mode.WORKING,
        taskImageURL: task.taskImageURL,
        taskTime: task.taskTime,
        totalTaskTime: task.taskTime,
      });
    }
  };

  exitWorkingMode = (): void => {
    const { fileInfo, mode, previewTask } = this.state;

    console.warn(fileInfo);

    if (previewTask) {
      this.setState({
        mode: mode === Mode.CAMERA ? Mode.CAMERA : Mode.PREVIEW,
        taskImageURL: previewTask.taskImageURL,
        taskTime: previewTask.taskTime,
        totalTaskTime: previewTask.taskTime,
      });
      this.modeBeforeCamera = Mode.PREVIEW;
    } else if (fileInfo) {
      const { imageBlob, taskTime } = this.getTaskInfo(fileInfo);
      const taskImageURL = URL.createObjectURL(imageBlob);

      this.setState({
        mode: mode === Mode.CAMERA ? Mode.CAMERA : Mode.FILE_PREVIEW,
        taskImageURL,
        taskTime,
        totalTaskTime: taskTime,
      });
      this.modeBeforeCamera = Mode.FILE_PREVIEW;
    } else {
      this.setState({
        mode: mode === Mode.CAMERA ? Mode.CAMERA : Mode.FILE,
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
    const { currentPath } = this.state;
    const path = currentPath.join('/');
    let info = fileInfo;

    if (!info) {
      info = await DeviceMaster.fileInfo(path, fileName);
    }

    console.info(info);

    const { imageBlob, taskTime } = this.getTaskInfo(info);
    let taskImageURL = null;

    if (imageBlob) {
      taskImageURL = URL.createObjectURL(imageBlob);
    }

    console.log(info);
    this.setState({
      fileInfo: info,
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
    const name = fileName.replace('.gcode', '.fc');

    try {
      const res = (await DeviceMaster.fileInfo(path, name)) as any;

      if (!res.error || res.error.length === 0) {
        console.log(res.error, res.error.length === 0);

        return true;
      }

      return false;
    } catch {
      return false;
    }
  };

  uploadFile = async (file: File): Promise<void> => {
    const { currentPath } = this.state;
    const path = currentPath.join('/');

    if (!path) {
      return;
    }

    const name = file.name.split(/[\\/]/).at(-1)!.replace(/ /g, '_');
    const fileExist = await this.doesFileExistInDirectory(path, name);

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

      if (!res) {
        return;
      }
    }

    this.setState({ uploadProgress: 0 });

    const reader = new FileReader();

    reader.onload = async () => {
      const fileInfo = file.name.split('.');
      const ext = fileInfo[fileInfo.length - 1];
      let type;
      let isValid = false;

      if (ext === 'fc') {
        type = { type: 'application/fcode' };
        isValid = true;
      } else if (ext === 'gcode') {
        type = { type: 'text/gcode' };
        isValid = true;
      }

      if (isValid) {
        const blob = new Blob([reader.result as ArrayBuffer], type);

        await DeviceMaster.uploadToDirectory(blob, path, name, (progress: IProgress) => {
          const p = Math.floor((progress.step / progress.total) * 100);

          this.setState({ uploadProgress: p });
        });

        this.setState({ uploadProgress: null });
        this.setShouldUpdateFileList(true);
      } else {
        Alert.popUp({
          message: LANG.monitor.extensionNotSupported,
          type: AlertConstants.SHOW_POPUP_INFO,
        });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  showUploadDialog = async (): Promise<void> => {
    const file = (await dialog.getFileFromDialog({
      filters: [{ extensions: ['fc'], name: 'task' }],
    })) as File;

    if (!file) {
      return;
    }

    this.uploadFile(file);
  };

  onDownload = async (): Promise<void> => {
    try {
      const {
        currentPath,
        highlightedItem: { name },
      } = this.state;

      if (!name) return;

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
    }
  };

  onDeleteFile = (): void => {
    const {
      currentPath,
      highlightedItem: { name },
    } = this.state;
    const path = currentPath.join('/');

    if (!name) return;

    Alert.popUp({
      buttonType: AlertConstants.YES_NO,
      message: LANG.monitor.confirmFileDelete,
      onYes: async () => {
        await DeviceMaster.deleteFile(path, name);
        this.setShouldUpdateFileList(true);
      },
      type: AlertConstants.SHOW_POPUP_INFO,
    });
  };

  /**
   * Promark: sends the lens the task was generated for, right before every start. What is on the
   * machine cannot be trusted by then: the task may have been exported long ago, and another tab, a
   * red light preview or the settings dialog can have sent another lens since.
   */
  private applyTaskLens = async (): Promise<void> => {
    if (!this.isPromark) return;

    const applied = await applyLensProfile(DeviceMaster, this.props.device, {
      key: this.state.previewTask?.lensProfileKey,
    });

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

  onPlay = async (forceResend = false, resendIfStale = true): Promise<null | number> => {
    const { device } = this.props;
    const { currentPath, fileInfo, mode, report } = this.state;
    let { totalTaskTime } = this.state;

    this.clearErrorPopup();

    if (report.st_id === IDLE || forceResend) {
      const vc = VersionChecker(device.version);

      console.log(device.version);

      if (vc.meetRequirement('RELOCATE_ORIGIN')) {
        await DeviceMaster.setOriginX(0);
        await DeviceMaster.setOriginY(0);
      }

      if (mode === Mode.PREVIEW || forceResend) {
        const { previewTask } = this.state;
        const { taskBlob, taskTime } = await this.getTaskWithVariableText();

        if (previewTask?.metadata['3D_CURVE_TASK'] === '1' && device.model !== 'fbm2') {
          this.stopReport();

          const res = await doZSpeedLimitTest(device);

          this.startReport();

          if (!res) return null;
        }

        totalTaskTime = taskTime;
        this.setState({ totalTaskTime });
        try {
          await this.applyTaskLens();
          await DeviceMaster.go(
            taskBlob,
            ({ step, total }: IProgress) => {
              this.setState({ uploadProgress: Math.floor((step / total) * 100) });
            },
            totalTaskTime,
            this.getTaskLens(),
          );

          const { advanceBy, autoAdvance, current } = useVariableTextState.getState();

          if (autoAdvance) setVariableTextState({ current: current + advanceBy });

          this.setState({ uploadProgress: null });
          setTimeout(() => promarkButtonHandler.setStatus('listening'), 1000);
        } catch (error) {
          this.setState({ uploadProgress: null });

          const refusal = getBeamGoStartRefusal(this.props.device, error);

          if (refusal) {
            Alert.popUp({ message: refusal, type: AlertConstants.SHOW_POPUP_ERROR });
            promarkButtonHandler.setStatus('listening');

            return null;
          }

          Alert.popUp(
            withErrorReportConsent(
              {
                message: LANG.message.unable_to_start + (error as { error?: string[] }).error?.join('_'),
                type: AlertConstants.SHOW_POPUP_ERROR,
              },
              {
                device: this.props.device,
                errorCode: ['#830', ...((error as { error?: string[] }).error ?? [])].join('_'),
              },
            ),
          );
          promarkButtonHandler.setStatus('listening');

          // nothing started: no PLAY / JobStarted, which the usage tracker counts as a real run
          return null;
        }
      } else if (mode === Mode.FILE_PREVIEW) {
        await DeviceMaster.goFromFile(currentPath.join('/'), fileInfo[0]);
      }
    } else if (MonitorStatus.isAbortedOrCompleted(report)) {
      try {
        await this.applyTaskLens();
        await DeviceMaster.restart(this.getTaskLens());
      } catch (error) {
        // another tab's job is on the machine now: send this panel's own again
        if (resendIfStale && (error as { error?: string[] }).error?.[0] === 'STALE_JOB' && this.state.previewTask) {
          return this.onPlay(true);
        }

        // never rerun on whatever lens happens to be on the machine
        console.error('Failed to rerun the task with its lens', error);
        Alert.popUp({
          message: getBeamGoStartRefusal(this.props.device, error) ?? LANG.message.unable_to_start,
          type: AlertConstants.SHOW_POPUP_ERROR,
        });

        return null;
      }
    } else if (!(await this.resume())) {
      // PAUSED, and still is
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
    DeviceMaster.pause();
  };

  onStop = (): void => {
    DeviceMaster.stop();
  };

  render(): React.JSX.Element {
    const { children, onClose } = this.props;
    const {
      onDeleteFile,
      onDownload,
      onHighlightItem,
      onPause,
      onPlay,
      onSelectFile,
      onSelectFolder,
      onStop,
      setMonitorMode,
      setShouldUpdateFileList,
      showUploadDialog,
      uploadFile,
    } = this;

    return (
      <MonitorContext
        value={{
          onClose,
          ...this.state,
          onDeleteFile,
          onDownload,
          onHighlightItem,
          onPause,
          onPlay,
          onSelectFile,
          onSelectFolder,
          onStop,
          setMonitorMode,
          setShouldUpdateFileList,
          showUploadDialog,
          uploadFile,
        }}
      >
        {children}
      </MonitorContext>
    );
  }
}
