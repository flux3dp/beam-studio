import { getDeviceIdentityParts } from '@core/helpers/device/deviceIdentity';
import type { ILang } from '@core/interfaces/ILang';

import { DIRECT_EXECUTION_IDS, HELP_CENTER_ID, MENU_ALIASES } from '../constants';
import type { FindDeviceRef, FindResult, MenuEntry } from '../types';

import { getEnglishLabel } from './englishLabels';

export const getDeviceKey = (device?: FindDeviceRef): string => (device ? `${device.source ?? ''}:${device.uuid}` : '');

export const isSameDevice = (a?: FindDeviceRef, b?: FindDeviceRef): boolean =>
  !a || !b
    ? !a && !b
    : a.uuid === b.uuid && (a.source ?? '') === (b.source ?? '') && (a.serial ?? '') === (b.serial ?? '');

/**
 * Machines whose serial is listed under more than one source or uuid (the same machine over USB and
 * Wi-Fi, for instance). The ordinary menu dispatcher looks a machine up by serial first, so it could
 * reach the other listing: such results only show where the command is.
 */
export const getAmbiguousSerials = (entries: MenuEntry[]): Set<string> => {
  const keysBySerial = new Map<string, Set<string>>();

  for (const { device } of entries) {
    if (!device?.serial) continue;

    const keys = keysBySerial.get(device.serial) ?? new Set<string>();

    keys.add(getDeviceKey(device));
    keysBySerial.set(device.serial, keys);
  }

  return new Set([...keysBySerial].filter(([, keys]) => keys.size > 1).map(([serial]) => serial));
};

export const getDeviceIdentity = (device: FindDeviceRef, lang: ILang): string => {
  const { address, model } = getDeviceIdentityParts({ ipaddr: device.ipaddr ?? '', model: device.model! }, lang);

  return [model, address].filter(Boolean).join(' · ');
};

interface CommandResultOptions {
  isOnline: boolean;
  lang: ILang;
}

/** Menu entries as rows: what they do, where they are, and whether they can run from here. */
export const getCommandResults = (entries: MenuEntry[], { isOnline, lang }: CommandResultOptions): FindResult[] => {
  const t = lang.find_in_beam_studio;
  const ambiguousSerials = getAmbiguousSerials(entries);
  const seen = new Set<string>();
  const results: FindResult[] = [];

  for (const entry of entries) {
    const resultId = `command:${entry.id}:${getDeviceKey(entry.device)}`;

    // the same command reachable twice (an example file in two submenus) is one result
    if (seen.has(resultId)) continue;

    seen.add(resultId);

    const isAmbiguous = Boolean(entry.device?.serial && ambiguousSerials.has(entry.device.serial));
    const isRunnable = DIRECT_EXECUTION_IDS.has(entry.id) && !isAmbiguous;
    // web menus carry the link; the desktop Help Center item opens it from the main process
    const isExternal = isRunnable && (Boolean(entry.url) || entry.id === HELP_CENTER_ID);
    const isOffline = isExternal && !isOnline;
    const enLabel = getEnglishLabel(lang, entry.label);
    const enPath = entry.path.map((segment) => getEnglishLabel(lang, segment) ?? '');

    results.push({
      activation: !isRunnable
        ? { type: 'location' }
        : entry.url
          ? { type: 'external', url: entry.url }
          : { device: entry.device, id: entry.id, token: entry.token, type: 'menu' },
      aliases: MENU_ALIASES[entry.id] ?? [],
      checked: entry.checked,
      device: entry.device,
      deviceIdentity: entry.device ? getDeviceIdentity(entry.device, lang) : undefined,
      disabled: entry.disabled || isOffline,
      enLabel: enLabel !== entry.label ? enLabel : undefined,
      enPath: enPath.some(Boolean) ? enPath : undefined,
      external: isExternal,
      id: resultId,
      kind: !isRunnable ? 'location' : entry.id === HELP_CENTER_ID ? 'help-center' : 'command',
      label: entry.label,
      order: entry.order,
      path: entry.path,
      reason: entry.disabled ? (entry.reason ?? t.unavailable_in_view) : isOffline ? t.needs_internet : undefined,
      selected: entry.selected,
      shortcut: entry.shortcut,
    });
  }

  // two machines with the same name, model and address: tell them apart by serial
  const byText = new Map<string, FindResult[]>();

  for (const result of results) {
    if (!result.device) continue;

    const key = [result.label, ...result.path, result.deviceIdentity].join('\u0000');

    byText.set(key, [...(byText.get(key) ?? []), result]);
  }

  for (const group of byText.values()) {
    if (group.length < 2) continue;

    for (const result of group) {
      if (result.device?.serial) {
        result.deviceIdentity = [result.deviceIdentity, result.device.serial].filter(Boolean).join(' · ');
      }
    }
  }

  return results;
};
