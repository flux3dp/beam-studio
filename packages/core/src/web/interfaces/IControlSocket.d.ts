import type { EventEmitter } from 'eventemitter3';

import type { PromarkLaserSource } from '@core/app/constants/promark-constants';
import type { RotaryInfo } from '@core/helpers/addOn/rotary';
import type { SwiftrayClient } from '@core/helpers/api/swiftray-client';

import type { RawChipSettings } from './Cartridge';
import type { FisheyeCameraParameters, RotationParameters3D } from './FisheyePreview';
import type { FirmwareType, IDeviceDetailInfo, IDeviceInfoFlux, IReport } from './IDevice';
import type { ButtonState, Field, JobLens, LensCorrection, LensWriteResult } from './Promark';
import type { WrappedWebSocket } from './WebSocket';

export type Mode = '' | 'cartridge_io' | 'control_task' | 'raw' | 'red_laser_measure' | 'z_speed_limit_test';

/** Laser routing on a galvo machine. `default_mode` parks the galvo and cuts with the gantry. */
export type GalvoLaserMode = 'default_mode' | 'galvo_mode' | 'mopa_mode';

interface IControlSocket extends EventEmitter {
  abort(): Promise<unknown>;
  addTask<T>(taskFunction: (...args) => T, ...args: unknown[]): Promise<T>;
  cartridgeIOJsonRpcReq?: (
    method: string,
    params: unknown,
  ) => Promise<{ data: { result: { hash: string; sign: string } }; status: string }>;
  checkButton: () => Promise<ButtonState>;
  checkTaskAlive?: () => Promise<boolean>;
  connect(): Promise<void>;
  connection: null | SwiftrayClient | WrappedWebSocket;
  controlTaskMainboard(gcode: string): Promise<string>;
  deleteDeviceSetting(name: string): Promise<unknown>;
  deleteFile(fileNameWithPath: string): Promise<unknown>;
  deviceDetailInfo(): Promise<IDeviceDetailInfo>;
  deviceInfoFlux: () => Promise<IDeviceInfoFlux>;
  downloadFile(fileNameWithPath: string): Promise<[string, Blob]>;
  downloadLog(logName: string, idleTimeout?: number): Promise<Array<Blob | string>>;
  endSubTask(): Promise<void>;
  enterRawMode(): Promise<unknown>;
  enterSubTask(mode: Mode, timeout?: number): Promise<void>;
  fetchAutoLevelingData?: (dataType: 'bottom_cover' | 'hexa_platform' | 'offset') => Promise<{ [key: string]: number }>;
  fetchCameraCalibrateImage?: (name?: string) => Promise<Blob>;
  fetchFisheye3DRotation?: () => Promise<RotationParameters3D>;
  fetchFisheyeParams?: () => Promise<FisheyeCameraParameters>;
  fileInfo(path: string, fileName: string): Promise<unknown[]>;
  galvoExec(payload: unknown): Promise<string>;
  galvoStop(): Promise<string>;
  getCartridgeChipData?: () => Promise<{ data: { result: RawChipSettings }; status: string }>;
  getControlTaskResult(): Promise<string>;
  getDeviceSetting(name: string): Promise<{ status: string; value: string }>;
  getDoorOpen(): Promise<{ value: string }>;
  getFan(): Promise<{ value: number }>;
  getLaserPower(): Promise<{ value: number }>;
  getLaserSpeed(): Promise<{ value: number }>;
  getMode(): Mode;
  getPreview(): Promise<unknown[]>;
  isConnected: boolean;
  isLineCheckMode: boolean;
  kick(): Promise<unknown>;
  killSelf(): Promise<null>;
  lineNumber: number;
  ls(path: string): Promise<{ directories: string[]; error?: string; files: string[] }>;
  lsusb(): Promise<{ usbs: string[] }>;
  measureZ?: (args?: {
    F?: number;
    X?: number;
    Y?: number;
  }) => Promise<{ height: number; xOffset?: number; yOffset?: number }>;
  pause(): Promise<unknown>;
  quit(): Promise<unknown>;
  quitTask(): Promise<unknown>;
  rawAutoFocus(timeout?: number): Promise<void>;
  rawEndLineCheckMode(): Promise<void>;
  rawGcode(command: string): Promise<string>;
  rawGetDoorOpen: () => Promise<{
    backCover: number;
    bottomCover: number;
    interlock: number;
    remoteInterlock: number;
  }>;
  rawGetLastPos: () => Promise<{ a: number; x: number; y: number; z: number }>;
  rawGetProbePos: () => Promise<{ a: number; didAf: boolean; x: number; y: number; z: number }>;
  rawGetStatePos: () => Promise<{ a: number; x: number; y: number; z: number }>;
  rawHome(args: { cameraMode?: boolean; zAxis?: boolean }): Promise<void>;
  rawLooseMotor(fcodeVersion?: number): Promise<string>;
  rawLooseMotorOld: () => Promise<string>;
  rawMeasureHeight: (baseZ: number | undefined, timeout?: number) => Promise<number>;
  rawMove(args: { f?: number; s?: number; x?: number; y?: number; z?: number }): Promise<unknown>;
  rawMoveZRel(z: number): Promise<unknown>;
  rawMoveZRelToLastHome(z: number): Promise<unknown>;
  rawSet24V(on: boolean): Promise<unknown>;
  rawSetAirPump(on: boolean, fcodeVersion?: number): Promise<unknown>;
  rawSetFan(on: boolean, fcodeVersion?: number): Promise<unknown>;
  /** `dynamic` sends M4 (laser mode: power follows speed, off when stopped) instead of M3. */
  rawSetLaser(args: { dynamic?: boolean; on: boolean; s?: number }): Promise<unknown>;
  rawSetOrigin: (fcodeVersion?: number) => Promise<string>;
  rawSetRedLight(on: boolean): Promise<unknown>;
  rawSetRotary(on: boolean, fcodeVersion?: number): Promise<unknown>;
  rawSetWaterPump(on: boolean, fcodeVersion?: number): Promise<unknown>;
  rawStartLineCheckMode(): Promise<void>;
  rawUnlock(): Promise<string | void>;
  removeCommandListeners(): void;
  report(): Promise<{ device_status: IReport }>;
  /** `lens`: Promark only, see `start` */
  restart(lens?: JobLens & { laserSource: PromarkLaserSource }): Promise<unknown>;
  resume(): Promise<unknown>;
  select(path: string[], fileName: string): Promise<{ status: string }>;
  setDeviceSetting(name: string, value: string): Promise<unknown>;
  setFan(fanSpeed: number): Promise<unknown>;
  setFanTemp(fanSpeed: number): Promise<unknown>;
  setField(worksize: number, fieldData: Field): Promise<LensWriteResult>;
  setGalvoLaserMode(mode: GalvoLaserMode): Promise<string>;
  setLaserPower(power: number): Promise<unknown>;
  setLaserPowerTemp(power: number): Promise<unknown>;
  setLaserSpeed(speed: number): Promise<unknown>;
  setLaserSpeedTemp(speed: number): Promise<unknown>;
  setLensCorrection(x: LensCorrection, y: LensCorrection, laserSource: PromarkLaserSource): Promise<LensWriteResult>;
  setOriginX(x: number): Promise<unknown>;
  setOriginY(y: number): Promise<unknown>;
  setProgressListener(listener: (...args: unknown[]) => void): void;
  /**
   * `lens`: Promark only. Applied by Swiftray in the same request as the start; the answer has
   * `success: false` when it could not be applied or the job could not start.
   */
  start(taskTime?: number, lens?: JobLens & { laserSource: PromarkLaserSource }): Promise<unknown>;
  start(): Promise<unknown>;
  stopControlTask(): Promise<string>;
  takeReferenceZ?: (args?: { F?: number; H?: number; X?: number; Y?: number }) => Promise<number>;
  updateFirmware(file: File, type: FirmwareType): Promise<unknown>;
  updateFisheye3DRotation?: (data: RotationParameters3D) => Promise<{ status: string }>;
  upload(data: any, path?: string, fileName?: string): Promise<void>;
  uploadFisheyeParams?: (data: string) => Promise<{ status: string }>;
  useRawWaitOKResponse(command: string, timeout?: number): Promise<string>;
  zSpeedLimitTestSetSpeed(speed: number): Promise<boolean>;
  zSpeedLimitTestStart(): Promise<boolean>;
}

export default IControlSocket;

// Swiftray
export type TPromarkFramingOpt =
  | {
      // Bounding box
      points: Array<[number, number]>;
      rotaryInfo: null | RotaryInfo;
    }
  | {
      // Contour
      taskCode: string;
    };
export type SwiftrayConvertType = 'contour' | 'fcode' | 'gcode' | 'hull' | 'preview';
