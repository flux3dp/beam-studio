import { SVGPathData as SVG } from 'svg-pathdata';

import type { Box, Field, Point } from './field';
import { subtract } from './field';

interface Segment {
  acceleration: number;
  at?: (t: number) => Point;
  end: Point;
  kind: 'close' | 'draw' | 'move';
  // L1 bounds of source derivatives in normalized selection coordinates.
  speed: number;
}

const l1 = (p: Point) => Math.abs(p.x) + Math.abs(p.y);
const mix = (a: Point, b: Point, t: number) => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });

export function preparePath(d: string, box: Box): Segment[] {
  const commands = new SVG(d)
    .toAbs()
    .normalizeST()
    .normalizeHVZ(false)
    .qtToC()
    .matrix(1 / box.width, 0, 0, 1 / box.height, -box.x / box.width, -box.y / box.height)
    .annotateArcs().commands;
  const segments: Segment[] = [];
  let start = { x: 0, y: 0 };
  let last = start;

  for (const cmd of commands) {
    const from = last;
    const end = 'x' in cmd && 'y' in cmd ? { x: cmd.x, y: cmd.y } : start;
    const kind = cmd.type === SVG.CLOSE_PATH ? 'close' : 'draw';

    if (cmd.type === SVG.MOVE_TO) {
      start = end;
      segments.push({ acceleration: 0, end, kind: 'move', speed: 0 });
    } else if (cmd.type === SVG.CURVE_TO) {
      const b = { x: cmd.x1, y: cmd.y1 };
      const c = { x: cmd.x2, y: cmd.y2 };
      const edges = [subtract(b, from), subtract(c, b), subtract(end, c)];

      segments.push({
        acceleration: 6 * Math.max(l1(subtract(edges[1], edges[0])), l1(subtract(edges[2], edges[1]))),
        at: (t) => mix(mix(mix(from, b, t), mix(b, c, t), t), mix(mix(b, c, t), mix(c, end, t), t), t),
        end,
        kind,
        speed: 3 * Math.max(...edges.map(l1)),
      });
    } else if (cmd.type === SVG.ARC && (from.x !== end.x || from.y !== end.y)) {
      const rad = Math.PI / 180;
      const angle = cmd.xRot * rad;
      const sweep = (cmd.phi2! - cmd.phi1!) * rad;
      const radius = Math.SQRT2 * Math.max(cmd.rX, cmd.rY);

      segments.push({
        acceleration: radius * sweep ** 2,
        at: (t) => {
          const phi = cmd.phi1! * rad + t * sweep;
          const x = cmd.rX * Math.cos(phi);
          const y = cmd.rY * Math.sin(phi);

          return {
            x: cmd.cX! + x * Math.cos(angle) - y * Math.sin(angle),
            y: cmd.cY! + x * Math.sin(angle) + y * Math.cos(angle),
          };
        },
        end,
        kind,
        speed: radius * Math.abs(sweep),
      });
    } else {
      segments.push({ acceleration: 0, at: (t) => mix(from, end, t), end, kind, speed: l1(subtract(end, from)) });
    }

    last = end;
  }

  return segments;
}

export function mapPath(segments: Segment[], field: Field, tolerance = 0.2): string {
  if (!(tolerance > 0 && Number.isFinite(tolerance))) throw new RangeError('Invalid tolerance');

  // Rounding an endpoint moves it at most sqrt(2) / 2000 units. Reserve that part of the error budget.
  const roundCoordinates = tolerance >= 0.001;
  const curveTolerance = roundCoordinates ? tolerance - Math.SQRT1_2 / 1000 : tolerance;
  const coordinate = (value: number) => (roundCoordinates ? Math.round(value * 1000) / 1000 : value);
  const output: string[] = [];
  const emit = (op: string, p: Point) => {
    const { x, y } = field.map(p.x, p.y);

    if (!Number.isFinite(x + y)) throw new RangeError('Invalid path');

    output.push(op + coordinate(x) + ' ' + coordinate(y));
  };

  for (const seg of segments) {
    if (seg.kind === 'move') {
      if (output.length >= 500_000) throw new RangeError('Path complexity');

      emit('M', seg.end);
      continue;
    }

    const curvature =
      field.straight && !seg.acceleration ? 0 : field.second * seg.speed ** 2 + field.first * seg.acceleration;
    const count = Math.max(1, Math.ceil(Math.sqrt(curvature / (8 * curveTolerance))));

    if (!Number.isFinite(count) || output.length + count > 500_000) throw new RangeError('Path complexity');

    for (let i = 1; i < count; i++) emit('L', seg.at!(i / count));

    if (seg.kind === 'close') output.push('Z');
    else emit('L', seg.end);
  }

  return output.join('');
}
