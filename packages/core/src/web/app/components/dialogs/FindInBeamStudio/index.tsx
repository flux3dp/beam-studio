import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { showSettingsModal } from '@core/app/components/settings/modal/SettingsModal';
import isWeb from '@core/helpers/is-web';

import type { FindActions } from './FindInBeamStudio';
import FindInBeamStudio, { FIND_INPUT_ID } from './FindInBeamStudio';
import { activateNativeMenuEntry } from './nativeMenu';
import { getCurrentWebEntries, runWebMenuCommand, validateNow } from './utils/dispatch';

const DIALOG_ID = 'find-in-beam-studio';

const openSetting: FindActions['openSetting'] = ({ category, focusId, rowId }) =>
  showSettingsModal(category, rowId, undefined, { focusId });

/** Web: commands go through the top bar menu's own emitter, checked against the menu as it is now. */
const webActions: FindActions = {
  openSetting,
  runMenuCommand: runWebMenuCommand,
  validateMenuCommand: (result) => validateNow(result, getCurrentWebEntries()),
};

/** Desktop: the main process resolves the entry in its current native menu and clicks it. */
const desktopActions: FindActions = {
  openSetting,
  runMenuCommand: async (result) => {
    const { activation } = result;
    const failure = result.device ? 'machine' : 'command';

    if (activation.type !== 'menu' || !activation.token) return failure;

    // Focus goes back to what had it before the palette opened; from the canvas that is <body>, which cannot
    // take it, so the search field keeps it. While a field has focus the main process drops every menu click
    // but undo, redo and select all: leave the field first (its blur tells the main process, ahead of this).
    const field = document.getElementById(FIND_INPUT_ID);

    if (field && field === document.activeElement) field.blur();

    return (await activateNativeMenuEntry(activation.token)) ? undefined : failure;
  },
  validateMenuCommand: validateNow,
};

interface ShowOptions {
  notice?: string;
  query?: string;
}

/**
 * Find in Beam Studio…: opens the palette, or brings the open one back to its search field, so one
 * key press never stacks a second palette.
 */
export const showFindInBeamStudio = ({ notice, query }: ShowOptions = {}): void => {
  if (isIdExist(DIALOG_ID)) {
    document.getElementById(FIND_INPUT_ID)?.focus();

    return;
  }

  addDialogComponent(
    DIALOG_ID,
    <FindInBeamStudio
      actions={isWeb() ? webActions : desktopActions}
      initialNotice={notice}
      initialQuery={query}
      onClosed={(afterClose) => {
        popDialogById(DIALOG_ID);
        afterClose?.();
      }}
      reopen={(options) => showFindInBeamStudio(options)}
    />,
  );
};

export { isFindInBeamStudioOpen } from './openState';

export default showFindInBeamStudio;
