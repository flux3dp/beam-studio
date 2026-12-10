import { useEffect } from 'react';

import { MenuEvents } from '@core/app/constants/ipcEvents';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useMenuItemStatusStore } from '@core/app/stores/menuItemStatusStore';
import { isMobile } from '@core/app/stores/screenStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { isAtPage } from '@core/helpers/hashHelper';
import isWeb from '@core/helpers/is-web';
import shortcuts, { isFocusingOnInputs } from '@core/helpers/shortcuts';

import { FIND_COMMAND_ID, WEB_FIND_SHORTCUT } from './constants';

/**
 * The shortcut engine matches the character a key types, so a layout that needs another modifier
 * for "/" gets no chord (rather than a US key that types something else) and uses the menu entry.
 */
export { WEB_FIND_SHORTCUT };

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
 * An opener key only takes effect in the editor itself: not on a phone-width layout, not while typing
 * (fields, canvas text), not while a dialog, drawer or menu has the keyboard, and on web only while the
 * menu entry is enabled (the desktop app's native item is disabled outside the editor already).
 */
export const canOpenFindNow = (): boolean =>
  !isMobile() &&
  isAtPage('editor') &&
  shortcuts.isInBaseScope() &&
  (!isWeb() || !useMenuItemStatusStore.getState().disabledKeys.has(FIND_COMMAND_ID)) &&
  !isEditingText() &&
  !isOverlayOpen();

/** The web key press itself: never for auto-repeat or within an IME composition. */
export const canOpenFindFromKeyboard = (event: KeyboardEvent): boolean =>
  !event.repeat && !event.isComposing && event.keyCode !== 229 && canOpenFindNow();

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
        eventEmitterFactory
          .createEventEmitter('top-bar-menu')
          .emit(MenuEvents.MenuClick, null, { id: FIND_COMMAND_ID });
      },
      { isPreventDefault: false },
    );
  }, [enabled]);
};
