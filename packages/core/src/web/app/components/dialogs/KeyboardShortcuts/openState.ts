/**
 * Whether the keyboard shortcut reference is open. Native menu accelerators of the desktop app do
 * not go through the renderer's shortcut scopes, so AbstractMenu asks this before running a command.
 */
let isOpen = false;

export const isKeyboardShortcutsOpen = (): boolean => isOpen;

export const setKeyboardShortcutsOpen = (open: boolean): void => {
  isOpen = open;
};
