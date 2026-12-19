import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { type BrowserCopyRequest, openBrowserCopy } from '@core/helpers/browserCopies/openCopy';

import ManageCopies from './ManageCopies';

const DIALOG_ID = 'browser-copies-manager';

/**
 * Open the local-copy manager in place. In the editor, `inEditor` lists the copies too: opening one
 * closes the manager and asks about unsaved changes before anything is replaced.
 */
export const showManageCopies = ({
  inEditor = false,
  onClosed,
  onWelcomeOpen,
}: { inEditor?: boolean; onClosed?: () => void; onWelcomeOpen?: (request: BrowserCopyRequest) => void } = {}) => {
  if (isIdExist(DIALOG_ID)) return;

  const close = () => {
    popDialogById(DIALOG_ID);
    onClosed?.();
  };

  addDialogComponent(
    DIALOG_ID,
    <ManageCopies
      onClose={close}
      onOpen={
        inEditor || onWelcomeOpen
          ? (request) => {
              close();

              if (inEditor) void openBrowserCopy(request);
              else onWelcomeOpen?.(request);
            }
          : undefined
      }
    />,
  );
};
