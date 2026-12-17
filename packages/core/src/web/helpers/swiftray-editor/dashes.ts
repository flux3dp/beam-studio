import { SVGPathData as SVG } from 'svg-pathdata';

import type { DashOutline, DashResult, Engine } from './engine';

type Arc = Extract<SVG['commands'][number], { type: typeof SVG.ARC }>;

const stride = 7;
const degrees = Math.PI / 180;
const coordinate = (value: number) => Math.round(value * 1e6) / 1e6;

// Quarter-circle cubics accumulate visible phase error around large circles.
// Limit the sweep to 30 degrees and preserve the exact SVG endpoint.
function appendArc(records: number[], arc: Arc) {
  const sweep = arc.phi2! - arc.phi1!;
  const pieces = Math.ceil(Math.abs(sweep) / 30);

  if (!Number.isFinite(pieces) || pieces < 1 || pieces > 12) throw new Error('Invalid dash arc');

  const rotation = arc.xRot * degrees;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const step = (sweep * degrees) / pieces;
  const handle = (4 / 3) * Math.tan(step / 4);
  const point = (angle: number, tangent: number) => {
    const x = arc.rX * (Math.cos(angle) - tangent * Math.sin(angle));
    const y = arc.rY * (Math.sin(angle) + tangent * Math.cos(angle));

    records.push(arc.cX! + cos * x - sin * y, arc.cY! + sin * x + cos * y);
  };

  for (let i = 0; i < pieces; i++) {
    const angle = arc.phi1! * degrees + i * step;

    point(angle, handle);
    point(angle + step, -handle);

    if (i + 1 === pieces) records.push(arc.x, arc.y);
    else point(angle + step, 0);

    records.push(1);
  }
}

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
      if (command.x !== x || command.y !== y) appendArc(records, command);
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
