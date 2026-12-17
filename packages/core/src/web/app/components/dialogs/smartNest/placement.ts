import type { WorkareaBoundary } from '@core/app/svgedit/workarea';
import getClipperLib from '@core/helpers/clipper/getClipperLib';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import type { sharedCuts } from './commonCuts';
import type { Stock } from './stock';

export interface NestPart {
  // Render counters in the preview. The solver reserves the entire exterior.
  cutouts?: IPoint[][];
  label: string;
  locate?: () => void;
  points: IPoint[];
}

export interface NestJob {
  boundary: WorkareaBoundary;
  mergeLines?: boolean;
  parts: NestPart[];
  rotations: 1 | 4;
  spacing: number;
  stock?: Stock;
}

export interface Placement extends IPoint {
  id: number;
  rotation: number;
}

export interface NestResult {
  paths: Array<{ id: number }>;
  placements: Placement[][];
}

export type NestReport =
  | {
      boundary: WorkareaBoundary;
      common?: ReturnType<typeof sharedCuts>;
      cutouts?: IPoint[][][];
      outlines: IPoint[][];
      placements: Placement[];
      stock?: Stock;
      type: 'ready';
    }
  | { count: number; other: NestPart[]; oversized: NestPart[]; total: number; type: 'partial'; unplaced: NestPart[] }
  | { type: 'empty' | 'invalid' };

// The placement worker quantizes translations to 1e-7 canvas units.
const EPSILON = 1e-6;

export const bounds = (points: IPoint[]): WorkareaBoundary => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const { x, y } of points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }

  return { maxX, maxY, minX, minY };
};

const fitsAlone = ({ boundary, parts, rotations, spacing, stock }: NestJob, id: number): boolean => {
  const { maxX, maxY, minX, minY } = bounds(parts[id].points);
  const width = maxX - minX;
  const height = maxY - minY;
  const area = stock ? bounds(stock.outline) : boundary;
  const w = area.maxX - area.minX - 2 * spacing + EPSILON;
  const h = area.maxY - area.minY - 2 * spacing + EPSILON;

  return (width <= w && height <= h) || (rotations === 4 && height <= w && width <= h);
};

export const transformPoint = ({ x, y }: IPoint, move: Placement): IPoint => {
  const angle = (move.rotation * Math.PI) / 180;

  return {
    x: move.x + x * Math.cos(angle) - y * Math.sin(angle),
    y: move.y + x * Math.sin(angle) + y * Math.cos(angle),
  };
};

// For disjoint polygons the closest pair includes a vertex and a point on the opposite edge.
const tooClose = (vertices: IPoint[], polygon: IPoint[], gap: number): boolean =>
  vertices.some(({ x, y }) =>
    polygon.some((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lengthSquared = dx * dx + dy * dy;
      const projection = lengthSquared ? ((x - a.x) * dx + (y - a.y) * dy) / lengthSquared : 0;
      const t = Math.min(1, Math.max(0, projection));

      return (x - a.x - t * dx) ** 2 + (y - a.y - t * dy) ** 2 < gap * gap;
    }),
  );

// A zero-area difference means the entire part is inside the stock, including
// edges that might cross a notch and holes completely covered by the part.
const conflicts = (first: IPoint[], other: IPoint[][], containment = false): boolean => {
  const lib = getClipperLib();
  const clipper = new lib.Clipper();
  // Match both solvers. Coarser rounding can turn a shared diagonal into a sliver of overlap.
  const scale = (points: IPoint[]) => points.map(({ x, y }) => ({ X: Math.round(x * 1e7), Y: Math.round(y * 1e7) }));
  const intersection = new lib.Paths();

  // Positive-area intersections also catch containment and identical contours. A shared edge is fine.
  return (
    !clipper.AddPath(scale(first), lib.PolyType.ptSubject, true) ||
    other.some((ring) => !clipper.AddPath(scale(ring), lib.PolyType.ptClip, true)) ||
    !clipper.Execute(containment ? lib.ClipType.ctDifference : lib.ClipType.ctIntersection, intersection) ||
    intersection.length > 0
  );
};

