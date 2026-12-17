// Swiftray Client Typescript API Client
import { EventEmitter } from 'eventemitter3';
import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import constant, { galvoModels } from '@core/app/actions/beambox/constant';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import alertConstants from '@core/app/constants/alert-constants';
import type { ServiceFailure } from '@core/app/constants/ipcEvents';
import { BackendEvents } from '@core/app/constants/ipcEvents';
import { SWIFTRAY_PORT } from '@core/app/constants/swiftray-constants';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import workareaManager, { ExpansionType } from '@core/app/svgedit/workarea';
import deviceMaster from '@core/helpers/device-master';
import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import isDev from '@core/helpers/is-dev';
import isWeb from '@core/helpers/is-web';
import { booleanConfig, getDefaultConfig } from '@core/helpers/layer/layer-config-helper';
import Logger from '@core/helpers/logger';
import { galvoReconnectNotice, serviceNotice } from '@core/helpers/serviceNotice';
import type { RequirementKey } from '@core/helpers/version-checker';
import versionChecker from '@core/helpers/version-checker';
import communicator from '@core/implementations/communicator';
import type { SwiftrayConvertType, TPromarkFramingOpt } from '@core/interfaces/IControlSocket';
import type { FirmwareType, IDeviceDetailInfo, IDeviceInfo, IReport } from '@core/interfaces/IDevice';
import type { IWrappedSwiftrayTaskFile } from '@core/interfaces/IWrappedFile';
import type { ButtonState, LensWriteResult } from '@core/interfaces/Promark';

interface ErrorObject {
  code: number;
  details?: any;
  message: string;
}

interface DeviceSettings {
  calibrationData: string;
  origin: {
    x: number;
    y: number;
  };
  workingRange: {
    x: number;
    y: number;
  };
}

// SystemInfo
interface SystemInfo {
  availableMemory: number;
  cpuArchitecture: string;
  os: string;
  qtVersion: string;
  swiftrayVersion: string;
  totalMemory: number;
}

// PreferenceSettingsObject
interface PreferenceSettingsObject {
  convertSettings: {
    filletCorners: boolean;
    joinCurves: boolean;
    optimizePaths: boolean;
    simplifyGeometry: boolean;
    unitScaling: number;
  };
}

type TStatus = 'connected' | 'disconnected' | 'init';

export interface SegmentObject {
  angle: number; // rad, cv::minAreaRect of the polygon
  area: number;
  bbox: [number, number, number, number];
  center: [number, number];
  id: number;
  polygon: Array<[number, number]>;
  score: number;
}

export interface SegmentDetectResult {
  error?: ErrorObject;
  height: number;
  objects: SegmentObject[];
  success: boolean;
  timeMs: number;
  width: number;
}

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Same as the ghost connect timeout (control.ts CONNECTION_TIMEOUT); the connecting progress closes at 30 s too */
const CONNECT_TIMEOUT_MS = 30_000;

class SwiftrayClient extends EventEmitter {
  private socket?: WebSocket; // The websocket here is the browser websocket, not wrapped FLUX websocket

  private logger = Logger('swiftray', 100);

  private retryCount = 0;

  private maxRetries = 200;

  private retryDelay = 5000;

  private port = '';

  /** BeamGo: the upload this client sent last, so a start cannot run another tab's */
  private jobId?: number;

  private instanceId = '';

  private status: TStatus = 'init';

  private failure?: ServiceFailure;

  private lastPromark: IDeviceInfo | null = null;

  /** rejecters of the action() calls still waiting for a 'callback', so a close can fail them */
  private pending = new Map<string, (error: Error) => void>();

  public version: string = '1.0.0';

  constructor(private url: string) {
    super();
    this.instanceId = Math.random().toString(36).substr(2, 9);
    this.status = 'init';
    console.log(`Swiftray Client instance ${this.instanceId} created`);
    this.connect();
  }

  public get readyState(): number {
    // Defaults to CLOSED if socket is not initialized
    return this.socket?.readyState ?? WebSocket.CLOSED;
  }

