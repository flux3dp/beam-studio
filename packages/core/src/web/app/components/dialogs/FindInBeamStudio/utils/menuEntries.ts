import { sprintf } from 'sprintf-js';

import type { MenuNode } from '@core/app/components/beambox/TopBar/useMenuData';
import { menuItems } from '@core/app/constants/menuItems';
import type { ILang } from '@core/interfaces/ILang';

import { FIND_COMMAND_ID } from '../constants';
import type { FindDeviceRef, MenuEntry } from '../types';

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The phone menu writes "computer only" into the label of the calibrations it disables; the palette
 * shows the plain name and gives the reason on its own line.
 */
export const splitComputerOnlyLabel = (label: string, format: string): string | undefined => {
  const [before, after] = format.split('%s');

  if (after === undefined) return undefined;

  const match = new RegExp(`^${escapeRegExp(before)}(.+)${escapeRegExp(after)}$`).exec(label);

  return match?.[1];
};

/** Account rows carry the e-mail address in their label: index them by their plain name only. */
export const getPersonalSafeLabel = (id: string, label: string, lang: ILang): string =>
  id === 'SIGN_OUT' ? lang.topbar.menu.logout : label;

export const toDeviceRef = (device: {
  ipaddr?: string;
  model?: FindDeviceRef['model'];
  name: string;
  serial?: string;
  source?: string;
  uuid: string;
}): FindDeviceRef => ({
  ipaddr: device.ipaddr,
  model: device.model,
  name: device.name,
  serial: device.serial,
  source: device.source,
  uuid: device.uuid,
});

interface Ancestor {
  device?: FindDeviceRef;
  disabled: boolean;
  label: string;
  selected?: boolean;
}

/**
 * Every leaf of the web top bar menu the user could reach: hidden nodes and everything under them are
 * left out, a disabled ancestor disables its whole branch, dividers and the Find command itself are
 * skipped. The tree is the one the mounted menu renders (useMenuData), never a copy of its rules.
 */
export const getWebMenuEntries = (nodes: MenuNode[], lang: ILang): MenuEntry[] => {
  const menuCms = lang.topbar.menu;
  const entries: MenuEntry[] = [];
  let order = 0;

  const getLabel = (node: MenuNode): string => node.label ?? (node.hotkey ? (menuCms[node.hotkey] ?? '') : '');

  const getShortcut = (node: MenuNode): string | undefined =>
    node.hotkey ? menuItems[node.hotkey]?.representation : node.hint;

  const walk = (children: MenuNode[], ancestors: Ancestor[]): void => {
    for (const node of children) {
      if (node.type === 'divider' || node.visible === false || node.id === FIND_COMMAND_ID) continue;

      const label = getLabel(node);
      const ancestorDisabled = ancestors.some((ancestor) => ancestor.disabled);
      const disabled = Boolean(node.disabled) || ancestorDisabled;

      if (node.type === 'submenu') {
        if (!node.children) continue;

        const isMachine = Boolean(node.device);

        walk(node.children, [
          ...ancestors,
          {
            device: isMachine ? toDeviceRef(node.device!) : undefined,
            disabled,
            // the selected machine's row says so in its label; the path shows the machine's name
            label: isMachine ? node.device!.name : label,
            selected: isMachine && label === sprintf(menuCms.selected_machine_label, node.device!.name),
          },
        ]);
        continue;
      }

      if (!node.id) continue;

      const machine = [...ancestors].reverse().find((ancestor) => ancestor.device);
      const computerOnlyName = splitComputerOnlyLabel(label, menuCms.computer_only_label);

      entries.push({
        checked: node.type === 'checkbox' ? Boolean(node.checked) : undefined,
        device: node.device ? toDeviceRef(node.device) : machine?.device,
        disabled,
        id: node.id,
        label: getPersonalSafeLabel(node.id, computerOnlyName ?? label, lang),
        order: order++,
        path: ancestors.map((ancestor) => ancestor.label),
        reason: computerOnlyName && node.disabled ? lang.find_in_beam_studio.computer_only : undefined,
        selected: machine?.selected,
        shortcut: getShortcut(node),
        url: node.url,
      });
    }
  };

  walk(nodes, []);

  return entries;
};
