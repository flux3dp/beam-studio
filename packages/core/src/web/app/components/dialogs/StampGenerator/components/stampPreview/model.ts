import type paper from 'paper';
import { Vector3 } from 'three';

import type { StampSurface } from './surface';
import { dimensions, paintSurface } from './surface';

export function buildModel(props: StampSurface) {
  const { flipHorizontal, shape } = props;
  const { height, mmPerUnit, width } = dimensions(shape, props.sizeRatio);
  const { center } = shape.bounds;
  // buildStampShape always extracts one outer Path, including for compound template rings.
  const cut = shape.cut as paper.Path;
  const outline = cut.curves.flatMap((curve) => {
    const divisions = curve.isStraight() ? 1 : 32;

    return Array.from({ length: divisions }, (_, i) => {
      const point = curve.getPointAtTime(i / divisions);

      return new Vector3((point.x - center.x) * (flipHorizontal ? -1 : 1), point.y - center.y, 0).multiplyScalar(
        mmPerUnit,
      );
    });
  });

  if (cut.clockwise === flipHorizontal) outline.reverse();

  const surface = document.createElement('canvas');

  paintSurface(surface, props, 'die');

  return { height, outline, surface, width };
}
