import type { Bounds, Hole, Point, Polygon } from '../types';

export interface View {
  pan: Point;
  zoom: number;
}

export interface Pick extends Point {
  feature: 'edge' | 'free' | 'hole';
  hole?: number;
}

export const initialView: View = { pan: { x: 0, y: 0 }, zoom: 1 };

export const zoomAt = ({ pan, zoom }: View, factor: number, offset: Point): View => {
  const next = Math.min(64, Math.max(0.25, zoom * factor));

  // Keep the CAD point beneath the cursor stationary.
  return {
    pan: {
      x: offset.x + (pan.x - offset.x) * (next / zoom),
      y: offset.y + (pan.y - offset.y) * (next / zoom),
    },
    zoom: next,
  };
};

export const project = (
  bounds: Bounds,
  size: { height: number; width: number },
  { pan, zoom }: View,
  mirror?: 'x' | 'y',
) => {
  const scale =
    zoom *
    Math.min(
      Math.max(1, size.width - 112) / (bounds.width || 1),
      Math.max(1, size.height - 132) / (bounds.height || 1),
    );
  const sx = mirror === 'x' ? -scale : scale;
  const sy = mirror === 'y' ? scale : -scale;
  const cx = size.width / 2 + pan.x;
  const cy = size.height / 2 + pan.y;
  const tx = cx - sx * (bounds.x + bounds.width / 2);
  const ty = cy - sy * (bounds.y + bounds.height / 2);

  return {
    cad: ({ x, y }: Point) => ({ x: (x - tx) / sx, y: (y - ty) / sy }),
    cx,
    cy,
    scale,
    screen: ({ x, y }: Point) => ({ x: x * sx + tx, y: y * sy + ty }),
    transform: `matrix(${sx} 0 0 ${sy} ${tx} ${ty})`,
  };
};

const nearestOnSegment = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared)) : 0;

  return { x: a.x + t * dx, y: a.y + t * dy };
};

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export const pick = (
  p: Point,
  holes: Hole[],
  polygons: Polygon[],
  tolerance: number,
  includeHoleArea = false,
): Pick => {
  let nearest: Pick = { feature: 'free', x: p.x, y: p.y };
  let limit = tolerance;

  for (const [index, hole] of holes.entries()) {
    const q = hole.end ? nearestOnSegment(p, hole, hole.end) : hole;
    const d = distance(p, q);

    // Pan-tool clicks can hit the whole visible drill or slot. Measurements still snap to centers.
    if (d <= limit || (includeHoleArea && nearest.feature === 'free' && d <= hole.diameter / 2)) {
      nearest = { feature: 'hole', hole: index, x: q.x, y: q.y };
      limit = d;
    }
  }

  if (nearest.feature === 'hole') return nearest;

  for (const polygon of polygons) {
    let prev = polygon[polygon.length - 1];

    for (const vertex of polygon) {
      const q = nearestOnSegment(p, prev, vertex);
      const d = distance(q, p);

      if (d < limit) {
        nearest = { feature: 'edge', x: q.x, y: q.y };
        limit = d;
      }

      prev = vertex;
    }
  }

  return nearest;
};

export const rectangle = (a: Point, b: Point): Polygon => [
  { x: a.x, y: a.y },
  { x: b.x, y: a.y },
  { x: b.x, y: b.y },
  { x: a.x, y: b.y },
];
