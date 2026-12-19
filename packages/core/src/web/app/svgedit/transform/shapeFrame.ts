import { hasRenderedTransform, renderedLocalMatrix } from '../utils/renderedLocalMatrix';

import { svgLength } from './svgLength';
import { getTransformList } from './transformlist';

function placement(elem: SVGElement): null | SVGMatrix {
  if (elem.tagName === 'ellipse' && hasRenderedTransform(elem) && elem.isConnected) return renderedLocalMatrix(elem);

  const list = getTransformList(elem as SVGGraphicsElement);

  if (!list?.numberOfItems) return null;

  return list.numberOfItems === 1 ? list.getItem(0).matrix : window.svgedit.math.transformListToTransform(list).matrix;
}

export function ellipseCenter(elem: SVGElement, matrix = placement(elem)) {
  const cx = svgLength(elem, 'cx');
  const cy = svgLength(elem, 'cy');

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

  const { x, y } = rotationPivot(rotation);

  return `rotate(${rotation.angle} ${x + dx} ${y + dy})`;
}

export function rotationPivot(rotation: SVGTransform) {
  const { e, f } = rotation.matrix;
  const cot = 1 / Math.tan((rotation.angle * Math.PI) / 360);

  return { x: (e - cot * f) / 2, y: (f + cot * e) / 2 };
}

export function rotatedRectAttributes(elem: SVGElement, key: string, value: number) {
  const delta = value - svgLength(elem, key);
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

  if (transform) return { [key]: String(svgLength(elem, key) + dx + dy), transform };

  const { a, b, c, d } = matrix.inverse();

  return {
    cx: String(svgLength(elem, 'cx') + a * dx + c * dy),
    cy: String(svgLength(elem, 'cy') + b * dx + d * dy),
  };
}

// A shear couples both SVG radii to each displayed dimension. Scale one
// row of the unrotated frame about its center so the opposite size stays put.
export function ellipseSizeAttributes(elem: SVGElement, key: string, factor: number, targetRadius?: number) {
  const list = getTransformList(elem as SVGGraphicsElement);
  // Match the inspector's unrotated frame. Scaling or translating before
  // rotate() must not turn a simple radius edit into a shear correction.
  let matrix: SVGMatrix | undefined;
  let rotationIndex = -1;

  for (let i = 0; list && i < list.numberOfItems; i++) {
    const item = list.getItem(i);

    if (item.type === 4 && rotationIndex === -1) {
      rotationIndex = i;
      continue;
    }

    matrix = matrix ? matrix.multiply(item.matrix) : item.matrix;
  }

  if (matrix && (matrix.b || matrix.c)) {
    const { a, b, c, d, e, f } = matrix;
    const { cx, cy } = ellipseCenter(elem, matrix);
    const sx = key === 'rx' ? factor : 1;
    const sy = key === 'ry' ? factor : 1;
    const values = [a * sx, b * sy, c * sx, d * sy, cx + sx * (e - cx), cy + sy * (f - cy)];

    const source = elem.getAttribute('transform') ?? '';

    if (rotationIndex > 0) {
      const center = ellipseCenter(elem);

      return { transform: `matrix(${sx} 0 0 ${sy} ${center.cx * (1 - sx)} ${center.cy * (1 - sy)}) ${source}` };
    }

    const rotation = source.match(/^\s*rotate\([^)]*\)/)?.[0];

    return { transform: (rotation ? rotation + ' ' : '') + 'matrix(' + values.join(' ') + ')' };
  }

  if (targetRadius !== undefined && elem.style.getPropertyValue(key)) {
    // The panel already measured the visible diameter. Invert the remaining
    // axis scale without another bounding-box read.
    const scale = matrix ? Math.abs(key === 'rx' ? matrix.a : matrix.d) : 1;
    const style = document.createElement('span').style;

    style.cssText = elem.style.cssText;
    style.removeProperty(key);

    return { [key]: String(targetRadius / scale), style: style.cssText || null };
  }

  return { [key]: String(svgLength(elem, key) * factor) };
}

export function rectangleScale(elem: SVGElement) {
  const matrix = placement(elem);

  return {
    x: matrix ? Math.hypot(matrix.a, matrix.b) || 1 : 1,
    y: matrix ? Math.hypot(matrix.c, matrix.d) || 1 : 1,
  };
}
