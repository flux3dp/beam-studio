import { SVGPathData } from 'svg-pathdata';

// Node edits can change a path's local center. Translate the coordinates
// into the new pivot's frame without moving any point in world space.
export function centerRotation(path: SVGPathElement) {
  const list = path.transform?.baseVal;

  if (list?.numberOfItems !== 1) return null;

  const rotation = list.getItem(0);

  if (rotation.type !== 4) return null;

  const { a, b, c, d, e, f } = rotation.matrix;
  const box = path.getBBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const cx = a * x + c * y + e;
  const cy = b * x + d * y + f;

  if (Math.hypot(cx - x, cy - y) < 1e-5) return null;

  return {
    d: new SVGPathData(path.getAttribute('d')!).translate(cx - x, cy - y).encode(),
    transform: `rotate(${rotation.angle} ${cx} ${cy})`,
  };
}
