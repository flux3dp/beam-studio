type Point = { x: number; y: number };
type Box = { height: number; width: number; x: number; y: number };

interface DrawBoxOptions {
  /** draw from the press point as the centre (Alt / Option) */
  fromCenter?: boolean;
  /** make a square or circle using the larger drag distance (Shift) */
  isSquare?: boolean;
  /** auto-align snapping, ignored when isSquare is set */
  snap?: (x: number, y: number) => number[];
}

/**
 * Box of a rectangle or oval being drawn from the press point `start` to the pointer `current`.
 * By default the press point is one corner; with fromCenter it is the centre.
 */
export const getDrawBox = (start: Point, current: Point, { fromCenter, isSquare, snap }: DrawBoxOptions = {}): Box => {
  let { x, y } = current;

  if (fromCenter) {
    if (!isSquare && snap) [x, y] = snap(x, y);

    let width = 2 * Math.abs(x - start.x);
    let height = 2 * Math.abs(y - start.y);

    if (isSquare) {
      width = Math.max(width, height);
      height = width;
    }

    return { height, width, x: start.x - width / 2, y: start.y - height / 2 };
  }

  let width = Math.abs(x - start.x);
  let height = Math.abs(y - start.y);
  let newX: number;
  let newY: number;

  if (isSquare) {
    width = Math.max(width, height);
    height = width;
    newX = start.x < x ? start.x : start.x - width;
    newY = start.y < y ? start.y : start.y - height;
  } else {
    newX = Math.min(start.x, x);
    newY = Math.min(start.y, y);
  }

  if (!isSquare && snap) {
    [newX, newY] = snap(newX, newY);

    // because we don't want to change the width and height of the element
    width = Math.max(Math.abs(newX - start.x), Math.abs(newX - x));
    height = Math.max(Math.abs(newY - start.y), Math.abs(newY - y));
  }

  return { height, width, x: newX, y: newY };
};

/**
 * Oval being drawn, as the ellipse inscribed in the drawn box
 */
export const getDrawEllipse = (
  start: Point,
  current: Point,
  options?: DrawBoxOptions,
): { cx: number; cy: number; rx: number; ry: number } => {
  const { height, width, x, y } = getDrawBox(start, current, options);

  return { cx: x + width / 2, cy: y + height / 2, rx: width / 2, ry: height / 2 };
};
