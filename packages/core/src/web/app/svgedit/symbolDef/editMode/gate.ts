import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import i18n from '@core/helpers/i18n';

import { isSymbolEditing } from './store';

/**
 * Menu actions that stay available while a symbol is edited (docs/prd/symbol.md §5.6). Everything
 * else, including device actions, example files and items added later, is blocked: a new item has
 * to be judged before it is let in.
 */
const allowedMenuActions = new Set<string>([
  'ABOUT_BEAM_STUDIO',
  'ANTI_ALIASING',
  'AUTO_ALIGN',
  'BUG_REPORT',
  'RECENT_ERRORS',
  'CHANGE_LOGS',
  'COPY',
  'CUT',
  'DECOMPOSE_PATH',
  'DELETE',
  'DISASSEMBLE_USE',
  'DUPLICATE',
  'FITS_TO_WINDOW',
  'FOLLOW_US',
  'GROUP',
  'IMAGE_CROP',
  'IMAGE_CURVE',
  'IMAGE_INVERT',
  'IMAGE_SHARPEN',
  'IMAGE_STAMP',
  'IMAGE_VECTORIZE',
  'LAYER_COLOR_CONFIG',
  'OFFSET',
  'PASTE',
  'PASTE_IN_PLACE',
  'REDO',
  'RESET_LAYOUT',
  'SHOW_GRIDS',
  'SHOW_LAYER_COLOR',
  'SHOW_LAYER_CONTROLS_PANEL',
  'SHOW_OBJECT_CONTROLS_PANEL',
  'SHOW_PATH_CONTROLS_PANEL',
  'SHOW_RULERS',
  'SNAP_TO_OBJECT_CENTER',
  'UNDO',
  'UNGROUP',
  'ZOOM_IN',
  'ZOOM_OUT',
  'ZOOM_WITH_WINDOW',
]);

const showBlockedMessage = (): void => {
  MessageCaller.openMessage({
    content: i18n.lang.symbol.edit_mode_blocked,
    duration: 3,
    key: 'symbol-edit-mode-blocked',
    level: MessageLevel.INFO,
  });
};

/** Whether a menu action may run now; tells the user when it may not */
export const checkMenuActionInSymbolEdit = (actionId: string): boolean => {
  if (!isSymbolEditing() || allowedMenuActions.has(actionId)) return true;

  showBlockedMessage();

  return false;
};

/**
 * For actions that are never available while a symbol is edited (layer delete, merge, rename and
 * reorder, camera preview): true when the action must stop, after telling the user
 */
export const blockedBySymbolEdit = (): boolean => {
  if (!isSymbolEditing()) return false;

  showBlockedMessage();

  return true;
};
