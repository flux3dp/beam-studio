import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import SelectedSvg from './SelectedSvg';

const id = 'export-selected-svg';

export const showSelectedSvg = (canvas: ISVGCanvas, target: SVGElement) => {
  if (isIdExist(id)) return;

  addDialogComponent(id, <SelectedSvg canvas={canvas} onClose={() => popDialogById(id)} target={target} />);
};
