import { SVGPathData } from 'svg-pathdata';

import getClipperLib from '@core/helpers/clipper/getClipperLib';
import type { Path } from '@core/helpers/clipper/offset/constants';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import { InvalidStockError, readStockPaths } from './stockPaths';

const error = 0.05;
const scale = 1e5;
const midpoint = (a: IPoint, b: IPoint): IPoint => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function check(ok: boolean): asserts ok {
  if (!ok) throw new InvalidStockError();
}

// A cubic is contained in its control hull. Test distance to the finite chord
// so a control point extending past an endpoint also triggers subdivision.
export function sampleCubic(
  a: IPoint,
  b: IPoint,
  c: IPoint,
  d: IPoint,
  add: (p: IPoint) => void,
  tolerance = error,
  depth = 0,
) {
  const x = d.x - a.x;
  const y = d.y - a.y;
  const length2 = x * x + y * y;
  const near = (p: IPoint) => {
    const u = p.x - a.x;
    const v = p.y - a.y;
    const t = length2 ? Math.min(1, Math.max(0, (u * x + v * y) / length2)) : 0;

    return Math.hypot(u - x * t, v - y * t) <= tolerance;
  };

  if (near(b) && near(c)) return add(d);

  check(depth < 20);

  const ab = midpoint(a, b);
  const bc = midpoint(b, c);
  const cd = midpoint(c, d);
  const left = midpoint(ab, bc);
  const right = midpoint(bc, cd);
  const mid = midpoint(left, right);

  sampleCubic(a, ab, left, mid, add, tolerance, depth + 1);
  sampleCubic(mid, right, cd, d, add, tolerance, depth + 1);
}

type Arc = Extract<SVGPathData['commands'][number], { type: typeof SVGPathData.ARC }>;

export function sampleArc(
  { cX, cY, phi1, phi2, rX, rY, x, xRot, y }: Arc,
  add: (p: IPoint) => void,
  tolerance = error,
) {
  check(cX !== undefined && cY !== undefined && phi1 !== undefined && phi2 !== undefined);

  const rad = Math.PI / 180;
  const sweep = (phi2 - phi1) * rad;
  // Linear interpolation error <= max |p''| * step² / 8, also for rotated ellipses.
  const steps = Math.ceil(Math.abs(sweep) * Math.sqrt(Math.max(rX, rY) / (8 * tolerance)));

  check(steps >= 1 && steps <= 2048);

  const cos = Math.cos(xRot * rad);
  const sin = Math.sin(xRot * rad);

  for (let i = 1; i < steps; i++) {
    const t = phi1 * rad + (i / steps) * sweep;
    const u = rX * Math.cos(t);
    const v = rY * Math.sin(t);

    add({ x: cX + u * cos - v * sin, y: cY + u * sin + v * cos });
  }
  add({ x, y });
}

function flatten(d: string): IPoint[][] {
  check(d.length <= 512_000);

  const path = new SVGPathData(d);

  check(path.commands.length <= 8192);

  const rings: IPoint[][] = [];
  let ring: IPoint[] = [];
  let count = 0;
  const add = ({ x, y }: IPoint) => {
    check(++count <= 4161 && ring.length < 2049 && Math.abs(x) <= 1e6 && Math.abs(y) <= 1e6);

    const prev = ring.at(-1);

    if (!prev || x !== prev.x || y !== prev.y) ring.push({ x, y });
  };

  for (const cmd of path.toAbs().normalizeHVZ(false).normalizeST().qtToC().annotateArcs().commands) {
    check(Object.values(cmd).every((v) => typeof v !== 'number' || Math.abs(v) <= 1e6));

    if (cmd.type === SVGPathData.MOVE_TO) {
      check(!ring.length && rings.length < 65);
      add(cmd);
    } else {
      check(ring.length > 0);

      if (cmd.type === SVGPathData.CLOSE_PATH) {
        const first = ring[0];
        const last = ring.at(-1)!;

        if (first.x === last.x && first.y === last.y) ring.pop();

        check(ring.length >= 3);
        rings.push(ring);
        ring = [];
      } else if (cmd.type === SVGPathData.LINE_TO) {
        add(cmd);
      } else if (cmd.type === SVGPathData.ARC) {
        sampleArc(cmd, add);
      } else if (cmd.type === SVGPathData.CURVE_TO) {
        sampleCubic(ring.at(-1)!, { x: cmd.x1, y: cmd.y1 }, { x: cmd.x2, y: cmd.y2 }, cmd, add);
      } else {
        throw new InvalidStockError();
      }
    }
  }
  check(!ring.length && rings.length > 0);

  return rings;
}

function validate(rings: IPoint[][], sort = true) {
  const d = rings.map((ring) => 'M' + ring.map(({ x, y }) => x + ',' + y).join('L') + 'Z').join('');
  const paths = readStockPaths(d, sort);

  check(paths.length === rings.length);

  return paths.map((path) => path.segments.map(({ point: { x, y } }) => ({ x, y })));
}

export function curvedStock(d: string): IPoint[][] {
  const lib = getClipperLib();
  const rings = validate(flatten(d));
  // Erode the outer ring and dilate every hole by the approximation bound
  // plus a rounding margin. Reject collapsed or split material.
  const inset = rings.map((ring, i) => {
    const offset = new lib.ClipperOffset();
    const result: Path[] = [];
    const input = ring.map(({ x, y }) => ({ X: Math.round(x * scale), Y: Math.round(y * scale) }));

    offset.AddPath(input, lib.JoinType.jtMiter, lib.EndType.etClosedPolygon);
    offset.Execute(result, (i ? 1 : -1) * (error + 0.001) * scale);
    check(result.length === 1 && result[0].length <= 2048);

    return result[0].map(({ X, Y }) => ({ x: X / scale, y: Y / scale }));
  });

  return validate(inset, false);
}
