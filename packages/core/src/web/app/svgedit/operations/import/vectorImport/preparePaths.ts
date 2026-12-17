import { SVGPathData } from 'svg-pathdata';

import { prepareFlatPath } from '../../../utils/preparedPath';
import { cornerAttribute } from '../../../vertexCorners/model';

type Matrix = Pick<DOMMatrix, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>;
type TransformPoint = (x: number, y: number, matrix: Matrix) => { x: number; y: number };

/**
 * The divider emits absolute coordinates with a single matrix. In this subset the two
 * five-place convertPath passes cannot change a coordinate. Do fixEnd and remapElement
 * together, without creating observable path segment lists or measuring detached paths.
 * Leave all other syntax to the editor, including relative commands and arcs.
 */
export function remapDividedPath(d: string, matrix: Matrix, transformPoint: TransformPoint): null | string {
  if (!d.startsWith('M') || /[^MLCZz0-9.,\s-]|\.\d{5}|\d{7}/.test(d)) return null;

  const { a, b, c, d: scaleY, e, f } = matrix;

  if (b !== 0 || c !== 0 || a <= 0 || scaleY <= 0 || (a === 1 && scaleY === 1)) return null;

  // Copy the six native SVGMatrix properties once per path.
  const m = { a, b, c, d: scaleY, e, f };
  const pair = (x: number, y: number) => {
    const point = transformPoint(x, y, m);

    return `${point.x},${point.y} `;
  };

  let commands;

  try {
    commands = SVGPathData.parse(d);
  } catch {
    return null;
  }

  let result = '';
  let start = '';
  let startX = 0;
  let startY = 0;
  let atStart = false;

  for (const cmd of commands) {
    if (cmd.type === SVGPathData.CLOSE_PATH) {
      if (!start) return null;

      if (!atStart) result += `L${start}`;

      result += 'z';
      start = '';
      continue;
    }

    if (cmd.type === SVGPathData.MOVE_TO) {
      startX = cmd.x;
      startY = cmd.y;
      start = pair(startX, startY);
      result += `M${start}`;
    } else if (cmd.type === SVGPathData.LINE_TO) {
      result += `L${pair(cmd.x, cmd.y)}`;
    } else if (cmd.type === SVGPathData.CURVE_TO) {
      result += `C${pair(cmd.x1, cmd.y1)}${pair(cmd.x2, cmd.y2)}${pair(cmd.x, cmd.y)}`;
    } else {
      return null;
    }

    atStart = cmd.x === startX && cmd.y === startY;
  }

  // fixEnd drops a trailing move. Keep that and malformed paths on the standard path.
  return commands.at(-1)?.type === SVGPathData.MOVE_TO ? null : result;
}

function normalize(path: SVGPathElement, transformPoint: TransformPoint): boolean {
  if (path.hasAttribute(cornerAttribute) || path.hasAttribute('data-textpath')) return false;

  const transforms = path.transform?.baseVal;

  if (transforms?.numberOfItems !== 1) return false;

  const transform = transforms.getItem(0);

  if (transform.type !== 1) return false;

  const result = remapDividedPath(path.getAttribute('d') ?? '', transform.matrix, transformPoint);

  if (!result) return false;

  path.setAttribute('d', result);
  path.removeAttribute('transform');

  return true;
}

/** Only runs on a detached, sanitized import. Give rendering a turn during long batches. */
export async function prepareDividedPaths(
  paths: HTMLCollectionOf<SVGPathElement>,
  fallback: (path: SVGPathElement) => void,
  isCurrent: () => boolean,
  transformPoint: TransformPoint,
): Promise<void> {
  let deadline = performance.now() + 16;

  for (const path of paths) {
    // Only large, untransformed paths warrant interrupting work mid-path.
    if (
      !path.hasAttribute('transform') &&
      !path.hasAttribute(cornerAttribute) &&
      !path.hasAttribute('data-textpath') &&
      (path.getAttribute('d')?.length ?? 0) >= 65536
    ) {
      if (!(await prepareFlatPath(path, isCurrent))) fallback(path);

      if (!isCurrent()) return;
    } else if (!normalize(path, transformPoint)) {
      fallback(path);
    }

    if (performance.now() >= deadline) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));

      if (!isCurrent()) return;

      deadline = performance.now() + 16;
    }
  }
}