  public checkVersion(key: RequirementKey): boolean {
    const vc = versionChecker(this.version);

    if (!vc.meetRequirement(key)) {
      alertCaller.popUp({
        buttonType: alertConstants.INFO,
        caption: i18n.lang.message.wrong_swiftray_version_title,
        id: 'swiftray-version-warning',
        message: i18n.lang.message.wrong_swiftray_version_message.replace('{version}', this.version),
      });

      return false;
    }

    return true;
  }

  private connect() {
    if (isWeb() && !isDev()) {
      console.warn('Bypassing Swiftray connection in web mode');

      return;
    }

    this.socket = new WebSocket(this.url);
    this.socket.onopen = this.handleOpen.bind(this);
    this.socket.onclose = this.handleClose.bind(this);
    this.socket.onerror = this.handleError.bind(this);
    this.socket.onmessage = this.handleMessage.bind(this);
  }

  private get isManagedLocal(): boolean {
    return !isWeb() && getOS() !== 'Linux' && this.url === `ws://localhost:${SWIFTRAY_PORT}`;
  }

  private showUnavailable() {
    const waiting = this.status === 'init' && !this.failure;
    const phase = this.status === 'init' ? (waiting ? 'starting' : 'startup') : 'interrupted';

    MessageCaller.openMessage({
      content: serviceNotice('Swiftray', phase, this.failure),
      duration: waiting ? 3 : 0,
      key: 'swiftray-error-hint',
      level: waiting ? MessageLevel.INFO : MessageLevel.ERROR,
      onClick: () => MessageCaller.closeMessage('swiftray-error-hint'),
    });
  }

  private async checkStartupFailure() {
    // Give the UI time to mount. An early socket refusal is normal during the daemon's first launch.
    if (!this.isManagedLocal || this.retryCount === 0) return;

    const socket = this.socket;

    try {
      const failure: ServiceFailure | undefined = await communicator.invoke(BackendEvents.GetSwiftrayFailure);

      if (this.socket !== socket || this.readyState === WebSocket.OPEN || !failure || this.failure === failure) return;

      this.failure = failure;
      this.showUnavailable();
    } catch {
      // IPC unavailable. The socket alone cannot diagnose a startup failure.
    }
  }

  private async updateStatus(newStatus: TStatus): Promise<void> {
    if (newStatus === 'disconnected') {
      if (this.status !== 'connected') {
        // The socket opened but dropped again while Promark selection was still pending.
        if (this.status === 'disconnected' && this.retryCount === 0) this.showUnavailable();

        return;
      }

      this.showUnavailable();
      this.emit('disconnected');

      const device = TopBarController.getSelectedDevice();

      this.lastPromark = device && galvoModels.has(device.model) ? device : null;
    } else if (newStatus === 'connected' && this.status === 'disconnected') {
      // Reconnect to Promark. A later disconnect invalidates this attempt.
      const socket = this.socket;
      let device = TopBarController.getSelectedDevice();
      let retry = 8;
      let reconnect = false;

      while (!device && this.lastPromark && retry > 0) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        device = TopBarController.getSelectedDevice();
        retry -= 1;
      }

      if (this.socket !== socket || this.readyState !== WebSocket.OPEN) return;

      if (device && galvoModels.has(device.model)) {
        const resp = await deviceMaster.select(device).catch(() => ({ success: false }));

        if (this.socket !== socket || this.readyState !== WebSocket.OPEN) return;

        reconnect = resp.success;
        console.log('Reconnect to Promark', reconnect);
      }

      const unconfirmed = !reconnect && (device && galvoModels.has(device.model) ? device : this.lastPromark);

      MessageCaller.openMessage({
        content: unconfirmed ? galvoReconnectNotice(unconfirmed.model) : serviceNotice('Swiftray', 'restored'),
        key: 'swiftray-error-hint',
        level: unconfirmed ? MessageLevel.WARNING : MessageLevel.SUCCESS,
      });
      this.emit('reconnected', reconnect);
    }

