import type { Point } from '../ObjectPreview/types';

import type { Sheet, Vec3 } from './types';

function contains(ring: Point[], x: number, y: number) {
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];

    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }

  return inside;
}

// The clicked cap can be concave, disconnected, or contain a hole.
// Pick an interior triangle when its box centre would be in empty space.
export function snapFace(sheet: Sheet, hit: Vec3, normal: Vec3): Vec3 {
  const [x, y] = hit;
  const { contours, positions, thickness, z } = sheet;

  if (Math.abs(normal[2]) > 0.99) {
    const plane = z + (normal[2] > 0 ? thickness : 0);
    const outer = contours.find((ring) => contains(ring, x, y));

    if (!outer) return [x, y, plane];

    let left = Infinity,
      right = -Infinity,
      bottom = Infinity,
      top = -Infinity;

    for (const [px, py] of outer) {
      left = Math.min(left, px);
      right = Math.max(right, px);
      top = Math.max(top, py);
      bottom = Math.min(bottom, py);
    }

    const cx = (left + right) / 2,
      cy = (top + bottom) / 2;

    if (contains(outer, cx, cy) && contours.filter((r) => contains(r, cx, cy)).length % 2 === 1) return [cx, cy, plane];

    let nearest = Infinity;
    let result: Vec3 = [x, y, plane];

    for (let i = 0; i < positions.length; i += 9) {
      if (positions[i + 2] !== 1 || positions[i + 5] !== 1 || positions[i + 8] !== 1) continue;

      const px = (positions[i] + positions[i + 3] + positions[i + 6]) / 3;
      const py = (positions[i + 1] + positions[i + 4] + positions[i + 7]) / 3;
      const distance = (px - cx) ** 2 + (py - cy) ** 2;

      if (distance < nearest && px >= left && px <= right && py >= bottom && py <= top && contains(outer, px, py)) {
        nearest = distance;
        result = [px, py, plane];
      }
    }

    return result;
  }

  let nearest = Infinity;
  let result: Vec3 = [x, y, z + thickness / 2];

  for (const contour of contours) {
    for (let i = 0; i < contour.length; i++) {
      const [a, b] = contour[i],
        [c, d] = contour[(i + 1) % contour.length];
      const dx = c - a,
        dy = d - b;
      const len = dx * dx + dy * dy;

      if (!len || Math.abs(dx * normal[0] + dy * normal[1]) > Math.sqrt(len) * 1e-4) continue;

      const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / len));
      const dist = (x - a - dx * t) ** 2 + (y - b - dy * t) ** 2;

      if (dist < nearest) {
        nearest = dist;
        result = [(a + c) / 2, (b + d) / 2, z + thickness / 2];
      }
    }
  }

  return result;
}
