import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { getKeyboardOpener } from '@core/app/contexts/utils/focusReturn';

import EditorMachineSetup, { EDITOR_MACHINE_SETUP_ATTR } from './EditorMachineSetup';

export const EDITOR_MACHINE_SETUP_ID = 'editor-machine-setup';

/** The top bar's machine button, where focus goes when the control that opened setup is gone */
const getMachineSelector = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('[data-machine-name]')?.closest('button') ?? null;

/**
 * Open "Add Machine…" over the editor. There is one per editor: asked again (the shortcut, the menu), it
 * brings the keyboard back to the step on screen instead of starting over.
 */
export const showEditorMachineSetup = (): void => {
  if (isIdExist(EDITOR_MACHINE_SETUP_ID)) {
    document.querySelector<HTMLElement>(`[${EDITOR_MACHINE_SETUP_ATTR}] h1`)?.focus();

    return;
  }

  // Keyboard users get focus back where they opened setup from (the dialog list does that); when that
  // control is gone with its own dialog or menu (the machine picker's footer), the machine button takes it.
  const opener = getKeyboardOpener();

  const handleClose = () => {
    popDialogById(EDITOR_MACHINE_SETUP_ID);

    if (!opener || opener.isConnected) return;

    setTimeout(() => {
      const active = document.activeElement;

      if (!active || active === document.body) getMachineSelector()?.focus();
    }, 0);
  };

  addDialogComponent(EDITOR_MACHINE_SETUP_ID, <EditorMachineSetup onClose={handleClose} />);
};

export default showEditorMachineSetup;
