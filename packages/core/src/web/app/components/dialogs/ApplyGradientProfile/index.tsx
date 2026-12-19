import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import ApplyGradientProfile from './ApplyGradientProfile';

export const showApplyGradientProfile = (elem: SVGElement) => {
  const id = 'apply-gradient-profile-dialog';

  if (isIdExist(id)) return;

  addDialogComponent(id, <ApplyGradientProfile elem={elem} onClose={() => popDialogById(id)} />);
};
