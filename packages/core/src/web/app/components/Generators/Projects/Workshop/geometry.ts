import paper from 'paper';

import { roundedRect } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { SCENE_PER_MM } from '../../../dialogs/RecipeGenerator/constants';
import type { Plan } from '../types';

export const gap = 3;
export const rect = (x: number, y: number, width: number, height: number, radius = 0): paper.Path =>
  roundedRect({ height, width, x, y }, radius);

export const contour = (pathData: string): paper.Path => new paper.Path({ insert: false, pathData: pathData + 'Z' });

// All geometry stays in mm until the last step. Derive the footprint from the parts, including tabs.
export const plan = (parts: paper.Path[], holes: paper.Path[] = [], marks: paper.PathItem[] = []): Plan => {
  const widthMm = Math.max(...parts.map(({ bounds }) => bounds.right));
  const heightMm = Math.max(...parts.map(({ bounds }) => bounds.bottom));
  const origin = new paper.Point(0, 0);
  const serialize = (item: paper.PathItem) => {
    item.scale(SCENE_PER_MM, origin);

    return item.pathData;
  };

  return { cut: [...holes, ...parts].map(serialize), engrave: marks.map(serialize), heightMm, widthMm };
};