    this.status = newStatus;
  }

  private async handleOpen() {
    console.log('Connected to Swiftray server 🎉');
    this.failure = undefined;
    MessageCaller.closeMessage('swiftray-error-hint');

    if (this.isManagedLocal) communicator.send(BackendEvents.SwiftrayReady);

    this.updateStatus('connected');
    this.retryCount = 0;

    const resp = await this.getSystemInfo();

    this.version = resp?.info?.swiftrayVersion ?? '1.0.0';

    console.log(`Swiftray version ${this.version}`);
  }

  private handleClose() {
    console.log('Disconnected from Swiftray server');
    // a request in flight would otherwise hang forever, keeping its listeners and payload alive
    this.pending.forEach((reject) => reject(new Error('Swiftray disconnected')));
    this.pending.clear();
    this.updateStatus('disconnected');
    void this.checkStartupFailure();
    this.retry();
  }

  private handleError(error: Error) {
    console.error('Error connecting to Swiftray server:', error, this.retryCount);
  }

  private retry() {
    if (this.retryCount < this.maxRetries) {
      this.retryCount += 1;
      console.log(`Retrying connection (attempt ${this.retryCount})`);
      setTimeout(() => {
        this.connect();
      }, this.retryDelay);
    } else {
      throw new Error('Failed to connect to Swiftray server after maximum retries');
    }
  }

  private handleMessage(event: MessageEvent) {
    const data = JSON.parse(event.data);

    this.emit(data.type, data);

    if (data.type === 'callback') {
      let callbackData: any = data;

      if (callbackData.result?.gcode || callbackData.result?.fcode) {
        callbackData = JSON.parse(event.data);
        callbackData.result.gcode = `gcode, size: ${callbackData.result.gcode?.length}`;
        callbackData.result.fcode = `fcode, size: ${callbackData.result.fcode?.length}`;
      }

      this.logger.append(callbackData);
    }
  }

  public async action<T>(
    path: string,
    action: string,
    params?: any,
    handlers?: Array<{ handler: (data: any) => void; type: string }>,
    /** Reject after this long without a 'callback', for requests Swiftray may never answer while its socket stays open */
    timeout?: number,
  ): Promise<T> {
    const eventListeners: Array<{ listener: (data: any) => void; type: string }> = [];
    const id = Math.random().toString(36).substr(2, 9);
    let timer: NodeJS.Timeout | undefined;

    try {
      return await new Promise<T>((resolve, reject) => {
        const payload = { action, id, params };

        this.pending.set(id, reject);

        if (timeout) timer = setTimeout(() => reject(new Error(`Swiftray ${action} timeout`)), timeout);

        if (this.readyState !== WebSocket.OPEN && action !== 'list') {
          this.showUnavailable();
        }

        const dataString = JSON.stringify({ data: payload, path, type: 'action' });
        const vc = versionChecker(this.version);

        // Add to logger without large data
        if (payload.params?.file) {
          payload.params.file = '[file object]';
        }

        if (payload.params?.stlObjects) {
          payload.params.stlObjects = `[${Object.keys(payload.params.stlObjects).length} stl objects]`;
        }

        if (payload.params?.pointCloudObjects) {
          payload.params.pointCloudObjects = `[${Object.keys(payload.params.pointCloudObjects).length} point-cloud objects]`;
        }

        if (payload.params?.image) {
          payload.params.image = `[image, ${payload.params.image.length} chars]`;
        }

        this.logger.append(payload);

        if (this.socket?.readyState !== WebSocket.OPEN) {
          // nothing will ever answer; fail now instead of waiting for a 'callback' that cannot come
          reject(new Error('Swiftray disconnected'));

          return;
        }

        if (dataString.length < 4096 || !vc.meetRequirement('SWIFTRAY_SUPPORT_BINARY')) {
          this.socket.send(dataString);
        } else {
          // Change to binary string to avoid non-utf8 characters due to frame size limit
          this.socket.send(Buffer.from(dataString));
        }

        const callback = (data: any) => {
          if (data.id === id) {
            // console.log("SR Client Callback", data);
            resolve(data.result);
          }
        };

        handlers?.forEach(({ handler, type }) => {
          const listener = (data: any) => {
            if (data.id === id) {
              handler(data.result);
            }
          };

          eventListeners.push({ listener, type });
          this.addListener(type, listener);
        });
        eventListeners.push({ listener: callback, type: 'callback' });
        this.addListener('callback', callback);
      });
    } finally {
      clearTimeout(timer);
      this.pending.delete(id);
      eventListeners.forEach(({ listener, type }) => {
        this.removeListener(type, listener);
      });
    }
  }

  // Parser API
  /**
   * MobileSAM "segment everything" on the given image (Swiftray >= 1.4.11, path /segment).
   * Coordinates in the reply are pixels of `blob`.
   */
  public async detectContours(
    blob: Blob,
    opts: { grid?: [number, number]; maxObjects?: number; onProgress?: (done: number, total: number) => void } = {},
  ): Promise<SegmentDetectResult> {
    const image = await blobToBase64(blob);
    const handlers = opts.onProgress
      ? [
          {
            handler: ({ done, total }: { done: number; total: number }) => opts.onProgress!(done, total),
            type: 'progress',
          },
        ]
      : undefined;
    const res = await this.action<SegmentDetectResult>(
      '/segment',
      'detect',
      { grid: opts.grid, image, maxObjects: opts.maxObjects },
      handlers,
    );

    if (!res.success) throw new Error(res.error?.message ?? 'Contour detection failed');

    return res;
  }

  public async loadSVG(
    file: IWrappedSwiftrayTaskFile,
    eventListeners: {
      onError: (message: string) => void;
      onFinished: () => void;
      onProgressing: (progress) => void;
    },
    loadOptions: {
      model: string;
      rotaryMode: boolean;
    },
  ): Promise<{
    error?: ErrorObject;
    /** Inner engraving: BSPC payloads swiftray could not parse */
    failedPointCloudObjects?: Array<{ error: string; id: string }>;
    /** Inner engraving: meshes swiftray could not parse */
    failedStlObjects?: Array<{ error: string; id: string }>;
    /** Inner engraving: number of BSPC point clouds swiftray accepted */
    loadedPointCloudObjects?: number;
    /** Inner engraving: number of meshes swiftray accepted */
    loadedStlObjects?: number;
    success: boolean;
  }> {
    const defaultConfig: any = getDefaultConfig();

    booleanConfig.forEach((key) => delete defaultConfig[key]);

    // swiftray reads 3D binaries from the top level of params, not from inside file
    // (the SWIFTRAY_SUPPORT_STL check happens up in handleExportAlerts, before the payload is built)
    const { pointCloudObjects, stlObjects, ...taskFile } = file;

    const uploadRes = await this.action<{
      error?: ErrorObject;
      failedPointCloudObjects?: Array<{ error: string; id: string }>;
      failedStlObjects?: Array<{ error: string; id: string }>;
      loadedPointCloudObjects?: number;
      loadedStlObjects?: number;
      success: boolean;
    }>('/parser', 'loadSVG', {
      defaultConfig,
      file: taskFile,
      model: loadOptions.model,
      rotaryMode: loadOptions.rotaryMode,
      ...(pointCloudObjects ? { pointCloudObjects } : {}),
      ...(stlObjects ? { stlObjects } : {}),
    });

    if (uploadRes.failedStlObjects?.length) {
      console.error('Failed to load STL objects', uploadRes.failedStlObjects);
    }

    if (uploadRes.failedPointCloudObjects?.length) {
      console.error('Failed to load point-cloud objects', uploadRes.failedPointCloudObjects);
    }

    if (!uploadRes.success) {
      eventListeners.onError(uploadRes.error?.message ?? 'Unknown error');
    } else if (uploadRes.failedStlObjects?.length || uploadRes.failedPointCloudObjects?.length) {
      // Swiftray skips an object it could not read and still reports success, which would send a
      // job missing something that is on the canvas. The ids mean nothing to the user, so the
      // alert only says that it happened; the details are in the console above.
      eventListeners.onError(i18n.lang.inner_engraving.objects_failed_to_load);
    }

    return uploadRes;
  }

  public async convert(
    type: SwiftrayConvertType,
    eventListeners: {
      onError: (message: string) => void;
      onFinished: (taskBlob: Blob, timeCost: number, metadata: Record<string, string>) => void;
      onProgressing: (progress: { message: string; percentage: number }) => void;
    },
    convertOptions: {
      enableAutoFocus?: boolean;
      enableDiode?: boolean;
      isPromark: boolean;
      model: WorkAreaModel;
      paddingAccel?: number;
      shouldMockFastGradient?: boolean;
      shouldUseFastGradient?: boolean;
      travelSpeed?: number;
      useActualWorkarea?: boolean;
      /** The size to convert for, in mm, instead of the one the document gives `model` (e.g. a Promark lens being calibrated) */
      workarea?: { height: number; width: number };
    },
  ): Promise<{
    error?: ErrorObject;
    estimatedTime?: number;
    success: boolean;
  }> {
    let height: number;
    let width: number;

    const { workarea: workareaOverride, ...options } = convertOptions;
    const workarea = getWorkarea(options.model);
    const deviceHeight = workarea.displayHeight || workarea.height;

    if (workareaOverride) {
      ({ height, width } = workareaOverride);
    } else if (options.useActualWorkarea) {
      width = workareaManager.width / constant.dpmm;
      height =
        workareaManager.expansionType === ExpansionType.PASS_THROUGH
          ? deviceHeight
          : workareaManager.taskHeight / constant.dpmm;
    } else {
      height = deviceHeight;
      width = workarea.width;
    }

    const vc = versionChecker(this.version);

    let fullCode = '';
    const convertResult = await this.action<{
      error?: ErrorObject;
      estimatedTime?: number;
      fcode?: string;
      fileName?: string;
      gcode?: string;
      metadata?: Record<string, string>;
      success: boolean;
      timeCost?: number;
    }>(
      '/parser',
      'convert',
      {
        type: type === 'preview' && !vc.meetRequirement('SWIFTRAY_CONVERT_PREVIEW') ? 'fcode' : type,
        workarea: {
          height,
          width,
        },
        ...options,
      },
      [
        { handler: eventListeners.onProgressing, type: 'progress' },
        {
          handler: (data: { chunk: string }) => {
            fullCode += data.chunk;
          },
          type: 'chunk',
        },
      ],
    );

    if (fullCode) {
      this.logger.append(`convert fcode chunk size: ${fullCode.length}`);
    }

    if (convertResult.success) {
      // Plain GCode gets its time from a separate preview. A missing estimate there is a failure.
      const { timeCost } = convertResult;

      if (
        (type === 'preview' || type === 'fcode') &&
        (timeCost == null || !Number.isFinite(timeCost) || timeCost < 0)
      ) {
        const error = { code: 0, message: 'Invalid task time' };

        eventListeners.onError(error.message);

        return { error, success: false };
      }

      // Preview only returns timing. Blob([undefined]) would otherwise look like a real GCode job.
      if (type !== 'preview' && !(type === 'fcode' ? fullCode || convertResult.fcode : convertResult.gcode)) {
        const error = { code: 0, message: 'Missing task data' };

        eventListeners.onError(error.message);

        return { error, success: false };
      }

      const taskBlob = new Blob(
        [
          type === 'fcode'
            ? Buffer.from(fullCode.length ? fullCode : convertResult.fcode!, 'base64')
            : (convertResult.gcode ?? ''),
        ],
        { type: 'text/plain' },
      );

      eventListeners.onFinished(taskBlob, timeCost ?? 0, convertResult.metadata ?? {});
    } else {
      eventListeners.onError(convertResult.error?.message ?? 'Unknown error');
    }

    return {
      error: convertResult.error,
      success: convertResult.success,
    };
  }

  public async interruptCalculation(): Promise<{ error?: ErrorObject; success: boolean }> {
    return this.action('/parser', 'interrupt');
  }

  public async loadSettings(data: PreferenceSettingsObject): Promise<{ error?: ErrorObject; success: boolean }> {
    return this.action('/parser', 'loadSettings', data);
  }

  // System API
  public async getSystemInfo(): Promise<{
    error?: ErrorObject;
    info?: SystemInfo;
    success: boolean;
  }> {
    return this.action('/ws/sr/system', 'getInfo');
  }

  // Device API
  public async listDevices(): Promise<{
    devices?: IDeviceInfo[];
    error?: ErrorObject;
    success: boolean;
  }> {
    return this.action('/devices', 'list');
  }

  public async connectDevice(port: string): Promise<{ error?: ErrorObject; success: boolean }> {
    this.port = port;

    return this.action(`/devices/${port}`, 'connect', undefined, undefined, CONNECT_TIMEOUT_MS);
  }

  /** Share the socket, pending callbacks and reconnect state; keep each control's device route. */
  public forDevice(port: string): SwiftrayClient {
    const client: SwiftrayClient = Object.create(this);

    client.port = port;
    client.action = this.action.bind(this);

    return client;
  }

  private async deviceCommand<T>(command: string, params?: unknown): Promise<T> {
    const result = await this.action<T & { error?: string; success?: boolean }>(
      `/devices/${this.port}`,
      command,
      params,
    );

    if (this.port.startsWith('beamgo/') && result.success === false) {
      const error = result.error ?? 'COMMAND_FAILED';

      throw Object.assign(new Error(error), { error: error.split(',') });
    }

    return result;
  }

  /**
   * `lens`: applied by Swiftray in the same request, right before the job starts; `scanahead` and
   * `correction` are the params of setScanaheadParams and setCorrection. With it, the answer is
   * `success: false` (error JOB_RUNNING / LENS_REJECTED / START_FAILED) when nothing was started. A
   * Swiftray that does not know the field ignores it and starts as usual.
   */
  public async startTask(
    taskTime?: number,
    lens?: { correction: Record<string, number | string>; scanahead: Record<string, number> },
  ): Promise<{ error?: ErrorObject | string; success: boolean }> {
    return this.deviceCommand('start', { jobId: this.jobId, lens, taskTime });
  }

  public async pauseTask(): Promise<{ error?: ErrorObject; success: boolean }> {
    return this.deviceCommand('pause');
  }

  public async resumeTask(): Promise<{ error?: ErrorObject; success: boolean }> {
    return this.deviceCommand('resume');
  }

  public async stopTask(): Promise<{ error?: ErrorObject; success: boolean }> {
    return this.deviceCommand('stop');
  }

  public async getDeviceParam<T = number>(name: string): Promise<{ status: string; value: T }> {
    return this.action(`/devices/${this.port}`, 'getParam', { name });
  }

  public async setDeviceParam(name: string, value: number | string): Promise<void> {
    return this.action(`/devices/${this.port}`, 'setParam', { name, value });
  }

  /** Refused, with `success: false`, while a job is starting or a laser job is running. */
  public async setScanaheadParams(params: Record<string, number>): Promise<LensWriteResult> {
    return this.action(`/devices/${this.port}`, 'setScanaheadParams', params);
  }

  /** Refused, with `success: false`, while a job is starting or a laser job is running. */
  public async setDeviceCorrection(data: Record<string, number | string>): Promise<LensWriteResult> {
    return this.action(`/devices/${this.port}`, 'setCorrection', data);
  }

  public async getDeviceSettings(): Promise<{
    error?: ErrorObject;
    settings?: DeviceSettings;
    success: boolean;
  }> {
    return this.action(`/devices/${this.port}`, 'getSettings');
  }

  public async updateDeviceSettings(settings: DeviceSettings): Promise<{
    error?: ErrorObject;
    success: boolean;
  }> {
    return this.action(`/devices/${this.port}`, 'updateSettings', settings);
  }

  public async deleteDeviceSettings(name: string): Promise<{ error?: ErrorObject; success: boolean }> {
    return this.action(`/devices/${this.port}`, 'deleteSettings', { name });
  }

  public async updateFirmware(blob: Blob, type: FirmwareType): Promise<{ error?: ErrorObject; success: boolean }> {
    const command = match(type)
      .with('firmware', () => 'updateFirmware')
      .with('headboard', () => 'updateHeadboard')
      .with('mainboard', () => 'updateMainboard')
      .exhaustive();

    return this.action(`/devices/${this.port}`, command, blob);
  }

  public async endMode(): Promise<{ error?: ErrorObject; success: boolean }> {
    return this.action(`/devices/${this.port}`, 'endMode');
  }

  public async switchMode(mode: string): Promise<{ error?: ErrorObject; success: boolean }> {
    return this.action(`/devices/${this.port}`, 'switchMode', mode);
  }

  public async quitTask(): Promise<{ error?: ErrorObject; success: boolean }> {
    return this.deviceCommand('quit');
  }

  public async downloadLog(logName: string, port = this.port, timeout?: number): Promise<Blob> {
    return this.action('/devices/' + port, 'downloadLog', logName, undefined, timeout);
  }

  public async downloadFile(fileNameWithPath: string): Promise<Blob> {
    return this.action(`/devices/${this.port}`, 'downloadFile', fileNameWithPath);
  }

  public async close(): Promise<void> {
    console.error('Someone trying to close the Swiftray client');
    console.trace();
    this.socket?.close();
  }

  public async deviceInfo(): Promise<IDeviceDetailInfo> {
    return this.action(`/devices/${this.port}`, 'info');
  }

  public async getPreview(): Promise<Blob> {
    return this.action(`/devices/${this.port}`, 'getPreview');
  }

  /** `lens`: as in `startTask`, applied in the request that starts the red light run. */
  public async startFraming(
    opt?: TPromarkFramingOpt,
    lens?: { correction: Record<string, number | string>; scanahead: Record<string, number> },
  ): Promise<{ error?: string; success: boolean }> {
    const { width } = getWorkarea(this.port.startsWith('beamgo/') ? 'fbg1' : 'fpm1');

    return this.deviceCommand('startFraming', { ...opt, lens, width });
  }

  public async stopFraming(): Promise<void> {
    return this.deviceCommand('stopFraming');
  }

  public async kick(): Promise<void> {
    return this.action(`/devices/${this.port}`, 'kick');
  }

  public async upload(data: Blob, path?: string): Promise<void> {
    const checkDoor = useDocumentStore.getState()['promark-safety-door'];

    if (this.port.startsWith('beamgo/')) {
      const result = await this.action<{ error?: string; jobId?: number; success: boolean }>(
        `/devices/${this.port}`,
        'upload',
        { data: await data.text(), path },
      );

      if (!result.success) throw new Error(result.error ?? 'UPLOAD_FAILED');

      this.jobId = result.jobId;

      return;
    }

    try {
      const text = await data.text();

      return await this.action(`/devices/${this.port}`, 'upload', { checkDoor, data: text, path });
    } catch {
      return this.action(`/devices/${this.port}`, 'upload', { checkDoor, data, path });
    }
  }

  public async sendGCode(command: string): Promise<void> {
    return this.action(`/devices/${this.port}`, 'sendGCode', command);
  }

  public async getDeviceStatus(): Promise<IReport> {
    const result = await this.action<IReport & { success?: boolean }>(`/devices/${this.port}`, 'getStatus');

    if (this.port.startsWith('beamgo/') && result.success === false) {
      return { ...result, disconnection: 1, st_id: 128 };
    }

    return result;
  }

  public async home(): Promise<void> {
    return this.action(`/devices/${this.port}`, 'home');
  }

  public async checkButton(): Promise<ButtonState> {
    return this.action<ButtonState>(`/devices/${this.port}`, 'checkButton');
  }
}

