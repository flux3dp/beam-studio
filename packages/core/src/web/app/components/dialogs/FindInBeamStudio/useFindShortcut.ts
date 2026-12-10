import { useEffect } from 'react';

import { MenuEvents } from '@core/app/constants/ipcEvents';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useMenuItemStatusStore } from '@core/app/stores/menuItemStatusStore';
import { isMobile } from '@core/app/stores/screenStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { isAtPage } from '@core/helpers/hashHelper';
import shortcuts, { isFocusingOnInputs } from '@core/helpers/shortcuts';

import { FIND_COMMAND_ID } from './constants';

/**
 * ⌘/ on macOS, Ctrl+/ elsewhere. The browser keeps ⌘K / Ctrl+K for Preferences (menuItems.ts); no
 * other binding of the web app uses the slash. The key is matched by the character it types, so a
 * layout that needs another modifier for "/" gets no chord and uses the menu entry instead.
 */
export const WEB_FIND_SHORTCUT = 'Fnkey+/';

const isOverlayOpen = (): boolean =>
  Array.from(document.querySelectorAll<HTMLElement>('.ant-modal-wrap')).some((wrap) => wrap.style.display !== 'none') ||
  document.querySelector('.ant-drawer-open, .szh-menu--state-open') !== null;

const isEditingText = (): boolean => {
  const active = document.activeElement as HTMLElement | null;

  return (
    isFocusingOnInputs() ||
    Boolean(active?.isContentEditable) ||
    active?.tagName.toLowerCase() === 'select' ||
    useCanvasStore.getState().mouseMode === 'textedit'
  );
};

/**
 * The opener only takes the key in the editor itself: not on a phone-width layout, not while typing
 * (fields, canvas text, an IME composition), not while a dialog, drawer or menu has the keyboard,
 * not for auto-repeat, and only while the menu entry itself is enabled.
 */
export const canOpenFindFromKeyboard = (event: KeyboardEvent): boolean =>
  !event.repeat &&
  !event.isComposing &&
  event.keyCode !== 229 &&
  !isMobile() &&
  isAtPage('editor') &&
  shortcuts.isInBaseScope() &&
  !useMenuItemStatusStore.getState().disabledKeys.has(FIND_COMMAND_ID) &&
  !isEditingText() &&
  !isOverlayOpen();

/**
 * Registers the web opener once, from the editor's top bar. It runs the same menu command as
 * Find in Beam Studio… in the menu; the default browser action is only prevented when it does.
 */
export const useFindShortcut = (enabled: boolean): void => {
  useEffect(() => {
    if (!enabled) return undefined;

    return shortcuts.on(
      [WEB_FIND_SHORTCUT],
      (event) => {
        if (!canOpenFindFromKeyboard(event)) return;

        event.preventDefault();
        eventEmitterFactory.createEventEmitter('top-bar-menu').emit(MenuEvents.MenuClick, null, { id: FIND_COMMAND_ID });
      },
      { isPreventDefault: false },
    );
  }, [enabled]);
};
