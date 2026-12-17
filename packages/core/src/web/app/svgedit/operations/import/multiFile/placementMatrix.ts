import type { DesignGeometry, DesignPlacement } from './layout';

// Preview and installation both position the upper left of the post-rotation bounds.
export function placementMatrix(box: DesignGeometry, placement: DesignPlacement): DOMMatrix {
  const { rotation, x, y } = placement;
  const { height, width } = box;
  const turnsSideways = rotation % 180 !== 0;

  return new DOMMatrix()
    .translate(x + (turnsSideways ? height : width) / 2, y + (turnsSideways ? width : height) / 2)
    .rotate(rotation)
    .translate(-box.x - width / 2, -box.y - height / 2);
}
