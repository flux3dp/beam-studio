import { SVGPathData as SVG } from 'svg-pathdata';

import { emitArcCubics } from '../path/arcCubics';

import type { DashOutline, DashResult, Engine } from './engine';

const stride = 7;
const coordinate = (value: number) => Math.round(value * 1e6) / 1e6;

function segment(engine: Engine, { matrix, offset, pattern, source }: DashOutline): null | string {
  if (source.length > 16 * 1024 * 1024) throw new Error('Large dash input');

  const { commands } = new SVG(source).toAbs().normalizeHVZ(false).normalizeST().qtToC().annotateArcs();
  const [a, b, c, d] = matrix;
  const output: string[] = [];
  const records: number[] = [];
  let startX = 0;
  let startY = 0;
  let x = 0;
  let y = 0;

  // A close ends a subpath even when no explicit moveto follows it.
  const flush = (closed: boolean) => {
    if (!records.length) return true;

    const ptr = engine.dashInput(records.length / stride, pattern.length);

    if (!ptr) throw new Error('Dash buffer unavailable');

    const input = new Float64Array(engine.memory.buffer, ptr, records.length + pattern.length);

    input.set(records);
    input.set(pattern, records.length);
    records.length = 0;

    const size = engine.dashPath(startX, startY, a, b, c, d, offset, Number(closed));

    if (size === -2) return false;

    if (size < 0) throw new Error('Invalid dash path');

    // Allocation may grow the heap and detach previous views.
    const result = new Float64Array(engine.memory.buffer, engine.dashOutput(), size * stride);
    const point = (i: number) => coordinate(result[i]) + ' ' + coordinate(result[i + 1]);

    for (let i = 0; i < result.length; i += stride) {
      const kind = result[i + 6];

      if (kind === 1) output.push('C' + point(i) + ' ' + point(i + 2) + ' ' + point(i + 4));
      else output.push((kind === 2 ? 'M' : 'L') + point(i + 4));
    }

    return true;
  };

  for (const command of commands) {
    if (command.type === SVG.CLOSE_PATH) {
      if (x !== startX || y !== startY) records.push(0, 0, 0, 0, startX, startY, 0);

      if (!flush(true)) return null;

      x = startX;
      y = startY;
      continue;
    }

    if (command.type === SVG.MOVE_TO) {
      if (!flush(false)) return null;

      startX = command.x;
      startY = command.y;
    } else if (command.type === SVG.LINE_TO) {
      records.push(0, 0, 0, 0, command.x, command.y, 0);
    } else if (command.type === SVG.CURVE_TO) {
      records.push(command.x1, command.y1, command.x2, command.y2, command.x, command.y, 1);
    } else if (command.type === SVG.ARC) {
      if (command.x !== x || command.y !== y) {
        emitArcCubics(command, (x1, y1, x2, y2, endX, endY) => records.push(x1, y1, x2, y2, endX, endY, 1));
      }
    } else {
      throw new Error('Unnormalized dash command');
    }

    x = command.x;
    y = command.y;
  }

  return flush(false) ? output.join('') : null;
}

export function dashOutlines(engine: Engine, outlines: DashOutline[]): DashResult {
  const results: string[] = [];

  for (const outline of outlines) {
    const d = segment(engine, outline);

    if (d === null) return 'dense';

    results.push(d);
  }

  return results;
}
