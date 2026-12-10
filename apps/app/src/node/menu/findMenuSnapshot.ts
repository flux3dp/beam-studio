/**
 * Find in Beam Studio, desktop side: a compact, serializable projection of the native application
 * menu the focused tab sees, and the way back from an entry the user picked to the live menu item.
 *
 * The renderer only ever gets labels, paths, state and an opaque token. Activation resolves the
 * token against the menu as it is at that moment (removed, hidden or disabled entries are refused)
 * and then clicks the very menu item, so the command takes its ordinary route.
 */
import type { IDeviceInfo } from '@core/interfaces/IDevice';

export interface NativeMenuItemLike {
  accelerator?: null | string;
  checked?: boolean;
  click?: (...args: any[]) => void;
  enabled?: boolean;
  id?: null | string;
  label?: string;
  role?: null | string;
  submenu?: null | { items: NativeMenuItemLike[] };
  type?: string;
  visible?: boolean;
}

export interface NativeMenuLike {
  items: NativeMenuItemLike[];
}

export interface NativeFindDevice {
  ipaddr?: string;
  model?: IDeviceInfo['model'];
  name: string;
  serial?: string;
  source?: string;
  uuid: string;
}

export interface NativeFindEntry {
  checked?: boolean;
  device?: NativeFindDevice;
  disabled: boolean;
  id: string;
  label: string;
  path: string[];
  selected?: boolean;
  shortcut?: string;
  token: string;
}

export interface NativeFindRef {
  /** key of every item from the menu bar down to the entry */
  chain: string[];
  /** the machine submenu the entry sits in and the serial it had */
  deviceMenuId?: string;
  serial?: string;
}

export const DEVICE_MENU_ID_PREFIX = 'device:';

/**
 * Never indexed: developer tools and dev-mode items, the app reload, the API page, the personal
 * recent-files list, and the Find command itself. Native OS roles are dropped as well (below).
 */
const EXCLUDED_IDS = new Set([
  'BEAM_STUDIO_API',
  'CALIBRATE_CAMERA_V2_FACTORY',
  'CARTRIDGE_CHIP_SETTING',
  'DEV_TOOL',
  'FIND_IN_BEAM_STUDIO',
  'LASER_DELAY_SETTING',
  'RECENT',
  'RELOAD_APP',
]);

const getItemKey = (item: NativeMenuItemLike): string => (item.id ? `id:${item.id}` : `label:${item.label ?? ''}`);

const parseDeviceMenuId = (id: string): undefined | { source: string; uuid: string } => {
  if (!id.startsWith(DEVICE_MENU_ID_PREFIX)) return undefined;

  const [source, ...uuid] = id.slice(DEVICE_MENU_ID_PREFIX.length).split(':');

  return { source, uuid: uuid.join(':') };
};

const MAC_KEYS: Record<string, string> = {
  Alt: '⌥',
  Cmd: '⌘',
  CmdOrCtrl: '⌘',
  Command: '⌘',
  CommandOrControl: '⌘',
  Control: '⌃',
  Ctrl: '⌃',
  Option: '⌥',
  Plus: '+',
  Shift: '⇧',
};

const OTHER_KEYS: Record<string, string> = {
  Cmd: 'Ctrl',
  CmdOrCtrl: 'Ctrl',
  Command: 'Ctrl',
  CommandOrControl: 'Ctrl',
  Control: 'Ctrl',
  Option: 'Alt',
  Plus: '+',
};

/** 'Shift+Cmd+S' as the menu shows it: ⇧⌘S on macOS, Shift+Ctrl+S elsewhere. */
export const formatAccelerator = (accelerator: string, isMac: boolean): string => {
  const keys = accelerator.endsWith('++') ? [...accelerator.slice(0, -2).split('+'), '+'] : accelerator.split('+');
  const names = isMac ? MAC_KEYS : OTHER_KEYS;

  return keys.map((key) => names[key] ?? (key.length === 1 ? key.toUpperCase() : key)).join(isMac ? '' : '+');
};

