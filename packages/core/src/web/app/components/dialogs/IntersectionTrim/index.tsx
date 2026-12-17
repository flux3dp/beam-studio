import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import { IntersectionTrim } from './IntersectionTrim';
import { captureTrim } from './session';

export function showIntersectionTrim(group: SVGElement) {
  const id = 'trim-intersections-modal';

  if (isIdExist(id)) return;

  const session = captureTrim(group);

  if (session) addDialogComponent(id, <IntersectionTrim onClose={() => popDialogById(id)} session={session} />);
}
