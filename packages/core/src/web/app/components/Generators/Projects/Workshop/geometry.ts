import paper from 'paper';

import { engraving, mark, roundedRect } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { SCENE_PER_MM } from '../../../dialogs/RecipeGenerator/constants';
import { part } from '../parts';
import type { Plan } from '../types';

export const gap = 3;
export const rect = (x: number, y: number, width: number, height: number, radius = 0): paper.Path =>
  roundedRect({ height, width, x, y }, radius);

export const contour = (pathData: string): paper.Path => new paper.Path({ insert: false, pathData: pathData + 'Z' });

// Rotation is about the drilled hole. Assembly Lab expects the centre of the
// cutout, so carry that centre along the same arc while preserving the pivot.
export function swivel(
  name: string,
  cuts: number[],
  stock: number,
  level: number,
  [x, y]: [number, number],
  angle: number,
) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);

  return part(
    name,
    cuts,
    stock,
    [x - c * x + s * y, y - s * x - c * y, (level + 0.5) * stock],
    [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)],
  );
}

// All geometry stays in mm until the last step. Derive the footprint from the parts, including tabs.
export const plan = (
  parts: paper.Path[],
  holes: paper.Path[] = [],
  marks: paper.PathItem[] = [],
  rotated = false,
): Plan => {
  const widthMm = Math.max(...parts.map(({ bounds }) => bounds.right));
  const heightMm = Math.max(...parts.map(({ bounds }) => bounds.bottom));
  const origin = new paper.Point(0, 0);
  const serialize = (item: paper.PathItem) => {
    item.scale(SCENE_PER_MM, origin);

    return item.pathData;
  };

  return {
    cut: [...holes, ...parts].map(serialize),
    ...engraving(
      marks.map((item) => {
        item.scale(SCENE_PER_MM, origin);

        return mark(item, rotated);
      }),
    ),
    heightMm,
    widthMm,
  };
};
