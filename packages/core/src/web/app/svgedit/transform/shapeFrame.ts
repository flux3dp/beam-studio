import { getTransformList } from './transformlist';

function placement(elem: SVGElement): null | SVGMatrix {
  const list = getTransformList(elem as SVGGraphicsElement);

  if (!list?.numberOfItems) return null;

  return list.numberOfItems === 1 ? list.getItem(0).matrix : window.svgedit.math.transformListToTransform(list).matrix;
}

export function ellipseCenter(elem: SVGElement, matrix = placement(elem)) {
  const cx = Number(elem.getAttribute('cx'));
  const cy = Number(elem.getAttribute('cy'));

  if (!matrix) return { cx, cy };

  const { a, b, c, d, e, f } = matrix;

  return { cx: a * cx + c * cy + e, cy: b * cx + d * cy + f };
}

// A rotated SVG can have an external pivot. Move it by the same amount
// as the frame center, keeping the exact original transform for history.
function shiftPivot(elem: SVGElement, dx: number, dy: number): null | string {
  const list = getTransformList(elem as SVGGraphicsElement);

  if (list?.numberOfItems !== 1) return null;

  const rotation = list.getItem(0);

  if (rotation.type !== 4 || !(rotation.angle % 360)) return null;

  const { e, f } = rotation.matrix;
  const cot = 1 / Math.tan((rotation.angle * Math.PI) / 360);
  const cx = (e - cot * f) / 2 + dx;
  const cy = (f + cot * e) / 2 + dy;

  return `rotate(${rotation.angle} ${cx} ${cy})`;
}

export function rotatedRectAttributes(elem: SVGElement, key: string, value: number) {
  const delta = value - Number(elem.getAttribute(key));
  const offset = key === 'width' || key === 'height' ? delta / 2 : delta;
  const horizontal = key === 'x' || key === 'width';
  const transform = shiftPivot(elem, horizontal ? offset : 0, horizontal ? 0 : offset);

  return transform ? { [key]: String(value), transform } : null;
}

export function moveEllipseCenter(elem: SVGElement, key: string, value: number): null | Record<string, string> {
  const matrix = placement(elem);

  if (!matrix || !(matrix.a * matrix.d - matrix.b * matrix.c)) return null;

  const { cx, cy } = ellipseCenter(elem, matrix);
  const dx = key === 'cx' ? value - cx : 0;
  const dy = key === 'cy' ? value - cy : 0;
  const transform = shiftPivot(elem, dx, dy);

  if (transform) return { [key]: String(Number(elem.getAttribute(key)) + dx + dy), transform };

  const { a, b, c, d } = matrix.inverse();

  return {
    cx: String(Number(elem.getAttribute('cx')) + a * dx + c * dy),
    cy: String(Number(elem.getAttribute('cy')) + b * dx + d * dy),
  };
}

export function rectangleScale(elem: SVGElement) {
  const matrix = placement(elem);

  return {
    x: matrix ? Math.hypot(matrix.a, matrix.b) || 1 : 1,
    y: matrix ? Math.hypot(matrix.c, matrix.d) || 1 : 1,
  };
}
