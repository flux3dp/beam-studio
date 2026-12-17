import type paper from 'paper';

import type { WorkareaBoundary } from '@core/app/svgedit/workarea';
import type { AutoFitContour } from '@core/interfaces/IAutoFit';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import { bounds } from './placement';
import type { Stock } from './stock';
import { readStockPaths } from './stockPaths';

export interface Size {
  height: number;
  width: number;
}

export interface CameraStock extends Size {
  area: number;
  id: string;
  isCurrent: () => boolean;
  stock: Stock;
}

interface Ring {
  box: WorkareaBoundary;
  path: paper.Path;
  points: IPoint[];
}

export const ringPath = (points: IPoint[]) => 'M' + points.map(({ x, y }) => [x, y].join(',')).join('L') + 'Z';

export const stockPath = ({ holes, outline }: Stock) => [outline, ...holes].map(ringPath).join('');

export const canFit = (sheet: Size, parts: Size[], spacing: number, rotate: boolean) => {
  const w = sheet.width - 2 * spacing;
  const h = sheet.height - 2 * spacing;

  return parts.some(({ height, width }) => (width <= w && height <= h) || (rotate && width <= h && height <= w));
};

// OpenCV can return both sides of the same edge from two detectors. Collapse
// only nearly identical edges, keeping the smaller footprint for the sheet.
function sameEdge(a: Ring, b: Ring, tolerance: number) {
  const close = (['minX', 'minY', 'maxX', 'maxY'] as const).every(
    (key) => Math.abs(a.box[key] - b.box[key]) <= tolerance,
  );

  return close && Math.abs(a.path.area / b.path.area) > 0.94;
}

export function cameraSheets(
  contours: Array<Pick<AutoFitContour, 'contour'>>,
  image: Size,
  bed: Size,
  boundary: WorkareaBoundary,
  clipped: (points: Array<[number, number]>) => boolean,
  isCurrent: () => boolean,
): CameraStock[] {
  const sx = bed.width / image.width;
  const sy = bed.height / image.height;
  const rings: Ring[] = [];
  let count = 0;

  if (!(sx > 0 && sy > 0)) return [];

  for (const { contour } of contours) {
    if (contour.length < 3) continue;

    // Stop at the validated solver budget. Do not silently lose an exclusion.
    count += contour.length;

    if (count > 32768 || rings.length >= 256) throw new Error('Camera contours too complex');

    const points = contour.map(([x, y]) => ({ x: x * sx, y: y * sy }));
    const box = bounds(points);

    if (
      !(
        box.minX >= boundary.minX &&
        box.minY >= boundary.minY &&
        box.maxX <= boundary.maxX &&
        box.maxY <= boundary.maxY
      ) ||
      clipped(points.map(({ x, y }) => [x, y]))
    ) {
      continue;
    }

    try {
      const [path] = readStockPaths(ringPath(points));

      rings.push({ box, path, points });
    } catch {
      // Ignore open, degenerate and self-crossing detections.
    }
  }

  rings.sort((a, b) => Math.abs(b.path.area) - Math.abs(a.path.area));

  const sheets: CameraStock[] = [];
  const nested = new Set<Ring>();
  // A crossing sheet cannot be offered, but its other edges still rule out
  // any smaller outlines that cross it or lie inside it.
  const crossed = new Set<Ring>();

  for (const [index, ring] of rings.entries()) {
    if (nested.has(ring)) continue;

    const interior: Ring[] = [];
    let ambiguous = crossed.has(ring);

    for (const other of rings.slice(index + 1)) {
      const { maxX, maxY, minX, minY } = other.box;

      if (minX > ring.box.maxX || minY > ring.box.maxY || maxX < ring.box.minX || maxY < ring.box.minY) continue;

      // Strict containment always denotes an exclusion, even for thin frames.
      // Two crossing boundaries are unsafe unless they describe the same edge.
      if (ring.path.getIntersections(other.path).length) {
        if (!sameEdge(other, ring, 4 * Math.max(sx, sy))) crossed.add(other);

        ambiguous = true;
        continue;
      }

      if (!ring.path.contains(other.path.firstSegment.point)) continue;

      nested.add(other);

      // Only the outermost exclusion of a hole can affect a single sheet.
      if (interior.some((hole) => hole.path.getIntersections(other.path).length)) ambiguous = true;

      if (interior.some((hole) => hole.path.contains(other.path.firstSegment.point))) continue;

      interior.push(other);
    }

    if (
      ambiguous ||
      interior.length > 64 ||
      interior.reduce((n, hole) => n + hole.points.length, ring.points.length) > 4096
    ) {
      continue;
    }

    const area = Math.abs(ring.path.area) - interior.reduce((n, hole) => n + Math.abs(hole.path.area), 0);

    if (area <= 0) continue;

    sheets.push({
      area,
      height: ring.box.maxY - ring.box.minY,
      id: 'camera-' + index,
      isCurrent,
      stock: { holes: interior.map(({ points }) => points), outline: ring.points },
      width: ring.box.maxX - ring.box.minX,
    });
  }

  return sheets.sort((a, b) => b.area - a.area);
}
