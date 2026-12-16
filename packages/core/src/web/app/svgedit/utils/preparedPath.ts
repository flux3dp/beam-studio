import { SVGPathData as SVG } from 'svg-pathdata';

import { rememberMappedCorners } from '../vertexCorners/model';

import { absoluteCommands } from './absolutePath';

// Only a byte-for-byte unchanged path can skip copyElem's WebKit reconversion.
const prepared = new WeakMap<Element, string>();

export function copyPreparedPath(source: Element, copy: Element): boolean {
  const d = prepared.get(source);

  if (!d || source.getAttribute('d') !== d || copy.getAttribute('d') !== d) return false;

  prepared.set(copy, d);

  return true;
}

type Matrix = Pick<DOMMatrix, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>;
type TransformPoint = (x: number, y: number, matrix: Matrix) => { x: number; y: number };

/** Apply the same point mapping and spacing as remapElement, without a live pathSegList. */
export function remapPreparedPath(path: Element, matrix: Matrix, transformPoint: TransformPoint): boolean {
  const d = prepared.get(path);

  if (!d || path.getAttribute('d') !== d) return false;

  const { a, b, c, d: scaleY, e, f } = matrix;
  const m = { a, b, c, d: scaleY, e, f };
  const commands: SVG['commands'] = [];
  let result = '';

  for (const cmd of absoluteCommands(d)) {
    if (!cmd) return false;

    commands.push(cmd);

    if (cmd.type === SVG.CLOSE_PATH) {
      result += 'z';
      continue;
    }

    if (cmd.type === SVG.CURVE_TO) {
      const first = transformPoint(cmd.x1, cmd.y1, m);
      const second = transformPoint(cmd.x2, cmd.y2, m);

      cmd.x1 = first.x;
      cmd.y1 = first.y;
      cmd.x2 = second.x;
      cmd.y2 = second.y;
      result += `C${first.x},${first.y} ${second.x},${second.y} `;
    } else {
      result += cmd.type === SVG.MOVE_TO ? 'M' : 'L';
    }

    const point = transformPoint(cmd.x, cmd.y, m);

    cmd.x = point.x;
    cmd.y = point.y;
    result += `${point.x},${point.y} `;
  }

  prepared.delete(path);
  path.setAttribute('d', result);
  rememberMappedCorners(path, result, commands);

  return true;
}

const rounded = (n: number) => Number(n.toFixed(5));

/** Combine both convertPath passes and fixEnd on untransformed divider output. */
export async function prepareFlatPath(path: SVGPathElement, isCurrent: () => boolean): Promise<boolean> {
  const d = path.getAttribute('d');

  if (!d?.startsWith('M')) return false;

  let curX = 0;
  let curY = 0;
  let startX = 0;
  let startY = 0;
  let start = '';
  let end = '';
  let result = '';
  let trailingMove = false;
  let count = 0;
  let deadline = performance.now() + 16;

  for (const cmd of absoluteCommands(d)) {
    if (!cmd) return false;

    // A whole drawing can be a single path. Yield inside that path, too.
    if (++count % 4096 === 0 && performance.now() >= deadline) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));

      if (!isCurrent()) return true;

      deadline = performance.now() + 16;
    }

    trailingMove = cmd.type === SVG.MOVE_TO;

    if (cmd.type === SVG.CLOSE_PATH) {
      if (end !== start) result += `L${start}`;

      result += 'z';
      curX = startX;
      curY = startY;
      continue;
    }

    // convertPath subtracts and re-adds the unrounded previous endpoint even
    // for absolute coordinates. Preserve that operation order at half steps.
    if (cmd.type === SVG.CURVE_TO) {
      result += `C${rounded(cmd.x1 - curX + curX)},${rounded(cmd.y1 - curY + curY)} `;
      result += `${rounded(cmd.x2 - curX + curX)},${rounded(cmd.y2 - curY + curY)} `;
    } else {
      result += cmd.type === SVG.MOVE_TO ? 'M' : 'L';
    }

    curX = cmd.x - curX + curX;
    curY = cmd.y - curY + curY;
    end = `${rounded(curX)},${rounded(curY)}`;

    if (cmd.type === SVG.MOVE_TO) {
      startX = curX;
      startY = curY;
      start = end;
    }

    result += end;
  }

  if (trailingMove) return false;

  path.setAttribute('d', result);
  prepared.set(path, result);

  return true;
}
