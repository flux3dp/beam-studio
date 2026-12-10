import deviceConstants from '@core/app/constants/device-constants';
import type { ILang } from '@core/interfaces/ILang';

export type MachineStatusColor = 'blue' | 'green' | 'grey' | 'orange' | 'red';

/** Colour class for a machine status code; anything unknown or missing is grey */
export const getMachineStatusColor = (stId: number | string | undefined): MachineStatusColor =>
  (deviceConstants.statusColor[stId as keyof typeof deviceConstants.statusColor] as MachineStatusColor) || 'grey';

/**
 * Text for a machine status code: the machine_status name when there is one, otherwise the existing device.* name for
 * the few codes machine_status does not list, otherwise "Unknown"
 */
export const getMachineStatusText = (stId: number | string | undefined, lang: ILang): string => {
  const { device, machine_status: status } = lang;
  const text = status[stId as keyof typeof status];

  if (text) return text;

  const fallback: Record<number, string> = {
    [deviceConstants.status.ABORTING]: device.aborting,
    [deviceConstants.status.RECONNECTING]: device.reconnecting,
    [deviceConstants.status.TASK_REDLIGHT]: device.occupied,
    [deviceConstants.status.TOOLHEAD_CHANGE]: device.toolhead_change,
  };

  return fallback[Number(stId)] || status.UNKNOWN;
};
