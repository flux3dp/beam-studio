import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { workareaConstants, workAreaSet } from '@core/app/constants/workarea-constants';

import type { GuideMachine } from '../types';

/** A model the app knows; anything else keeps its name only and is never read as a beamo */
export const isKnownModel = (model: string | undefined): model is WorkAreaModel =>
  !!model && (workAreaSet as ReadonlySet<string>).has(model);

/** The model's work-area label, or null for a model the app does not know (no `getWorkarea` fallback) */
export const modelLabelOf = (model: string | undefined): null | string =>
  isKnownModel(model) ? workareaConstants[model].label : null;

/** the top bar's placeholder serial for devices that have none */
const PLACEHOLDER_SERIAL = 'XXXXXXXXXX';

const isRealSerial = (serial?: string): serial is string => !!serial && serial !== PLACEHOLDER_SERIAL;

/**
 * Whether `device` is the physical machine `machine` names: by serial when both have a real one,
 * otherwise by UUID. Never by name, model or address.
 */
export const isSameMachine = (
  machine: null | Pick<GuideMachine, 'serial' | 'uuid'> | undefined,
  device: null | Pick<GuideMachine, 'serial' | 'uuid'> | undefined,
): boolean => {
  if (!machine || !device) return false;

  if (isRealSerial(machine.serial) && isRealSerial(device.serial)) return machine.serial === device.serial;

  return !!machine.uuid && machine.uuid === device.uuid;
};
