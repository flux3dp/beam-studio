import DeviceErrorHandler from '@core/helpers/device-error-handler';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

/**
 * BeamGo refuses to start a job or framing for reasons the user fixes at the machine (field size,
 * door, tilt). Those are not bugs to report: returns the translated reason, or null for anything else.
 */
export const getBeamGoStartRefusal = (device: Pick<IDeviceInfo, 'model'>, error: unknown): null | string => {
  if (device.model !== 'fbg1') return null;

  const code = (error as null | { error?: unknown })?.error;

  if (!Array.isArray(code) || !['FIELD_MISMATCH', 'HARDWARE_ERROR'].includes(code[0])) return null;

  return DeviceErrorHandler.translate(code as string[]);
};
