import type { Point, Polygon } from '../types';

import { check } from './common';

const tau = Math.PI * 2;
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

// Chord error <= 1 µm. Use multiples of four for symmetric, axis-aligned pads.
function steps(radius: number) {
  const count = 4 * Math.ceil(Math.PI / (4 * Math.acos(1 - Math.min(1, 0.001 / radius))));

  check(count <= 4096, 'Curve exceeds preview resolution.');

  return Math.max(32, count);
}

export function circle(center: Point, radius: number, n = steps(radius), angle = 0): Polygon {
  return Array.from({ length: n }, (_, i) => ({
    x: center.x + radius * Math.cos(angle + (tau * i) / n),
    y: center.y + radius * Math.sin(angle + (tau * i) / n),
  }));
}

export function arc(from: Point, to: Point, i: number, j: number, clockwise: boolean) {
  const x = from.x + i;
  const y = from.y + j;
  const r = Math.hypot(i, j);

  check(r > 0 && Math.abs(Math.hypot(to.x - x, to.y - y) - r) <= 0.005, 'Invalid arc radius or center.');

  const start = Math.atan2(-j, -i);
  let delta = same(from, to) ? 0 : Math.atan2(to.y - y, to.x - x) - start;

  if (clockwise && delta >= 0) delta -= tau;

  if (!clockwise && delta <= 0) delta += tau;

  const n = Math.max(1, Math.ceil((steps(r) * Math.abs(delta)) / tau));
  const path = [from];

  for (let k = 1; k < n; k++) {
    const angle = start + (delta * k) / n;

    path.push({ x: x + r * Math.cos(angle), y: y + r * Math.sin(angle) });
  }
  path.push(to);

  return path;
}

export function stroke(from: Point, to: Point, radius: number): Polygon {
  if (same(from, to)) return circle(from, radius);

  const n = steps(radius) / 2;
  const start = Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2;
  const points: Polygon = [];

  for (const center of [from, to]) {
    for (let i = 0; i <= n; i++) {
      const angle = start + (center === to ? Math.PI : 0) + (Math.PI * i) / n;

      points.push({ x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) });
    }
  }

  return points;
}

export function close(path: Polygon) {
  check(path.length >= 4 && same(path[0], path[path.length - 1]), 'Open or degenerate region.');
  path.pop();

  return path;
}

// Edge.Cuts entities may be emitted in arbitrary order and direction. Exact endpoint
// equality is intentional. Never bridge gaps in the contour automatically.
export function stitch(edges: Polygon[]) {
  const key = (p: Point) => p.x + ',' + p.y;
  const endpoints = new Map<string, number[]>();

  edges.forEach((edge, index) => {
    for (const end of [edge[0], edge[edge.length - 1]]) {
      const id = key(end);
      const adjacent = endpoints.get(id) ?? [];

      adjacent.push(index);
      endpoints.set(id, adjacent);
    }
  });
  for (const [end, adjacent] of endpoints) {
    check(adjacent.length === 2, 'Open or branching outline at (' + end + ') mm.');
  }

  const used = new Set<number>();
  const loops: Polygon[] = [];

  edges.forEach((edge, index) => {
    if (used.has(index)) return;

    const path = edge.slice();

    used.add(index);
    while (!same(path[0], path[path.length - 1])) {
      const end = path[path.length - 1];
      const next = endpoints.get(key(end))!.find((n) => !used.has(n));

      check(next != null, 'Cannot close outline at ' + key(end));
      used.add(next);

      const segment = edges[next];

      if (!same(end, segment[0])) segment.reverse();

      path.push(...segment.slice(1));
    }
    loops.push(close(path));
  });

  return loops;
}