const validGeometry = ({ boundary, spacing, stock }: NestJob, outlines: IPoint[][]): boolean => {
  const boxes = outlines.map(bounds);
  const rings = stock && [stock.outline, ...stock.holes];
  const gap = spacing - EPSILON;

  for (const [i, a] of boxes.entries()) {
    if (
      !Object.values(a).every(Number.isFinite) ||
      a.minX < boundary.minX + gap ||
      a.minY < boundary.minY + gap ||
      a.maxX > boundary.maxX - gap ||
      a.maxY > boundary.maxY - gap
    ) {
      return false;
    }

    if (rings) {
      const part = outlines[i];

      if (conflicts(part, rings, true)) return false;

      if (gap > 0 && rings.some((ring) => tooClose(part, ring, gap) || tooClose(ring, part, gap))) return false;
    }

    for (let j = 0; j < i; j++) {
      const b = boxes[j];

      if (a.maxX + gap <= b.minX || b.maxX + gap <= a.minX || a.maxY + gap <= b.minY || b.maxY + gap <= a.minY) {
        continue;
      }

      const first = outlines[i];
      const second = outlines[j];

      if (conflicts(first, [second]) || (gap > 0 && (tooClose(first, second, gap) || tooClose(second, first, gap)))) {
        return false;
      }
    }
  }

  return true;
};

// Always check original contours. SvgNest offsets its own copy by half the requested spacing.
export const inspectPlacement = (job: NestJob, result: NestResult): NestReport => {
  const { boundary, parts, rotations } = job;
  const invalid = { type: 'invalid' } as const;
  const { paths, placements } = result;

  if (!Number.isFinite(job.spacing) || job.spacing < 0 || !Object.values(boundary).every(Number.isFinite)) {
    return invalid;
  }

  if (!Array.isArray(paths) || !Array.isArray(placements) || !parts.length) return invalid;

  const seen = new Set<number>();
  const take = (id: number) => {
    if (!Number.isInteger(id) || id < 0 || id >= parts.length || seen.has(id)) return false;

    seen.add(id);

    return true;
  };

  for (const sheet of placements) {
    if (!Array.isArray(sheet) || !sheet.length) return invalid;

    for (const move of sheet) {
      if (!move || !take(move.id) || !Number.isFinite(move.x) || !Number.isFinite(move.y)) return invalid;

      if (move.rotation !== 0 && (rotations !== 4 || ![90, 180, 270].includes(move.rotation))) return invalid;
    }
  }

  for (const path of paths) {
    if (!path || !take(path.id)) return invalid;
  }

  if (seen.size !== parts.length) return invalid;

  if (placements.length !== 1 || paths.length) {
    const oversized: NestPart[] = [];
    const unplaced: NestPart[] = [];

    for (const { id } of paths) (fitsAlone(job, id) ? unplaced : oversized).push(parts[id]);

    return {
      count: placements[0]?.length ?? 0,
      other: placements
        .slice(1)
        .flat()
        .map(({ id }) => parts[id]),
      oversized,
      total: parts.length,
      type: 'partial',
      unplaced,
    };
  }

  const moves = placements[0].map(({ id, rotation, x, y }) => ({ id, rotation, x, y }));
  const outlines = moves.map((move) => parts[move.id].points.map((p) => transformPoint(p, move)));

  if (!validGeometry(job, outlines)) return invalid;

  const cutouts = parts.some((part) => part.cutouts?.length)
    ? moves.map((move) => parts[move.id].cutouts?.map((ring) => ring.map((p) => transformPoint(p, move))) ?? [])
    : undefined;

  return { boundary, cutouts, outlines, placements: moves, stock: job.stock, type: 'ready' };
};
