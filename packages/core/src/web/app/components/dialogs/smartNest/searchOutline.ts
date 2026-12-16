import { convexHull } from '@core/app/svgedit/autoAlign/utils/getMinAreaRect';
import getClipperLib from '@core/helpers/clipper/getClipperLib';
import type { Path } from '@core/helpers/clipper/offset/constants';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import { inside } from './physicalParts';
import type { NestJob } from './placement';

const scale = 1e4;
const hull = (points: IPoint[]) => convexHull(points.map(({ x, y }) => [x, y])).map(([x, y]) => ({ x, y }));

// Round-off at a seam can make a closed outline double back for a fraction
// of a millimetre. Swiftray rejects self-intersections and reversed edges.
function simpleEnvelope(points: IPoint[]): IPoint[] {
  const lib = getClipperLib();
  const path = points.map(({ x, y }) => ({ X: Math.round(x * scale), Y: Math.round(y * scale) }));

  if (path[0].X === path.at(-1)!.X && path[0].Y === path.at(-1)!.Y) path.pop();

  const retraced = path.some((b, i) => {
    const a = path[(i + path.length - 1) % path.length];
    const c = path[(i + 1) % path.length];

    return (
      (b.X - a.X) * (c.Y - b.Y) === (b.Y - a.Y) * (c.X - b.X) &&
      (b.X - a.X) * (c.X - b.X) + (b.Y - a.Y) * (c.Y - b.Y) < 0
    );
  });

  if (!retraced && lib.Clipper.SimplifyPolygon(path).length <= 1) return points;

  // A 0.01 mm outer offset can close a tiny return without losing a useful
  // recess. It must enclose the whole stroke, including zero-area spurs.
  const offset = new lib.ClipperOffset();
  const result: Path[] = [];

  offset.AddPath(path, lib.JoinType.jtSquare, lib.EndType.etClosedPolygon);
  offset.Execute(result, 0.1 * scale);

  if (result.length !== 1 || !inside(result[0], path) || path.some((p) => !lib.Clipper.PointInPolygon(p, result[0]))) {
    return hull(points);
  }

  return result[0].map(({ X, Y }) => ({ x: X / scale, y: Y / scale }));
}

// Only search with envelopes. Validate, preview and apply the original rings.
// Pairwise no-fit construction is particularly expensive for detailed sheets.
export function searchOutlines({ mergeLines, parts }: Pick<NestJob, 'mergeLines' | 'parts'>, quick = true) {
  const vertices = parts.reduce((sum, part) => sum + part.points.length, 0);
  const dense = quick && (vertices > 8192 || (parts.length >= 20 && vertices > 2048));
  let coarse = false;
  const outlines = parts.map(({ points }) => {
    if (mergeLines || points.length < 4) return points;

    if (dense && points.length > 64) {
      coarse = true;

      return hull(points);
    }

    return points.length > 2048 ? points : simpleEnvelope(points);
  });

  return { coarse, outlines };
}
