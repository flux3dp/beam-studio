import React from 'react';

import dialogCaller from '@core/app/actions/dialog-caller';

import BugReportReview from '.';

export function openReview(file: File) {
  const id = 'bug-report-review';

  if (dialogCaller.isIdExist(id)) return;

  dialogCaller.addDialogComponent(id, <BugReportReview file={file} onClose={() => dialogCaller.popDialogById(id)} />);
}
