import { SVGPathData } from 'svg-pathdata';

type Point = { x: number; y: number };
type Bounds = { bottom: number; left: number; right: number; top: number };

// Cairo emits page clips as one closed rectangle. Reject holes, transforms, rounded
// corners and other shapes even if they happen to share a rectangle's bounding box.
function rectangle(clip: Element): Bounds | null {
  if (
    clip.localName !== 'clipPath' ||
    clip.childElementCount !== 1 ||
    (clip.getAttribute('clipPathUnits') ?? 'userSpaceOnUse') !== 'userSpaceOnUse' ||
    clip.matches('[transform],[clip-path],[style]')
  ) {
    return null;
  }

  const rect = clip.firstElementChild!;

  if (rect.localName !== 'path' || rect.matches('[transform],[clip-path],[style],[display],[visibility]')) return null;

  const d = rect.getAttribute('d') ?? '';

  if (d.length > 512 || /[^MLZz0-9.,\s-]/.test(d)) return null;

  const commands = SVGPathData.parse(d);

  if (commands.pop()?.type !== SVGPathData.CLOSE_PATH || commands[0]?.type !== SVGPathData.MOVE_TO) return null;

  if (!commands.slice(1).every((cmd) => cmd.type === SVGPathData.LINE_TO)) return null;

  const points = commands as Point[];
  const [a, b, c, e, end] = points;

  if (points.length < 4 || points.length > 5 || (end && (a.x !== end.x || a.y !== end.y))) return null;

  if (a.x !== e.x || b.x !== c.x || a.y !== b.y || c.y !== e.y) return null;

  return { bottom: Math.max(a.y, c.y), left: Math.min(a.x, c.x), right: Math.max(a.x, c.x), top: Math.min(a.y, c.y) };
}

function enclosesStroke(box: Bounds, path: Element): boolean {
  if (
    path.localName !== 'path' ||
    path.getAttribute('fill') !== 'none' ||
    path.getAttribute('stroke-linecap') !== 'butt' ||
    path.getAttribute('stroke-linejoin') !== 'miter' ||
    path.matches(
      '[transform],[style],[clip-path],[filter],[mask],[marker-start],[marker-mid],[marker-end],[vector-effect]',
    )
  ) {
    return false;
  }

  const radius = Number(path.getAttribute('stroke-width')) / 2;
  const limit = Number(path.getAttribute('stroke-miterlimit'));
  const d = path.getAttribute('d') ?? '';

  if (!(radius > 0 && limit >= 1) || d.length > 65536 || /[^MLCZz0-9.,\s-]/.test(d)) return false;

  const commands = SVGPathData.parse(d);
  const start = commands.shift();

  if (start?.type !== SVGPathData.MOVE_TO || commands.pop()?.type !== SVGPathData.CLOSE_PATH) return false;

  // The compatibility converter may append a zero-length move back to the same start.
  const last = commands.at(-1);

  if (last?.type === SVGPathData.MOVE_TO && last.x === start.x && last.y === start.y) {
    commands.pop();

    if (commands.pop()?.type !== SVGPathData.CLOSE_PATH) return false;
  }

  // A cubic lies inside its control polygon. Leave enough room for the stroke as
  // well as the joins, without flattening the path or changing its coordinates.
  const inside = ({ x, y }: Point, pad: number) =>
    x > box.left + pad && x < box.right - pad && y > box.top + pad && y < box.bottom - pad;
  const points: Point[] = [start];

  for (const cmd of commands) {
    if (cmd.type === SVGPathData.CURVE_TO) {
      points.push({ x: cmd.x1, y: cmd.y1 }, { x: cmd.x2, y: cmd.y2 });
    } else if (cmd.type !== SVGPathData.LINE_TO) {
      return false;
    }

    points.push(cmd);
  }

  return points.every((point, i) => {
    if (inside(point, radius * limit)) return true;

    const before = points[i - 1];
    const after = points[i + 1];

    if (!before || !after) return false;

    // At a join with turning angle t the miter extends radius / cos(t/2).
    // A zero tangent or a reversal cannot establish containment here.
    const dx = point.x - before.x;
    const dy = point.y - before.y;
    const ex = after.x - point.x;
    const ey = after.y - point.y;
    const cosine = (dx * ex + dy * ey) / (Math.hypot(dx, dy) * Math.hypot(ex, ey));

    return inside(point, radius * Math.sqrt(2 / (1 + cosine)));
  });
}

/** Only on detached, sanitized divider output, after path transforms have been applied. */
export function removeRedundantStrokeClips(doc: Document): void {
  if (!doc.querySelector('clipPath') || doc.querySelector('style')) return;

  for (const group of doc.querySelectorAll('g[clip-path]')) {
    if (group.childElementCount !== 1 || group.closest('defs,[mask],[filter],[style]')) continue;

    const id = group.getAttribute('clip-path')?.match(/^url\(#([^()]+)\)$/)?.[1];
    const clip = id && doc.getElementById(id);

    if (!clip) continue;

    try {
      const box = rectangle(clip);

      if (!box) continue;

      const path = group.firstElementChild!;
      const d = path.getAttribute('d');

      // A fully clipped fill must not contribute a layer or change the placement origin.
      // Compare only plain paths in the clip's local coordinates.
      if (
        path.localName === 'path' &&
        d &&
        d.length <= 65536 &&
        !path.hasAttribute('transform') &&
        !path.closest(
          '[style],[filter],[marker],[marker-start],[marker-mid],[marker-end],[stroke]:not([stroke="none"])',
        )
      ) {
        const { maxX, maxY, minX, minY } = new SVGPathData(d).getBounds();

        if (
          [minX, minY, maxX, maxY].every(Number.isFinite) &&
          (maxX < box.left || maxY < box.top || minX > box.right || minY > box.bottom)
        ) {
          group.remove();
          continue;
        }
      }

      if (enclosesStroke(box, path)) group.removeAttribute('clip-path');
    } catch {
      // Unrecognized geometry keeps the original clip and disassembly protection.
    }
  }
}
