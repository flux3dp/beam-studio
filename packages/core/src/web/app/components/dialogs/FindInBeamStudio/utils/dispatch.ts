import { MenuEvents } from '@core/app/constants/ipcEvents';
import { discoverManager } from '@core/helpers/api/discover';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import i18n from '@core/helpers/i18n';

import { useFindMenuSnapshotStore } from '../menuSnapshotStore';
import type { FindResult, MenuEntry } from '../types';

import { getWebMenuEntries } from './menuEntries';
import type { ValidationFailure } from './validate';
import { validateMenuResult } from './validate';

/** The web menu as it is right now. */
export const getCurrentWebEntries = (): MenuEntry[] =>
  getWebMenuEntries(useFindMenuSnapshotStore.getState().nodes ?? [], i18n.lang);

export const validateNow = (result: FindResult, entries: MenuEntry[]): undefined | ValidationFailure =>
  validateMenuResult(result, entries, (uuid) => discoverManager.getLatestDeviceInfo(uuid));

/**
 * Runs a chosen menu command through the web menu's own route (the top-bar-menu emitter that
 * AbstractMenu listens to), with the same payload a click in the menu sends, after checking it again.
 */
export const runWebMenuCommand = (result: FindResult): undefined | ValidationFailure => {
  const { activation } = result;

  if (activation.type !== 'menu') return undefined;

  const failure = validateNow(result, getCurrentWebEntries());

  if (failure) return failure;

  const { device, id } = activation;

  eventEmitterFactory.createEventEmitter('top-bar-menu').emit(MenuEvents.MenuClick, null, {
    id,
    machineName: device?.name,
    serial: device?.serial,
    uuid: device?.uuid,
  });

  return undefined;
};
