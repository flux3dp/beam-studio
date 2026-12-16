import type { Hole, Layer, Point, Polygon } from '../types';

function signedDistance(polygon: Polygon, point: Point): number {
  let inside = false;
  let distance2 = Infinity;
  let start = polygon[polygon.length - 1];

  for (const end of polygon) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const x = point.x - start.x;
    const y = point.y - start.y;
    const length2 = dx * dx + dy * dy;
    const t = length2 ? Math.min(1, Math.max(0, (x * dx + y * dy) / length2)) : 0;

    distance2 = Math.min(distance2, (x - t * dx) ** 2 + (y - t * dy) ** 2);

    if (end.y > point.y !== start.y > point.y && x < (dx * y) / dy) inside = !inside;

    start = end;
  }

  return (inside ? 1 : -1) * Math.sqrt(distance2);
}

export function containsPoint(polygons: Polygon[], point: Point): boolean {
  let inside = false;

  for (const polygon of polygons) {
    const distance = signedDistance(polygon, point);

    if (distance === 0) return true;

    if (distance > 0) inside = !inside;
  }

  return inside;
}

// The reader samples circular flashes at equal angles including the four extrema.
// Recover the nominal radius so a chord doesn't turn a marginal passing ring into a failure.
function circleDistance(polygon: Polygon, point: Point): number | undefined {
  if (polygon.length < 32 || polygon.length % 4 !== 0) return;

  const opposite = polygon[polygon.length / 2];
  const x = (polygon[0].x + opposite.x) / 2;
  const y = (polygon[0].y + opposite.y) / 2;
  const radius = Math.hypot(x - opposite.x, y - opposite.y);
  const chord = 2 * radius * Math.sin(Math.PI / polygon.length);
  let previous = polygon[polygon.length - 1];

  for (const vertex of polygon) {
    if (Math.abs(radius - Math.hypot(x - vertex.x, y - vertex.y)) > 0.000002) return;

    if (Math.abs(chord - Math.hypot(vertex.x - previous.x, vertex.y - previous.y)) > 0.000002) return;

    previous = vertex;
  }

  return radius - Math.hypot(x - point.x, y - point.y);
}

// Negative when a round drill breaks through an edge or lies outside copper.
export function ringWidth(copper: Polygon[], hole: Hole): number {
  let inside = false;
  let nearest = Infinity;

  for (const polygon of copper) {
    const distance = circleDistance(polygon, hole) ?? signedDistance(polygon, hole);

    if (distance > 0) inside = !inside;

    nearest = Math.min(nearest, Math.abs(distance));
  }

  const width = Math.round(((inside ? nearest : -nearest) - hole.diameter / 2) * 1e6);

  return width === 0 ? 0 : width / 1e6;
}

// Union with a trace can hide the circular outline of a pad. A single solid
// flash still guarantees at least its nominal ring, unless a later clear cut it.
export function ringOnLayer(layer: Layer, copper: Polygon[], hole: Hole): number {
  let width = ringWidth(copper, hole);

  if (width <= -hole.diameter / 2) return width;

  for (let i = layer.primitives.length - 1; i >= 0; i--) {
    const { clear, polygons } = layer.primitives[i];

    if (clear) break;

    if (polygons.length !== 1) continue;

    const distance = circleDistance(polygons[0], hole);

    if (distance !== undefined) width = Math.max(width, Math.round((distance - hole.diameter / 2) * 1e6) / 1e6);
  }

  return width;
}
