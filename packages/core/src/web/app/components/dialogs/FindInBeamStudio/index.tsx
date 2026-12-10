import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { showSettingsModal } from '@core/app/components/settings/modal/SettingsModal';

import type { FindActions } from './FindInBeamStudio';
import FindInBeamStudio, { FIND_INPUT_ID } from './FindInBeamStudio';
import { getCurrentWebEntries, runWebMenuCommand, validateNow } from './utils/dispatch';

const DIALOG_ID = 'find-in-beam-studio';

const webActions: FindActions = {
  openSetting: ({ category, focusId, rowId }) => showSettingsModal(category, rowId, undefined, { focusId }),
  runMenuCommand: runWebMenuCommand,
  validateMenuCommand: (result) => validateNow(result, getCurrentWebEntries()),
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
      actions={webActions}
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
