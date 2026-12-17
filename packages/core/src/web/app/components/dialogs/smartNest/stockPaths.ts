import type paper from 'paper';
import { SVGPathData } from 'svg-pathdata';

import { readPaths } from '@core/app/svgedit/dashes/geometry';

export class InvalidStockError extends Error {
  constructor() {
    super();
    this.name = 'InvalidStockError';
  }
}

export function readStockPaths(d: string, sort = true): paper.Path[] {
  if (!d || d.length > 512_000) throw new InvalidStockError();

  const paths = readPaths(new SVGPathData(d).toAbs().encode()).children as paper.Path[];

  if (!paths.length || paths.length > 65 || paths.reduce((count, path) => count + path.segments.length, 0) > 4096) {
    throw new InvalidStockError();
  }

  const sorted = sort ? [...paths].sort((a, b) => Math.abs(b.area) - Math.abs(a.area)) : paths;

  for (const [i, path] of sorted.entries()) {
    if (!path.closed || !path.area || path.segments.length > 2048 || path.getIntersections(path).length) {
      throw new InvalidStockError();
    }

    // Exactly one outer contour. Each remaining ring lies strictly inside it,
    // with no shared boundary or nesting between holes, regardless of winding.
    for (let j = 0; j < i; j++) {
      const previous = sorted[j];

      if (
        previous.contains(path.firstSegment.point) !== (j === 0) ||
        path.contains(previous.firstSegment.point) ||
        previous.getIntersections(path).length
      ) {
        throw new InvalidStockError();
      }
    }
  }

  return sorted;
}
