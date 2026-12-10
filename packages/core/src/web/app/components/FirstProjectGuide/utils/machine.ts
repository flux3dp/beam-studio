import type { GuideMachine } from '../types';

/** the top bar's placeholder serial for devices that have none */
const PLACEHOLDER_SERIAL = 'XXXXXXXXXX';

const isRealSerial = (serial?: string): serial is string => !!serial && serial !== PLACEHOLDER_SERIAL;

/**
 * Whether `device` is the physical machine `machine` names: by serial when both have a real one,
 * otherwise by UUID. Never by name, model or address.
 */
export const isSameMachine = (
  machine: GuideMachine | null | undefined,
  device: null | Pick<GuideMachine, 'serial' | 'uuid'> | undefined,
): boolean => {
  if (!machine || !device) return false;

  if (isRealSerial(machine.serial) && isRealSerial(device.serial)) return machine.serial === device.serial;

  return !!machine.uuid && machine.uuid === device.uuid;
};