interface ProjectOptions {
  getDevice: (deviceMenuId: string) => IDeviceInfo | undefined;
  isMac: boolean;
  isSelected: (device: { source: string; uuid: string }) => boolean;
  /** the plain Sign Out label: the menu's carries the e-mail address */
  logoutLabel: string;
  /** makes the tokens of one snapshot unusable with the next */
  revision: number;
}

interface Ancestor {
  device?: NativeFindDevice;
  deviceMenuId?: string;
  enabled: boolean;
  key: string;
  label: string;
  selected?: boolean;
}

/** Every leaf of the menu that is visible, with the state it effectively has (ancestors included). */
export const projectNativeMenu = (
  menu: NativeMenuLike,
  { getDevice, isMac, isSelected, logoutLabel, revision }: ProjectOptions,
): { entries: NativeFindEntry[]; refs: Map<string, NativeFindRef> } => {
  const entries: NativeFindEntry[] = [];
  const refs = new Map<string, NativeFindRef>();

  const walk = (items: NativeMenuItemLike[], ancestors: Ancestor[]): void => {
    for (const item of items) {
      if (item.type === 'separator' || item.visible === false) continue;

      if (item.id && EXCLUDED_IDS.has(item.id)) continue;

      const enabled = item.enabled !== false;

      if (item.submenu) {
        if (item.role === 'services') continue;

        const deviceRef = item.id ? parseDeviceMenuId(item.id) : undefined;
        const info = deviceRef ? getDevice(item.id!) : undefined;
        const device: NativeFindDevice | undefined = deviceRef
          ? {
              ipaddr: info?.ipaddr,
              model: info?.model,
              name: info?.name ?? item.label ?? '',
              serial: info?.serial,
              source: deviceRef.source,
              uuid: deviceRef.uuid,
            }
          : undefined;

        walk(item.submenu.items, [
          ...ancestors,
          {
            device,
            deviceMenuId: deviceRef ? item.id! : undefined,
            enabled,
            key: getItemKey(item),
            // a machine is shown by its name, without the "selected" marker of its row
            label: device?.name ?? item.label ?? '',
            selected: deviceRef ? isSelected(deviceRef) : undefined,
          },
        ]);
        continue;
      }

      // OS roles (hide, quit, cut, copy, paste, minimize, ...) bypass the editor dispatcher
      if (item.role || !item.id) continue;

      const machine = [...ancestors].reverse().find((ancestor) => ancestor.device);
      const token = `${revision}.${entries.length}`;

      entries.push({
        checked: item.type === 'checkbox' || item.type === 'radio' ? Boolean(item.checked) : undefined,
        device: machine?.device,
        disabled: !enabled || ancestors.some((ancestor) => !ancestor.enabled),
        id: item.id,
        label: item.id === 'SIGN_OUT' ? logoutLabel : (item.label ?? ''),
        path: ancestors.map((ancestor) => ancestor.label),
        selected: machine?.selected,
        shortcut: item.accelerator ? formatAccelerator(item.accelerator, isMac) : undefined,
        token,
      });
      refs.set(token, {
        chain: [...ancestors.map((ancestor) => ancestor.key), getItemKey(item)],
        deviceMenuId: machine?.deviceMenuId,
        serial: machine?.device?.serial,
      });
    }
  };

  walk(menu.items, []);

  return { entries, refs };
};

/**
 * The live menu item for a chain of keys, or undefined when it, or anything above it, is gone,
 * hidden or disabled now.
 */
export const resolveNativeChain = (menu: NativeMenuLike, chain: string[]): NativeMenuItemLike | undefined => {
  let items = menu.items;
  let item: NativeMenuItemLike | undefined;

  for (const key of chain) {
    item = items.find((candidate) => getItemKey(candidate) === key && candidate.visible !== false);

    if (!item || item.enabled === false) return undefined;

    items = item.submenu?.items ?? [];
  }

  return item;
};
