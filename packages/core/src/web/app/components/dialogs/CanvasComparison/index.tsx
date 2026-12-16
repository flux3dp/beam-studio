import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { closeCanvasChooser } from '@core/app/components/beambox/CanvasesPanel/chooserStore';

import CanvasComparison from './CanvasComparison';

export const showCanvasComparison = (referenceId: string) => {
  const id = 'canvas-comparison';

  if (isIdExist(id)) return;

  closeCanvasChooser();
  // The menu item disappears. Give DialogContext a stable opener for keyboard focus return.
  document.getElementById('active-canvas-chip')?.focus({ preventScroll: true });
  addDialogComponent(id, <CanvasComparison onClose={() => popDialogById(id)} referenceId={referenceId} />);
};
