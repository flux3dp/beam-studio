import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import ConfirmDelete from './ConfirmDelete';

const DIALOG_ID = 'job-history-confirm-delete';

/** Resolves true when the user chose Delete */
export const confirmJobHistoryDelete = (describe: () => Promise<null | string>): Promise<boolean> =>
  new Promise((resolve) => {
    if (isIdExist(DIALOG_ID)) popDialogById(DIALOG_ID);

    let isDone = false;

    addDialogComponent(
      DIALOG_ID,
      <ConfirmDelete
        describe={describe}
        onDone={(confirmed) => {
          if (isDone) return;

          isDone = true;
          popDialogById(DIALOG_ID);
          resolve(confirmed);
        }}
      />,
    );
  });
