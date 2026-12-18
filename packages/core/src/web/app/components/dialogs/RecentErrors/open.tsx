import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import RecentErrors from '.';

export function showRecentErrors() {
  const id = 'recent-errors';

  if (!isIdExist(id)) addDialogComponent(id, <RecentErrors onClose={() => popDialogById(id)} />);
}
