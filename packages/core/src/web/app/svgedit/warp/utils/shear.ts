import type { Point } from './field';

export type Matrix = [number, number, number, number, number, number];
export const identityMatrix: Matrix = [1, 0, 0, 1, 0, 0];

export function mapAffine([a, b, c, d, e, f]: Matrix, p: Point): Point {
  return { x: a * p.x + c * p.y + e, y: b * p.x + d * p.y + f };
}

// Project the pointer displacement onto the edge tangent. Weight it by signed distance
// from the opposite edge so every point of that line is fixed, including on rotated objects.
export function edgeShear(anchor: Point, edge: Point, delta: Point): Matrix {
  const dx = edge.x - anchor.x;
  const dy = edge.y - anchor.y;
  const length = Math.hypot(dx, dy);

  if (!length) throw new RangeError('Coincident edges');

  const nx = dx / length,
    ny = dy / length;
  const slope = (-ny * delta.x + nx * delta.y) / length;
  const k = Math.max(-Math.tan((80 * Math.PI) / 180), Math.min(Math.tan((80 * Math.PI) / 180), slope));
  const tx = -ny * k,
    ty = nx * k;
  const offset = -(nx * anchor.x + ny * anchor.y);

  return [1 + tx * nx, ty * nx, tx * ny, 1 + ty * ny, tx * offset, ty * offset];
}
