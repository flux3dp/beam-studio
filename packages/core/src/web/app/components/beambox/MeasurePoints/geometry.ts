import { dpmm } from '@core/app/actions/beambox/constant';
import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { isTransparentPaint } from '@core/helpers/color/isTransparentPaint';

export interface Point {
  x: number;
  y: number;
}

export interface PickedPoint extends Point {
  snapped: boolean;
}

type Matrix = Pick<DOMMatrix, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>;

const tolerance = 1e-7;

export const samePoint = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < tolerance;

export const project = (matrix: Matrix, point: Point): Point => ({
  x: matrix.a * point.x + matrix.c * point.y + matrix.e,
  y: matrix.b * point.x + matrix.d * point.y + matrix.f,
});

// Some Chromium versions return legacy SVGMatrix objects. Avoid mutating a live SVG transform list.
export function screenMatrix(element: SVGGraphicsElement) {
  const matrix = element.getScreenCTM();

  if (!matrix) return null;

  const { a, b, c, d, e, f } = matrix;
  const determinant = a * d - b * c;

  return determinant && [determinant, e, f].every(Number.isFinite) ? matrix : null;
}

function unproject({ a, b, c, d, e, f }: Matrix, point: Point): Point {
  const determinant = a * d - b * c;
  const x = point.x - e;
  const y = point.y - f;

  return { x: (d * x - c * y) / determinant, y: (a * y - b * x) / determinant };
}

function visible(element: Element) {
  if (element.matches('[display="none"],[opacity="0"],[visibility="hidden"],[visibility="collapse"]')) return false;

  const style = getComputedStyle(element);

  if (style.display === 'none' || ['collapse', 'hidden'].includes(style.visibility) || style.opacity === '0') {
    return false;
  }

  if (element.matches('line, rect')) {
    const fill = style.fill || element.getAttribute('fill');
    const filled =
      element.localName === 'rect' &&
      !isTransparentPaint(fill) &&
      Number.parseFloat(style.fillOpacity || element.getAttribute('fill-opacity') || '1') > 0;

    if (filled) return true;

    const stroke = style.stroke || element.getAttribute('stroke');

    if (
      isTransparentPaint(stroke) ||
      Number.parseFloat(style.strokeOpacity || element.getAttribute('stroke-opacity') || '1') === 0 ||
      Number.parseFloat(style.strokeWidth || element.getAttribute('stroke-width') || '1') === 0
    ) {
      return false;
    }
  }

  return true;
}

/** The only group we look inside besides a layer is the editor's transient multi-selection. */
export function collectAnchors(content: SVGSVGElement, matrix: Matrix): Point[] {
  const anchors: Point[] = [];

  for (const group of content.children) {
    if (!group.matches('g.layer, g[data-tempgroup="true"]')) continue;

    if ((group.classList.contains('layer') && !isLayerOnCanvas(group)) || !visible(group)) continue;

    for (const child of group.children) {
      if (!child.matches('rect, line') || child.hasAttribute('data-imageborder') || !visible(child)) continue;

      const shape = child as SVGLineElement | SVGRectElement;
      const local = screenMatrix(shape);

      if (!local) continue;

      const toDocument = (x: number, y: number) => unproject(matrix, project(local, { x, y }));

      if ('x1' in shape) {
        const { x1, x2, y1, y2 } = shape;
        const a = toDocument(x1.baseVal.value, y1.baseVal.value);
        const b = toDocument(x2.baseVal.value, y2.baseVal.value);

        if (!samePoint(a, b)) anchors.push(a, b);
      } else {
        const { rx, ry, style } = shape;
        const effectiveX = shape.hasAttribute('rx') ? rx : ry;
        const effectiveY = shape.hasAttribute('ry') ? ry : rx;

        // One omitted radius inherits the other. An explicit zero on either
        // axis makes a square corner, even when the other radius is positive.
        if (effectiveX.baseVal.value && effectiveY.baseVal.value) continue;

        const frame =
          style.width || style.height || style.getPropertyValue('x') || style.getPropertyValue('y')
            ? shape.getBBox()
            : null;
        const width = frame?.width ?? shape.width.baseVal.value;
        const height = frame?.height ?? shape.height.baseVal.value;

        if (width <= 0 || height <= 0) continue;

        const left = frame?.x ?? shape.x.baseVal.value;
        const top = frame?.y ?? shape.y.baseVal.value;
        const right = left + width;
        const bottom = top + height;
        const a = toDocument(left, top);
        const b = toDocument(right, top);
        const c = toDocument(left, bottom);

        // Rotated or skewed bounding boxes do not supply rectangle corners.
        if (Math.abs(b.y - a.y) > tolerance || Math.abs(c.x - a.x) > tolerance || b.x <= a.x || c.y <= a.y) continue;

        anchors.push(a, b, c, toDocument(right, bottom));
      }
    }
  }

  return anchors;
}

export function pickPoint(anchors: Point[], matrix: Matrix, cursor: Point): 'ambiguous' | PickedPoint {
  let best = 6 ** 2;
  let nearest: Point | undefined;
  let tied = false;

  for (const anchor of anchors) {
    const { x, y } = project(matrix, anchor);
    const squared = (x - cursor.x) ** 2 + (y - cursor.y) ** 2;

    if (squared > best + tolerance) continue;

    if (nearest && Math.abs(squared - best) < tolerance) {
      if (!samePoint(nearest, anchor)) tied = true;
    } else {
      nearest = anchor;
      best = squared;
      tied = false;
    }
  }

  if (tied) return 'ambiguous';

  return { ...(nearest ?? unproject(matrix, cursor)), snapped: Boolean(nearest) };
}

export function readDistance(a: PickedPoint, b: PickedPoint, inch: boolean) {
  const factor = dpmm * (inch ? 25.4 : 1);
  const digits = inch ? 4 : 2;
  const suffix = inch ? ' in' : ' mm';
  const x = (b.x - a.x) / factor;
  const y = (b.y - a.y) / factor;
  const fixed = (value: number) => (value + Number.EPSILON * value).toFixed(digits);
  const signed = (value: number) => {
    const rounded = fixed(Math.abs(value));

    if (Number(rounded) === 0) return rounded + suffix;

    return (value > 0 ? '+' : '-') + rounded + suffix;
  };
  const distance = fixed(Math.hypot(x, y));
  const length = Number(distance) === 0 && !samePoint(a, b) ? '< ' + (inch ? '0.0001' : '0.01') : distance;

  return { distance: (a.snapped && b.snapped ? '' : '≈ ') + length + suffix, x: signed(x), y: signed(y) };
}
