import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import CanvasPngExport from '.';

export function showCanvasPngExport() {
  const id = 'canvas-png-export';

  if (!isIdExist(id)) addDialogComponent(id, <CanvasPngExport onClose={() => popDialogById(id)} />);
}
