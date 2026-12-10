/**
 * Whether Find in Beam Studio is open. Native menu accelerators of the desktop app do not go through
 * the renderer's shortcut scopes, so AbstractMenu asks this before running a command: nothing in the
 * background changes the document while the palette has the keyboard.
 */
let isOpen = false;

export const isFindInBeamStudioOpen = (): boolean => isOpen;

export const setFindInBeamStudioOpen = (open: boolean): void => {
  isOpen = open;
};
