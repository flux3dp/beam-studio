import type { SettingCategory } from '@core/app/components/settings/modal/types';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';

/** The machine a menu entry belongs to: picked by source and uuid, the serial checked when known. */
export interface FindDeviceRef {
  ipaddr?: string;
  model?: WorkAreaModel;
  name: string;
  serial?: string;
  source?: string;
  uuid: string;
}

/**
 * One leaf of the menu the user can see right now, the same on web (from the top bar's MenuNode tree)
 * and in the desktop app (from the native menu snapshot). Display strings are never executed: an entry
 * is run by its action id (web) or by the opaque token of the native snapshot (desktop).
 */
export interface MenuEntry {
  checked?: boolean;
  device?: FindDeviceRef;
  /** effective: the entry or one of its ancestors is disabled */
  disabled: boolean;
  /** action id, e.g. CALIBRATE_BEAMBOX_CAMERA */
  id: string;
  label: string;
  /** position in the menu, used as the last tie-breaker */
  order: number;
  /** labels of the ancestors, root first; a machine is shown by its name */
  path: string[];
  /** specific reason a disabled entry cannot be used */
  reason?: string;
  /** the machine is the one selected in the top bar */
  selected?: boolean;
  shortcut?: string;
  /** desktop only: opaque reference into the native menu snapshot */
  token?: string;
  /** a link that leaves the app (web) */
  url?: string;
}

/** One entry of the desktop app's native menu snapshot (apps/app/src/node/menu/findMenuSnapshot.ts). */
export type NativeFindEntryData = Omit<MenuEntry, 'order' | 'reason' | 'url'> & { token: string };

export type FindKind = 'article' | 'command' | 'help-center' | 'location' | 'setting';

export type FindActivation =
  | { category: SettingCategory; focusId: string; rowId: string; type: 'setting' }
  | { device?: FindDeviceRef; id: string; token?: string; type: 'menu' }
  | { type: 'external'; url: string }
  | { type: 'location' };

export interface FindResult {
  activation: FindActivation;
  /** reviewed search terms, in any language */
  aliases: string[];
  checked?: boolean;
  device?: FindDeviceRef;
  /** "Beambox II · 192.0.2.12", plus the serial when two rows would otherwise read the same */
  deviceIdentity?: string;
  disabled: boolean;
  /** English name and path, searched whatever the interface language */
  enLabel?: string;
  enPath?: string[];
  external?: boolean;
  /** stable: kind, action and target, never the label */
  id: string;
  kind: FindKind;
  label: string;
  order: number;
  path: string[];
  reason?: string;
  selected?: boolean;
  shortcut?: string;
}
