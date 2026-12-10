import { isMac } from '@core/helpers/system-helper';
import type { ILang } from '@core/interfaces/ILang';
import type { KeysWithType } from '@core/interfaces/utils';

export interface MenuItem {
  action: string;
  representation: string;
  shortcut: string[];
  splitKey: string;
}

const capitalize = (str: string): string => str.charAt(0).toUpperCase() + str.slice(1);

const keyToPresentationMap: Record<string, string> = {
  Alt: '⌥',
  Fnkey: '⌘',
  Shift: '⇧',
};

// Helper to join keys for representation
const parseKeysToPresentation = (keys: string[]): string =>
  keys
    .map((key) => {
      if (key.length === 1) {
        return key.toUpperCase();
      }

      if (!isMac()) {
        return key === 'Fnkey' ? 'Ctrl' : capitalize(key);
      }

      return keyToPresentationMap[key] || key;
    })
    .join(isMac() ? '' : '+');

const createShortcut = (action: string, shortcut: string[], splitKey = '+'): MenuItem => ({
  action,
  representation: parseKeysToPresentation(shortcut[0].split(splitKey)),
  shortcut,
  splitKey,
});

/**
 * Redo keys; the first one is the displayed hint. Windows and Linux users also expect Ctrl+Y, macOS has
 * no such convention. Editors with their own history (image edit, stamp maker, tab panel) reuse this list.
 */
export const redoShortcut: string[] = isMac() ? ['Shift+Fnkey+z'] : ['Shift+Fnkey+z', 'Fnkey+y'];

export type MenuItemKey = KeysWithType<ILang['topbar']['menu'], string>;

export const menuItems: Partial<Record<MenuItemKey, MenuItem>> = {
  // mac option + m would be µ
  add_new_machine: createShortcut('ADD_NEW_MACHINE', ['Alt+m', 'Alt+µ']),
  // mac option + n would be Dead
  clear_scene: createShortcut('CLEAR_SCENE', ['Alt+n', 'Alt+Dead']),
  copy: createShortcut('COPY', ['Fnkey+c']),
  cut: createShortcut('CUT', ['Fnkey+x']),
  duplicate: createShortcut('DUPLICATE', ['Fnkey+d']),
  export_flux_task: createShortcut('EXPORT_FLUX_TASK', ['Fnkey+e']),
  // the desktop app binds it in actions/global.ts; the web app registers the keys listed here
  fit_to_window: createShortcut('FITS_TO_WINDOW', ['Fnkey+0']),
  group: createShortcut('GROUP', ['Fnkey+g']),
  import: createShortcut('IMPORT', ['Fnkey+i']),
  open: createShortcut('OPEN', ['Fnkey+o']),
  paste: createShortcut('PASTE', ['Fnkey+v']),
  paste_in_place: createShortcut('PASTE_IN_PLACE', ['Shift+Fnkey+v']),
  preferences: createShortcut('PREFERENCE', ['Fnkey+k']),
  redo: createShortcut('REDO', redoShortcut),
  save_as: createShortcut('SAVE_AS', ['Shift+Fnkey+s']),
  save_scene: createShortcut('SAVE_SCENE', ['Fnkey+s']),
  undo: createShortcut('UNDO', ['Fnkey+z']),
  ungroup: createShortcut('UNGROUP', ['Shift+Fnkey+g']),
  // for numpad, it should use the '+' key
  zoom_in: createShortcut('ZOOM_IN', ['Fnkey-+', 'Fnkey-='], '-'),
  zoom_out: createShortcut('ZOOM_OUT', ['Fnkey+-']),
};

/** Toolbar hints include every registered Redo alias in conventional modifier order. */
export function getToolbarShortcut(key: MenuItemKey): string | undefined {
  if (key === 'delete') return isMac() ? '⌫' : 'Delete';

  const item = menuItems[key];

  if (!item) return undefined;

  const bindings = key === 'redo' ? item.shortcut : item.shortcut.slice(0, 1);

  return bindings
    .map((binding) => {
      const keys = binding.split(item.splitKey);
      const modifiers = ['Fnkey', 'Shift', 'Alt'];

      return parseKeysToPresentation([
        ...modifiers.filter((modifier) => keys.includes(modifier)),
        ...keys.filter((part) => !modifiers.includes(part)),
      ]);
    })
    .join(' / ');
}
