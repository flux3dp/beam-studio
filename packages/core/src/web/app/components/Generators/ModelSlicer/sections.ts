import Shape, { type Point } from '@doodle3d/clipper-js';

import type { Mesh } from './mesh';
import type { Settings } from './types';
import { SliceError } from './types';

// Integer micrometres throughout clipping, layout and contact checks. Y increases down the sheet.
export const UM = 1000;

/** Intersect triangles at the midpoint of each slab. Half-open tests count a vertex only once.
 * Link by undirected source edge id so close but unrelated boundaries are never snapped together. */
export function section(mesh: Mesh, axis: number, scale: number, height: number, layer: number): Shape {
  const { vertices } = mesh;
  const x = (axis + 1) % 3;
  const y = (axis + 2) % 3;
  const next = new Map<number, number>();
  const points = new Map<number, Point>();

  for (const face of mesh.faces) {
    const low = vertices[face[0]][axis] < height;
    const middleLow = vertices[face[1]][axis] < height;
    const endLow = vertices[face[2]][axis] < height;

    if (low === middleLow && low === endLow) continue;

    let first = -1;
    let last = -1;

    for (let i = 0; i < 3; i++) {
      const a = face[i];
      const b = face[(i + 1) % 3];
      const start = vertices[a];
      const end = vertices[b];
      const below = start[axis] < height;
      const nextBelow = end[axis] < height;

      if (below === nextBelow) continue;

      const edge = Math.min(a, b) * vertices.length + Math.max(a, b);

      if (!points.has(edge)) {
        const t = (height - start[axis]) / (end[axis] - start[axis]);
        const coord = (j: number) => Math.round((start[j] + (end[j] - start[j]) * t) * scale * UM);

        points.set(edge, { X: coord(x), Y: -coord(y) });
      }

      if (below) first = edge;
      else last = edge;
    }
    next.set(first, last);
  }

  if (!next.size) throw new SliceError('section', layer);

  if (next.size > 50000) throw new SliceError('limit', layer);

  const paths: Point[][] = [];

  while (next.size) {
    const first = next.keys().next().value!;
    const path: Point[] = [];
    let edge = first;

    do {
      const adjacent = next.get(edge);

      if (adjacent === undefined) throw new SliceError('section', layer);

      path.push(points.get(edge)!);
      next.delete(edge);
      edge = adjacent;
    } while (edge !== first);
    paths.push(path);

    if (paths.length > 128) throw new SliceError('limit', layer);
  }

  const shape = new Shape(paths).simplify('pftEvenOdd');

  // Do not silently discard collapsed holes or split intersecting loops.
  if (!shape.paths.length || shape.paths.length !== paths.length || shape.areas().some((a) => Math.abs(a) < 1)) {
    throw new SliceError('section', layer);
  }

  return shape;
}

const move = (s: Shape, dx: number) => new Shape(s.paths.map((path) => path.map(({ X, Y }) => ({ X: X + dx, Y }))));

// Registration holes must leave at least 1 mm to the nearest existing cut, including internal voids.
const WALL = UM;

// An inset collapses to a line or point at the exact minimum width. Only
// in that case check a single centered pin against every edge, including voids.
function fitsCenter(layer: Shape, center: Point, clearance: number) {
  if (!layer.separateShapes().some((piece) => piece.pointInShape(center))) return false;

  for (const path of layer.paths) {
    let prev = path[path.length - 1];

    for (const point of path) {
      const dx = point.X - prev.X;
      const dy = point.Y - prev.Y;
      const x = center.X - prev.X;
      const y = center.Y - prev.Y;
      const t = Math.min(1, Math.max(0, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));

      if ((x - t * dx) ** 2 + (y - t * dy) ** 2 < clearance ** 2) return false;

      prev = point;
    }
  }

  return true;
}

export function drill(layers: Shape[], { diameter, offsets, spacing }: Settings): [number, number] | null {
  if (!diameter) return null;

  const radius = (diameter * UM) / 2;
  const shifts = spacing ? [(-spacing * UM) / 2, (spacing * UM) / 2] : [0];

  if (spacing && spacing * UM < 2 * radius + WALL) throw new SliceError('hole');

  let allowed: Shape | undefined;
  let center = offsets ? { X: Math.round(offsets[0] * UM), Y: -Math.round(offsets[1] * UM) } : { X: 0, Y: 0 };

  // Translate each inset by the pin offset before intersecting, so the entire pair fits all layers.
  let exact = false;

  search: for (const [i, layer] of layers.entries()) {
    const inset = layer.offset(-Math.ceil(radius + WALL + 2), { jointType: 'jtRound', roundPrecision: 1 });

    for (const shift of shifts) {
      const region = move(inset, -Math.round(shift));

      allowed = allowed ? allowed.intersect(region) : region;

      if (!allowed.paths.length) {
        if (!spacing && layers.every((shape) => fitsCenter(shape, center, radius + WALL))) {
          exact = true;
          break search;
        }

        throw new SliceError('hole', i + 1);
      }
    }

    if (offsets && !allowed?.separateShapes().some((piece) => piece.pointInShape(center))) {
      throw new SliceError('hole', i + 1);
    }
  }

  if (!allowed) throw new SliceError('hole');

  if (!exact && !offsets && !allowed.separateShapes().some((piece) => piece.pointInShape(center))) {
    // The furthest inset that still exists approximates the pole of inaccessibility.
    let lo = 0;
    let hi = 1000 * UM;
    let best: Shape = allowed;

    while (hi - lo > 10) {
      const mid = Math.floor((lo + hi) / 2);
      const candidate = allowed.offset(-mid, { jointType: 'jtRound', roundPrecision: 4 });

      if (candidate.paths.length) {
        best = candidate;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    center = best.firstPoint();
  }

  const holes = new Shape(
    shifts.map((dx) =>
      Array.from({ length: 64 }, (_, i) => ({
        X: Math.round(center.X + dx + radius * Math.cos((i * Math.PI) / 32)),
        Y: Math.round(center.Y + radius * Math.sin((i * Math.PI) / 32)),
      })),
    ),
  );

  for (const [i, layer] of layers.entries()) {
    const punched = layer.difference(holes);

    if (punched.paths.length !== layer.paths.length + shifts.length) throw new SliceError('hole', i + 1);

    layers[i] = punched;
  }

  return [center.X / UM, -center.Y / UM];
}

/** A split section can bridge through a later slice. Test connectivity of the full contact
 * graph, not just consecutive layer totals, so unsupported islands cannot slip through. */
export function contactArea(layers: Shape[][]) {
  const pieces = layers.flat();
  const group = new Map(pieces.map((part, i) => [part, i]));
  let minimum = Infinity;

  for (let i = 1; i < layers.length; i++) {
    let total = 0;

    for (const a of layers[i - 1]) {
      for (const b of layers[i]) {
        const area = a.intersect(b).totalArea() / UM ** 2;

        if (area <= 0) continue;

        total += area;

        const old = group.get(b)!;
        const current = group.get(a)!;

        if (current !== old) {
          for (const part of pieces) if (group.get(part) === old) group.set(part, current);
        }
      }
    }

    if (!total) throw new SliceError('contact', i + 1);

    minimum = Math.min(minimum, total);
  }

  const separate = layers.findIndex((layer) => layer.some((part) => group.get(part) !== group.get(pieces[0])));

  if (separate >= 0) throw new SliceError('contact', separate + 1);

  return Number.isFinite(minimum) ? minimum : null;
}
