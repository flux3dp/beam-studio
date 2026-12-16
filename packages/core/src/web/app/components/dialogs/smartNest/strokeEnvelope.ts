import getClipperLib from '@core/helpers/clipper/getClipperLib';
import type { Path } from '@core/helpers/clipper/offset/constants';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import { bounds } from './placement';

const scale = 1e4;
const tolerance = 0.05;

// Replace a span by its chord only when the entire span stays in the
// tolerance band, including at the ends. Bisect to bound recursion depth.
function simplify(path: IPoint[]): IPoint[] {
  if (path.length < 3) return path;

  const result = [path[0]];
  const visit = (start: number, end: number) => {
    const a = path[start];
    const b = path[end];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length2 = dx * dx + dy * dy;

    for (let i = start + 1; i < end; i++) {
      const x = path[i].x - a.x;
      const y = path[i].y - a.y;
      const t = length2 ? Math.max(0, Math.min(1, (x * dx + y * dy) / length2)) : 0;

      if ((x - t * dx) ** 2 + (y - t * dy) ** 2 > tolerance ** 2) {
        const middle = Math.floor((start + end) / 2);

        visit(start, middle);
        visit(middle, end);

        return;
      }
    }

    result.push(b);
  };

  visit(0, path.length - 1);

  return result;
}

/** Reserve at least 1 mm total width around the sampled canvas strokes. */
export function strokeEnvelope(paths: IPoint[][], width = 10): IPoint[] {
  const points = paths.flat();
  const box = bounds(points);
  const radius = Math.max(10, width) / 2;

  if (![...Object.values(box), radius].every((n) => Math.abs(n) <= 1e6)) throw new Error('Invalid Smart Nest stroke');

  const { maxX, maxY, minX, minY } = box;
  const paddedBox = [
    { x: minX - radius, y: minY - radius },
    { x: maxX + radius, y: minY - radius },
    { x: maxX + radius, y: maxY + radius },
    { x: minX - radius, y: maxY + radius },
  ];

  // Exact square caps for dots and axis-aligned segments, even at an exact fit.
  if (maxX - minX < 1e-8 || maxY - minY < 1e-8) return paddedBox;

  const dense = points.length > 128;
  const strokes = dense ? paths.map(simplify) : paths;

  // Limit the cost of offsetting paths with many potential self-intersections.
  if (strokes.reduce((n, path) => n + path.length, 0) > 1024) return paddedBox;

  const lib = getClipperLib();
  const offset = new lib.ClipperOffset();
  const result: Path[] = [];
  const origin = points[0];

  for (const path of strokes) {
    const line = path.map(({ x, y }) => ({
      X: Math.round((x - origin.x) * scale),
      Y: Math.round((y - origin.y) * scale),
    }));

    offset.AddPath(line, lib.JoinType.jtSquare, lib.EndType.etOpenSquare);
  }

  // Square joins enclose the radius at bends. Pay back any simplification
  // error and allow for rounding the input and the offset to Clipper integers.
  offset.Execute(result, (radius + (dense ? tolerance : 0) + 0.001) * scale);

  const rings: Path[] = lib.Clipper.SimplifyPolygons(result, lib.PolyFillType.pftNonZero);
  const outer = rings.filter((ring) => lib.Clipper.Orientation(ring));

  // A part has only one exterior. Never lose a detached subpath or use an
  // interior loop as free material. Keep within the worker's vertex limit.
  if (outer.length !== 1 || outer[0].length > 2048) return paddedBox;

  return outer[0].map(({ X, Y }) => ({ x: origin.x + X / scale, y: origin.y + Y / scale }));
}
