import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { eventEmitter } from '@core/app/contexts/DialogContext';

import ConnectionIssueGuide from './ConnectionIssueGuide';
import { resolveConnectionIssueModel } from './resolveConnectionIssueModel';

const DIALOG_ID = 'connection-issue-guide';

const handleShowConnectionIssueGuide = (model?: WorkAreaModel): void => {
  if (isIdExist(DIALOG_ID)) {
    // asked again without a model (the Help menu): the guide already open keeps its step
    if (!model) return;

    // a model from an error alert or the setup page wins: start over for that machine
    popDialogById(DIALOG_ID);
  }

  const resolvedModel = model ?? resolveConnectionIssueModel();

  addDialogComponent(
    DIALOG_ID,
    <ConnectionIssueGuide model={resolvedModel} onClose={() => popDialogById(DIALOG_ID)} />,
  );
};

/**
 * Register the connection-issue guide handler on the dialog event bus.
 *
 * This module owns the (heavy) ConnectionIssueGuide dependency tree;
 * use event-based caller to avoid circular dependency.
 */
export const registerConnectionIssueGuide = (): void => {
  eventEmitter.off('SHOW_CONNECTION_ISSUE_GUIDE', handleShowConnectionIssueGuide);
  eventEmitter.on('SHOW_CONNECTION_ISSUE_GUIDE', handleShowConnectionIssueGuide);
};

export default registerConnectionIssueGuide;
