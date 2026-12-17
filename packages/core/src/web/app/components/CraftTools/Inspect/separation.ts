import type paper from 'paper';
import { SVGPathData } from 'svg-pathdata';

import type { ToolProps } from '../types';

import type { ContourError, Ring } from './geometry';
import type { RepairAction } from './repair';

export type MoveConstraints = Pick<ToolProps, 'bed' | 'canMove'>;

const label = (r: Ring) => r.piece.layer + ' #' + (r.id + 1);

// Preserve the outline and its joinery. Only a standalone cut can be shifted.
// Never separate a hole from its parent, engravings, tabs or other artwork.
export function separate(error: ContourError, rings: Ring[], { bed, canMove }: MoveConstraints): null | RepairAction {
  const { other, ring } = error;

  if (!other || error.reason !== 'crossing' || ring.piece === other.piece) return null;

  if (ring.piece.layer !== other.piece.layer || ring.piece.group !== other.piece.group) return null;

  const a = ring.path;
  const b = other.path;

  if (!a.closed || !b.closed || a.bounds.contains(b.bounds) || b.bounds.contains(a.bounds)) return null;

  if (!a.getIntersections(b).some((hit) => hit.isCrossing())) return null;

  const overlap = a.intersect(b, { insert: false }) as paper.CompoundPath | paper.Path;

  if (!Number.isFinite(overlap.area) || Math.abs(overlap.area) < 1e-8) return null;

  const options = [ring, other]
    .flatMap((moving) => {
      const fixed = moving === ring ? other : ring;
      const m = moving.path.bounds;
      const f = fixed.path.bounds;
      const clearance = 0.1;
      const dx = m.center.x < f.center.x ? f.left - m.right - clearance : f.right - m.left + clearance;
      const dy = m.center.y < f.center.y ? f.top - m.bottom - clearance : f.bottom - m.top + clearance;

      return [
        { dx, dy: 0 },
        { dx: 0, dy },
      ].map((v) => ({ ...v, fixed, moving, size: Math.hypot(v.dx, v.dy) }));
    })
    .sort((x, y) => x.size - y.size);

  for (const { dx, dy, fixed, moving, size } of options) {
    const { path, piece } = moving;
    const rect = path.bounds;
    const extent = dx ? rect.width : rect.height;

    if (size > Math.min(10, extent * 0.2) || (piece.element && piece.element.parentNode !== piece.group)) continue;

    const target = rect.clone();

    target.x += dx;
    target.y += dy;

    if (target.left < 0 || target.top < 0 || target.bottom > bed.height || target.right > bed.width) continue;

    if (
      rings.some(
        (r) =>
          r !== moving &&
          (r.piece === piece ||
            (r !== fixed &&
              (rect.expand(0.001).intersects(r.path.bounds) || target.expand(0.001).intersects(r.path.bounds)))),
      )
    ) {
      continue;
    }

    if (canMove && !canMove(piece, dx, dy)) continue;

    const d = new SVGPathData(piece.d).toAbs().translate(dx, dy).round(1e6).encode();
    const all = rect.unite(fixed.path.bounds).unite(target);

    return {
      edits: new Map([[moving, d]]),
      site: {
        center: { x: all.center.x, y: all.center.y },
        dropped: [],
        from: piece.d + fixed.path.pathData,
        kept: label(moving),
        kind: 'separate',
        removed: overlap.pathData,
        size,
        span: Math.max(all.width, all.height),
        to: d + fixed.path.pathData,
        x: error.point.x,
        y: error.point.y,
      },
    };
  }

  return null;
}
