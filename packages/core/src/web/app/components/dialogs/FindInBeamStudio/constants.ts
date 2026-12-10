/** Menu id of the Find command itself (web root menu, desktop Help menu). */
export const FIND_COMMAND_ID = 'FIND_IN_BEAM_STUDIO';

/**
 * What the desktop Help menu item sends when its accelerator (⌘K / Ctrl+K) rather than a click
 * triggered it: the renderer then opens Find only if nothing is being typed or shown in a dialog.
 */
export const FIND_SHORTCUT_ACTION_ID = 'FIND_IN_BEAM_STUDIO_SHORTCUT';

/**
 * Web opener: ⌘/ on macOS, Ctrl+/ elsewhere. The browser keeps ⌘K / Ctrl+K for Preferences
 * (menuItems.ts); no other binding of the web app uses the slash. The desktop app binds ⌘K / Ctrl+K
 * on its Help menu item instead, where Preferences is ⌘, / Ctrl+,.
 */
export const WEB_FIND_SHORTCUT = 'Fnkey+/';

export const DESKTOP_FIND_ACCELERATOR = { mac: 'Cmd+K', other: 'Ctrl+K' } as const;

export const PAGE_SIZE = 12;

const CALIBRATE = ['calibrate', 'calibration', '校正'];
const CAMERA_CALIBRATION = [...CALIBRATE, 'calibrate camera', '相機校正'];
const FIRMWARE = ['firmware', '韌體'];
const LOG = ['log', 'logs', '日誌', '紀錄'];

/** Reviewed search terms per menu action, in addition to its English and current-language names. */
export const MENU_ALIASES: Record<string, string[]> = {
  CALIBRATE_BEAMBOX_CAMERA: CAMERA_CALIBRATION,
  CALIBRATE_BEAMBOX_CAMERA_BORDERLESS: CAMERA_CALIBRATION,
  CALIBRATE_CAMERA_ADVANCED: CAMERA_CALIBRATION,
  CALIBRATE_CAMERA_WIDE_ANGLE: CAMERA_CALIBRATION,
  CALIBRATE_DIODE_MODULE: CALIBRATE,
  CALIBRATE_IR_MODULE: CALIBRATE,
  CALIBRATE_PRINT_AND_CUT: CALIBRATE,
  CALIBRATE_PRINTER_4C_MODULE: CALIBRATE,
  CALIBRATE_PRINTER_MODULE: CALIBRATE,
  CALIBRATE_UV_VARNISH_MODULE: CALIBRATE,
  CALIBRATE_UV_WHITE_INK_MODULE: CALIBRATE,
  LOG_CAMERA: LOG,
  LOG_DISCOVER: LOG,
  LOG_HARDWARE: LOG,
  LOG_LIGHTBURN: LOG,
  LOG_NETWORK: [...LOG, 'network', '網路'],
  LOG_PLAYER: LOG,
  LOG_ROBOT: LOG,
  LOG_USB: LOG,
  LOG_USBLIST: LOG,
  UPDATE_FIRMWARE: FIRMWARE,
  UPDATE_MAINBOARD: FIRMWARE,
  UPDATE_PRINTER_BOARD: FIRMWARE,
};

/**
 * The commands the first release runs from a result (PRD open decision 2). Every other visible
 * menu leaf, including any command added later, only shows where it lives in the menu: manual board
 * updates, resets, destructive edits and direct machine operations stay there on purpose.
 */
export const DIRECT_EXECUTION_IDS: ReadonlySet<string> = new Set([
  'CALIBRATE_BEAMBOX_CAMERA',
  'DEVICE_MAINTENANCE_CHECKLIST',
  'HELP_CENTER',
  'KEYBOARD_SHORTCUTS',
  'LOG_CAMERA',
  'LOG_DISCOVER',
  'LOG_HARDWARE',
  'LOG_LIGHTBURN',
  'LOG_NETWORK',
  'LOG_PLAYER',
  'LOG_ROBOT',
  'LOG_USB',
  'LOG_USBLIST',
  'MACHINE_INFO',
  'MAINTENANCE_CHECKLIST',
  'PREFERENCE',
  'START_UI_INTRO',
  'UPDATE_FIRMWARE',
]);

/** Shown, in this order, before anything is typed; none of them changes the document or a machine. */
export const STARTING_POINT_IDS = ['PREFERENCE', 'KEYBOARD_SHORTCUTS', 'HELP_CENTER'];

/** Menu links that are the Help Center itself rather than one of its articles. */
export const HELP_CENTER_ID = 'HELP_CENTER';
