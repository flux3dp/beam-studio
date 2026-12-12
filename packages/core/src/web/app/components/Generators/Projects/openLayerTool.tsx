import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import type { LayerTool } from './layerTools';

export const loadLayerTool = async (id: LayerTool['id']) => {
  const { default: Dialog } =
    id === 'layered-cutting' ? await import('../LayeredCutting') : await import('../ModelSlicer');

  return () => {
    if (!isIdExist(id)) addDialogComponent(id, <Dialog onClose={() => popDialogById(id)} />);
  };
};
