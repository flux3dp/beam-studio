import type { IDeviceInfo } from '@core/interfaces/IDevice';

// TODO: List all possible reason for
export enum ConnectionError {
  AUTH_ERROR = 'AUTH_ERROR',
  AUTH_FAILED = 'AUTH_FAILED',
  DISCONNECTED = 'DISCONNECTED',
  NOT_FOUND = 'NOT_FOUND',
  TIMEOUT = 'TIMEOUT',
  UNKNOWN_DEVICE = 'UNKNOWN_DEVICE',
  UPDATE_SERIAL_FAILED = 'UPDATE_SERIAL_FAILED',
}

export interface SelectionResult {
  /** the user cancelled a cancellable connection wait (see DeviceMaster.select) */
  cancelled?: boolean;
  error?: ConnectionError;
  isDeviceChanged?: boolean;
  /** the "link this machine to your account" prompt was shown during this selection */
  linkPromptShown?: boolean;
  success: boolean;
}

/** How long a cancellable connection wait runs before its Cancel button appears */
export const CONNECTION_CANCEL_AFTER_MS = 3000;

/**
 * What the machine picker resolves when the user leaves it through its footer (connection help or Machine Setup):
 * the flow that opened it ends with no machine and the current selection stays as it is
 */
export const DEVICE_PICKER_EXITED = Object.freeze({ exited: true as const });

export type DevicePickerResult = IDeviceInfo | null | typeof DEVICE_PICKER_EXITED;

export const isPickerExited = (result: DevicePickerResult): result is typeof DEVICE_PICKER_EXITED =>
  result === DEVICE_PICKER_EXITED;