const checkSwiftray = async (): Promise<boolean> => {
  const res = !isWeb() && getOS() !== 'Linux';

  if (!res) {
    return false;
  }

  return Boolean(await communicator.invoke(BackendEvents.CheckSwiftray));
};
let hasSwiftray = false;

checkSwiftray()
  .then((val) => {
    hasSwiftray = val;
  })
  .catch((err) => {
    console.error('Failed to check Swiftray availability:', err);
  });

const swiftrayHost = localStorage.getItem('swiftrayHost') || 'localhost';
const swiftrayClient = new SwiftrayClient(`ws://${swiftrayHost}:${SWIFTRAY_PORT}`);

const getDeviceClient = async (port: string): Promise<SwiftrayClient> => {
  console.log(`Connecting to device on port ${port}`);

  // TODO:SWIFTRAY - Open a new instance of Swiftray, and use different port number
  // const sc = new SwiftrayClient(`ws://localhost:${SWIFTRAY_PORT}/`);
  const result = await swiftrayClient.connectDevice(port);

  if (result.success === false) {
    throw new Error(typeof result.error === 'string' ? result.error : (result.error?.message ?? 'CONNECT_FAILED'));
  }

  return swiftrayClient.forDevice(port);
};

export {
  getDeviceClient,
  hasSwiftray,
  swiftrayClient, // default connection to Swiftray server
  SwiftrayClient,
};
