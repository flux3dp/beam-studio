/**
 * Geometry of the circular array (pure functions, no DOM).
 *
 * Angles are in degrees and follow SVG `rotate()`: with the y axis pointing down, a positive angle turns
 * clockwise on screen, the same way the object panel's rotation field does.
 */

export interface Point {
  x: number;
  y: number;
}

/** The center and two transformed radius vectors describe an affine ellipse. */
export type CircularOutline = Point[] | { center: Point; u: Point; v: Point };

export interface Rect {
  height: number;
  width: number;
  x: number;
  y: number;
}

export const CIRCULAR_ARRAY_MIN_COUNT = 2;
export const CIRCULAR_ARRAY_MAX_COUNT = 360;

const EPSILON = 1e-9;

/** True when the range is a whole, non-zero number of turns (e.g. 360, -360, 720) */
export const isFullTurn = (range: number): boolean => {
  if (!Number.isFinite(range) || Math.abs(range) < EPSILON) return false;

  const turns = range / 360;

  return Math.abs(turns - Math.round(turns)) < EPSILON;
};

export const isValidCircularCount = (count: null | number | undefined): count is number =>
  typeof count === 'number' &&
  Number.isInteger(count) &&
  count >= CIRCULAR_ARRAY_MIN_COUNT &&
  count <= CIRCULAR_ARRAY_MAX_COUNT;

/**
 * Rotation offsets, relative to the original, of objects 2..count (the original is object 1 and does not
 * move). A full turn spreads the objects evenly without putting the last one on top of the original;
 * any other range puts the last object on the end angle.
 * The start angle is where the original is, so only `endAngle - startAngle` matters.
 */
export const getCircularArrayAngles = ({
  count,
  endAngle,
  startAngle,
}: {
  count: number;
  endAngle: number;
  startAngle: number;
}): number[] => {
  if (!isValidCircularCount(count) || !Number.isFinite(startAngle) || !Number.isFinite(endAngle)) return [];

  const range = endAngle - startAngle;
  const step = isFullTurn(range) ? range / count : range / (count - 1);

  return Array.from({ length: count - 1 }, (_, i) => (i + 1) * step);
};

/** Rotate a point about a centre by an angle in degrees (clockwise on screen when positive) */
export const rotatePoint = (point: Point, center: Point, angle: number): Point => {
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = point.x - center.x;
  const dy = point.y - center.y;

  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
};

/** Normalise an angle to (-180, 180], the range the rotation field shows */
export const normalizeAngle = (angle: number): number => {
  let result = angle % 360;

  if (result > 180) result -= 360;

  if (result <= -180) result += 360;

  // avoid -0 and float noise such as 89.99999999999999
  const rounded = Math.round(result * 1e9) / 1e9;

  return rounded === 0 ? 0 : rounded;
};

/** The four corners of an axis-aligned box */
export const getRectCorners = ({ height, width, x, y }: Rect): Point[] => [
  { x, y },
  { x: x + width, y },
  { x, y: y + height },
  { x: x + width, y: y + height },
];

/**
 * Bounding box of the original plus all copies, without measuring the canvas.
 * Each outline contains either transformed vertices or the axes of an ellipse.
 */
export const getCircularArrayBounds = ({
  angles,
  center,
  rotateCopies,
  selectionCenter,
  shapes,
}: {
  angles: number[];
  center: Point;
  rotateCopies: boolean;
  selectionCenter: Point;
  shapes: CircularOutline[];
}): null | Rect => {
  // The size line is rendered even when the copy limit blocks creation.
  // Accumulate bounds without passing thousands of corners as arguments.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const include = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };

  const includeTurn = (cos: number, sin: number) => {
    for (const shape of shapes) {
      if (Array.isArray(shape)) {
        for (const point of shape) {
          const dx = point.x - center.x;
          const dy = point.y - center.y;

          include(center.x + dx * cos - dy * sin, center.y + dx * sin + dy * cos);
        }
      } else {
        const { center: p, u, v } = shape;
        const x = center.x + (p.x - center.x) * cos - (p.y - center.y) * sin;
        const y = center.y + (p.x - center.x) * sin + (p.y - center.y) * cos;
        const rx = Math.hypot(u.x * cos - u.y * sin, v.x * cos - v.y * sin);
        const ry = Math.hypot(u.x * sin + u.y * cos, v.x * sin + v.y * cos);

        include(x - rx, y - ry);
        include(x + rx, y + ry);
      }
    }
  };

  includeTurn(1, 0);

  if (minX === Infinity) return null;

  const left = minX,
    right = maxX,
    top = minY,
    bottom = maxY;

  for (const angle of angles) {
    if (rotateCopies) {
      const radians = (angle * Math.PI) / 180;

      includeTurn(Math.cos(radians), Math.sin(radians));
    } else {
      const moved = rotatePoint(selectionCenter, center, angle);
      const dx = moved.x - selectionCenter.x;
      const dy = moved.y - selectionCenter.y;

      include(left + dx, top + dy);
      include(right + dx, bottom + dy);
    }
  }

  return { height: maxY - minY, width: maxX - minX, x: minX, y: minY };
};
