import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { FindDeviceRef, FindResult, MenuEntry } from '../types';

import { getAmbiguousSerials, isSameDevice } from './commandResults';

export type ValidationFailure = 'command' | 'machine';

/**
 * Checks a chosen command again against the menu as it is now and the machines discovered now,
 * right before it runs: it must still be in the menu, enabled with all its ancestors, and its
 * machine must still be the same one (source, uuid, serial). A machine that left, or another one
 * that took its name, fails instead of receiving the command.
 */
export const validateMenuResult = (
  result: FindResult,
  entries: MenuEntry[],
  getLiveDevice: (uuid: string) => IDeviceInfo | null,
): undefined | ValidationFailure => {
  const { activation } = result;

  if (activation.type !== 'menu') return undefined;

  const failure: ValidationFailure = activation.device ? 'machine' : 'command';
  const entry = entries.find(
    (candidate) => candidate.id === activation.id && isSameDevice(candidate.device, activation.device),
  );

  if (!entry) return failure;

  if (entry.disabled) return 'command';

  if (!activation.device) return undefined;

  const expected: FindDeviceRef = activation.device;
  const live = getLiveDevice(expected.uuid);

  if (!live) return 'machine';

  if (expected.source && live.source !== expected.source) return 'machine';

  if (expected.serial && live.serial !== expected.serial) return 'machine';

  // the dispatcher looks machines up by serial first: it must not be able to reach another listing
  if (expected.serial && getAmbiguousSerials(entries).has(expected.serial)) return 'machine';

  return undefined;
};
