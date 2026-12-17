import { SVGPathData as SVG } from 'svg-pathdata';

import type { Piece } from '../types';

import { dimensions, mm, slots, valid, wall } from './geometry';
import type { Point, Tray } from './geometry';

interface Loop {
  id: string;
  points: Point[];
}

export interface Kit {
  ids: string[];
  tray: Tray;
}

const near = (a: number, b: number) => Math.abs(a - b) <= 0.02;
const same = ([x, y]: Point, [a, b]: Point) => near(x, a) && near(y, b);

function read({ d, id }: Piece): Loop[] {
  const loops: Loop[] = [];
  let points: Point[] = [];

  for (const cmd of new SVG(d).toAbs().normalizeHVZ(false).commands) {
    if (cmd.type === SVG.MOVE_TO && !points.length) {
      points.push([cmd.x, cmd.y]);
    } else if (cmd.type === SVG.LINE_TO && points.length) {
      points.push([cmd.x, cmd.y]);
    } else if (cmd.type === SVG.CLOSE_PATH && points.length > 2) {
      if (same(points[0], points.at(-1)!)) points.pop();

      loops.push({ id, points });
      points = [];
    } else {
      throw new Error('Expected closed linear paths');
    }
  }

  if (points.length || !loops.length) throw new Error('Incomplete panel');

  return loops;
}

// Compare every segment, regardless of winding or the first point of a closed path.
function matches(actual: Point[], expected: Point[]) {
  const n = actual.length;
  const start = actual.findIndex((p) => same(p, expected[0]));

  return (
    n === expected.length &&
    start >= 0 &&
    [-1, 1].some((step) => expected.every((p, i) => same(actual[(start + n + i * step) % n], p)))
  );
}

function bounds(points: Point[]) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);

  return { h: mm(Math.max(...ys) - y), w: mm(Math.max(...xs) - x), x, y };
}

function readWall({ id, points }: Loop) {
  for (let turn = 0; turn < 4; turn += 1) {
    const { h, w, x, y } = bounds(points);
    const local: Point[] = points.map(([a, b]) => [a - x, b - y]);
    const feet = local
      .filter(([, b]) => near(b, h))
      .map(([a]) => a)
      .sort((a, b) => a - b);

    if (feet.length === 4) {
      const [a, b, c, d] = feet;
      const centers = [(a + b) / (2 * w), (c + d) / (2 * w)];
      const length = mm(b - a);
      const thickness = mm(h - Math.max(...local.map(([, v]) => v).filter((v) => !near(v, h))));

      if (matches(local, wall(w, h, thickness, length, centers))) {
        return { centers, h, id, length, thickness, w };
      }
    }

    points = points.map(([a, b]) => [-b, a]);
  }

  throw new Error('Expected two equal projecting tabs');
}

type Wall = ReturnType<typeof readWall>;

function tryOrientation(rects: Loop[], walls: Wall[]): Kit | null {
  const [base, ...holes] = rects;
  const { h: depth, w: width, x, y } = bounds(base.points);

  if (
    !matches(base.points, [
      [x, y],
      [x + width, y],
      [x + width, y + depth],
      [x, y + depth],
    ])
  ) {
    return null;
  }

  const local = holes.map(({ points }) => points.map<Point>(([a, b]) => [a - x, b - y]));
  const boxes = local.map(bounds);
  const vertical = boxes.filter(({ h, w }) => w < h);
  const horizontal = boxes.filter(({ h, w }) => w > h);

  if (horizontal.length !== 4 || vertical.length !== 4) return null;

  const { h: height, length, thickness } = walls[0];
  const rimX = mm(Math.min(...vertical.map((r) => r.x)));
  const rimY = mm(Math.min(...horizontal.map((r) => r.y)));
  const tray: Tray = {
    depth,
    front: [],
    height,
    length,
    rimX,
    rimY,
    side: [],
    slot: thickness,
    thickness,
    width,
  };
  const { frontWidth, sideWidth } = dimensions(tray);
  const fronts = walls.filter(({ w }) => near(w, frontWidth));
  const sides = walls.filter(({ w }) => near(w, sideWidth));

  if (fronts.length !== 2 || sides.length !== 2 || fronts.some((item) => sides.includes(item))) return null;

  tray.front = fronts[0].centers;
  tray.side = sides[0].centers;

  if (!valid(tray)) return null;

  const ordered = [...fronts, ...sides];

  if (
    ordered.some(
      (piece, i) =>
        !near(piece.thickness, thickness) ||
        !near(piece.h, height) ||
        !near(piece.length, length) ||
        piece.centers.some((p, j) => !near(p * piece.w, (i < 2 ? tray.front[j] : tray.side[j]) * piece.w)),
    )
  ) {
    return null;
  }

  // One-to-one check rules out repeated, misplaced and already compensated slots.
  for (const expected of slots(tray)) {
    const index = local.findIndex((hole) => matches(hole, expected));

    if (index < 0) return null;

    local.splice(index, 1);
  }

  return { ids: [base.id, ...ordered.map(({ id }) => id)], tray };
}

export function detect(pieces: Piece[]): Kit | null {
  if (!pieces.length || pieces.length > 13) return null;

  try {
    const loops = pieces.flatMap(read);
    const rects = loops.filter(({ points }) => points.length === 4);
    const walls = loops.filter(({ points }) => points.length === 12).map(readWall);
    const area = ({ points }: Loop) => {
      const { h, w } = bounds(points);

      return w * h;
    };

    if (loops.length !== 13 || rects.length !== 9 || walls.length !== 4) return null;

    rects.sort((a, b) => area(b) - area(a));

    // The front panels span the full distance between the two outer wall faces.
    // The other pair fits inside them. Both orientations must not match.
    const turned = rects.map(({ id, points }) => ({ id, points: points.map<Point>(([a, b]) => [-b, a]) }));
    const candidates = [tryOrientation(rects, walls), tryOrientation(turned, walls)].filter(Boolean);

    return candidates.length === 1 ? candidates[0] : null;
  } catch {
    return null;
  }
}
