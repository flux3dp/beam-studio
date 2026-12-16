import Shape, { type Point as IntPoint } from '@doodle3d/clipper-js';

import type { Copper, Geometry, Layer, Point, Polygon, Primitive, Side } from '../types';

import { containsPoint } from './measurement';
import { validContours } from './outline';

export { containsPoint, ringOnLayer, ringWidth } from './measurement';

const SCALE = 1e6; // Integer nanometres. The editor and source data stay in mm.
const ARC_TOLERANCE = 500; // nm
const toPoint = ({ X, Y }: IntPoint): Point => ({ x: X / SCALE, y: Y / SCALE });
const polygonsOf = ({ paths }: Shape): Polygon[] => paths.map((path) => path.map(toPoint));

function toInt(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) > 1e6) throw new Error('Invalid PCB coordinate.');

  return Math.round(value * SCALE);
}

function toPath(polygon: Polygon): IntPoint[] {
  const path = polygon.map(({ x, y }) => ({ X: toInt(x), Y: toInt(y) }));
  const first = path[0];
  const last = path[path.length - 1];

  if (first && first.X === last.X && first.Y === last.Y) path.pop();

  return path;
}

const shapeOf = (polygons: Polygon[]) => new Shape(polygons.map(toPath));

export const intersect = (a: Polygon[], b: Polygon[]): Polygon[] => polygonsOf(shapeOf(a).intersect(shapeOf(b)));

export const subtract = (a: Polygon[], b: Polygon[]): Polygon[] => polygonsOf(shapeOf(a).difference(shapeOf(b)));

export function svgPath(polygons: Polygon[]): string {
  return polygons
    .filter((polygon) => polygon.length >= 3)
    .map((polygon) => 'M' + polygon.map(({ x, y }) => `${x},${y}`).join('L') + 'Z')
    .join('');
}

// Each exposure has its own even-odd fill. Union consecutive exposures of
// the same polarity in one pass, retaining holes by their normalized winding.
function compose(primitives: Primitive[]): Shape {
  let result = new Shape([]);
  let start = 0;

  while (start < primitives.length) {
    const { clear } = primitives[start];
    const paths: IntPoint[][] = [];

    do {
      const { polygons } = primitives[start++];

      for (const path of shapeOf(polygons).simplify('pftEvenOdd').paths) paths.push(path);
    } while (start < primitives.length && primitives[start].clear === clear);

    const exposure = new Shape(paths).simplify('pftNonZero');

    result = clear ? result.difference(exposure) : result.union(exposure);
  }

  return result;
}

function expand(shape: Shape, distance: number): Shape {
  return distance ? shape.offset(distance, { jointType: 'jtRound', roundPrecision: ARC_TOLERANCE }) : shape;
}

// Expansion and protection can only add copper. Each source island therefore belongs
// to exactly one residual island. A second source on the same island indicates a bridge.
function findBridges(copper: Shape, keep: Shape, expansion: number): Point[] {
  // Include single-vertex contacts. Rounded offsets inscribe their arcs, so a true
  // contact can appear to have a gap of up to one arc tolerance on each side.
  // Apply this allowance only to the connectivity check, never to output geometry.
  const sources = expand(copper, 1);
  const residual = expand(keep, expansion ? ARC_TOLERANCE + 1 : 1);
  const shells = residual.paths
    .map((_, index) => ({
      area: residual.area(index),
      bounds: residual.pathBounds(index),
      index,
      polygon: residual.paths[index].map(toPoint),
    }))
    .filter(({ area }) => area > 0)
    .sort((a, b) => a.area - b.area);
  const seen = new Set<number>();
  const bridges: Point[] = [];

  sources.paths.forEach(([point], i) => {
    if (!sources.orientation(i)) return;

    // Test innermost shells first for pads inside cutouts in a copper pour.
    const probe = toPoint(point);
    const shell = shells.find(
      ({ bounds: { bottom, left, right, top }, polygon }) =>
        point.X >= left && point.X <= right && point.Y >= top && point.Y <= bottom && containsPoint([polygon], probe),
    );

    if (!shell) return;

    if (seen.has(shell.index)) bridges.push(probe);

    seen.add(shell.index);
  });

  return bridges;
}

export function computeGeometry(layers: Layer[], side: Side, settings: Copper, openings: Polygon[] = []): Geometry {
  const issues: string[] = [];
  const result: Geometry = {
    board: [],
    bounds: { height: 1, width: 1, x: 0, y: 0 },
    bridges: [],
    copper: [],
    issues,
    keep: [],
    removal: [],
    target: [],
  };

  try {
    const outlines = layers.filter(({ role }) => role === 'outline');
    const faces = layers.filter(({ role }) => role === side);

    if (faces.length !== 1) issues.push(`Select one ${side} copper layer.`);

    if (faces.length === 1) result.copper = polygonsOf(compose(faces[0].primitives));

    if (faces.length === 1 && !result.copper.length) issues.push(`No copper on ${side}.`);

    if (outlines.length !== 1) {
      issues.push('Select one closed board outline.');

      return result;
    }

    const outline = shapeOf(outlines[0].primitives.flatMap(({ polygons }) => polygons));

    if (!validContours(outline.paths)) {
      issues.push('Board contours intersect or are incomplete.');

      return result;
    }

    const board = outline.simplify('pftEvenOdd');

    if (board.areas().filter((area) => area > 0).length !== 1) {
      issues.push('Expected one board with a closed outer boundary.');

      return result;
    }

    const { bottom, left, right, top } = board.shapeBounds();

    result.bounds = { height: (bottom - top) / SCALE, width: (right - left) / SCALE, x: left / SCALE, y: top / SCALE };
    result.board = polygonsOf(board);

    if (!result.copper.length) return result;

    const expansion = toInt(settings.expansion);
    const gap = toInt(settings.gap);

    if (expansion < 0 || (settings.mode === 'isolation' && gap <= 0)) {
      issues.push('Use non-negative expansion and a positive isolation width.');

      return result;
    }

    if (settings.zones.some((zone) => !validContours([toPath(zone)]))) {
      issues.push('Protection requires a simple, closed contour.');

      return result;
    }

    const copper = shapeOf(result.copper);
    const expanded = expand(copper, expansion);
    const zones = compose(settings.zones.map((zone) => ({ clear: false, polygons: [zone] })));

    if (expanded.difference(board).paths.length) issues.push('Copper extends beyond the board or into a cutout.');

    if (zones.difference(board).paths.length) issues.push('Protection extends beyond the board or into a cutout.');

    const target = expanded.intersect(board);
    const fullClear = board.difference(target.union(zones));
    // Mechanical holes require a real copper-free margin in isolation mode as well.
    // Clip against fullClear so an opening can never eat a pad or operator protection.
    const removal =
      settings.mode === 'clear'
        ? fullClear
        : expand(target, gap)
            .union(compose(openings.map((path) => ({ clear: false, polygons: [path] }))))
            .intersect(fullClear);
    const keep = board.difference(removal);

    result.target = polygonsOf(target);
    result.keep = polygonsOf(keep);
    result.removal = polygonsOf(removal);

    if (expansion || settings.zones.length) result.bridges = findBridges(copper.intersect(board), keep, expansion);

    if (result.bridges.length) issues.push('Copper edits connect previously separate copper regions.');
  } catch (error) {
    issues.push(error instanceof Error ? error.message : 'Invalid PCB geometry.');
  }

  return result;
}
