import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import GradientCalibration from './GradientCalibration';

export const showGradientCalibrationGenerator = () => {
  const id = 'gradient-calibration';

  if (isIdExist(id)) return;

  addDialogComponent(id, <GradientCalibration onClose={() => popDialogById(id)} />);
};
