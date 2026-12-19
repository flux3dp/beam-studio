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

  return rectangleBounds(rect.getAttribute('d') ?? '');
}

function rectangleBounds(d: string): Bounds | null {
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

function intersect(a: Bounds, b: Bounds): Bounds | null {
  const left = Math.max(a.left, b.left);
  const right = Math.min(a.right, b.right);
  const top = Math.max(a.top, b.top);
  const bottom = Math.min(a.bottom, b.bottom);

  return left < right && top < bottom ? { bottom, left, right, top } : null;
}

function rectanglePath({ bottom, left, right, top }: Bounds) {
  return `M${left} ${top}L${right} ${top}L${right} ${bottom}L${left} ${bottom}Z`;
}

// Partition a rectangle around its covered portion without introducing
// curved approximations, duplicate fills or a separate object per fragment.
function subtract(box: Bounds, cover: Bounds) {
  const overlap = intersect(box, cover);

  if (!overlap) return [box];

  const { bottom, left, right, top } = overlap;
  const pieces: Bounds[] = [];

  if (top > box.top) pieces.push({ ...box, bottom: top });

  if (bottom < box.bottom) pieces.push({ ...box, top: bottom });

  if (left > box.left) pieces.push({ ...overlap, left: box.left, right: left });

  if (right < box.right) pieces.push({ ...overlap, left: right, right: box.right });

  return pieces;
}

// Group opacity applies after painting the children. Color separation copies
// the group for each ink, so remove the opaque coverage of later fills first.
// Work only with simple rectangular fills sharing one local coordinate system.
export function separateOpaqueFills(doc: Document) {
  if (doc.querySelector('style')) return;

  let budget = 100_000;

  for (const group of doc.querySelectorAll('g[opacity]')) {
    const opacity = Number(group.getAttribute('opacity'));

    if (
      !(opacity > 0 && opacity < 1) ||
      group.childElementCount < 2 ||
      group.childElementCount > 64 ||
      group.closest('defs,[mask],[filter],[style],[stroke]:not([stroke="none"])')
    ) {
      continue;
    }

    const paths = Array.from(group.children);

    if (
      paths.some(
        (path) =>
          path.localName !== 'path' ||
          path.matches('[style],[transform],[mask],[filter],[clip-path],[opacity],[stroke]:not([stroke="none"])') ||
          !path.getAttribute('fill')?.startsWith('rgb(') ||
          path.getAttribute('fill-opacity') !== '1',
      )
    ) {
      continue;
    }

    const colors = paths.map((path) => path.getAttribute('fill'));

    if (new Set(colors).size === 1) continue;

    const boxes = paths.map((path) => rectangleBounds(path.getAttribute('d') ?? ''));

    if (!boxes.every((box): box is Bounds => !!box)) continue;

    for (let i = 0; i < paths.length - 1; i++) {
      let parts = [boxes[i]];

      for (let j = i + 1; j < boxes.length && parts.length; j++) {
        // Same-ink fills share a compositing group after color separation.
        if (colors[i] === colors[j]) continue;

        budget -= parts.length;

        if (budget < 0) return;

        parts = parts.flatMap((piece) => subtract(piece, boxes[j]));
      }

      if (!parts.length) paths[i].remove();
      else if (parts.length > 1 || parts[0] !== boxes[i]) paths[i].setAttribute('d', parts.map(rectanglePath).join(''));
    }
  }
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
        // SVG getBBox ignores clipping. For a solid rectangular fill,
        // measure and retain only the painted rectangle inside the viewport.
        const fill = path.getAttribute('fill');
        const rect =
          fill && fill !== 'none' && !fill.startsWith('url(') && !path.hasAttribute('clip-path') && rectangleBounds(d);

        if (rect) {
          const visible = intersect(rect, box);

          if (!visible) {
            group.remove();
          } else if (
            visible.left !== rect.left ||
            visible.right !== rect.right ||
            visible.top !== rect.top ||
            visible.bottom !== rect.bottom
          ) {
            path.setAttribute('d', rectanglePath(visible));
          }

          continue;
        }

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
