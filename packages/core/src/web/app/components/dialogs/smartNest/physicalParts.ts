import getClipperLib from '@core/helpers/clipper/getClipperLib';
import type { Path } from '@core/helpers/clipper/offset/constants';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import { corners, type Run, type SourceGeometry } from './partGeometry';
import { bounds } from './placement';
import { strokeEnvelope } from './strokeEnvelope';

export interface Piece {
  cutouts: IPoint[][];
  members: number[];
  points: IPoint[];
}

const scale = 1000;
const polygon = (points: IPoint[]): Path =>
  points.map(({ x, y }) => ({ X: Math.round(x * scale), Y: Math.round(y * scale) }));
const area = (path: Path): number => Math.abs(getClipperLib().Clipper.Area(path));

type Box = ReturnType<typeof bounds>;

const contains = (a: Box, b: Box) => a.minX <= b.minX && a.maxX >= b.maxX && a.minY <= b.minY && a.maxY >= b.maxY;
const intersects = (a: Box, b: Box) => a.minX <= b.maxX && a.minY <= b.maxY && a.maxX >= b.minX && a.maxY >= b.minY;

// A vertex test alone misses a slot spanning the notch in a concave outline.
export function inside(outer: Path, inner: Path): boolean {
  const lib = getClipperLib();
  const clip = new lib.Clipper();
  const diff: Path[] = [];

  return (
    clip.AddPath(inner, lib.PolyType.ptSubject, true) &&
    clip.AddPath(outer, lib.PolyType.ptClip, true) &&
    clip.Execute(lib.ClipType.ctDifference, diff) &&
    !diff.length
  );
}

// Prefer the greatest actual overlap when one engraving straddles two parts.
// A score is measured along its stroke, including when the score is a loop.
function overlap(outer: Path, run: Run) {
  const lib = getClipperLib();
  const clip = new lib.Clipper();
  const path = polygon(run.points);
  // A sub-pixel filled leaf vein can collapse to a retraced line during
  // sampling. Measure its stroke in that case instead of losing the mark.
  const filled = run.kind === 'art' && area(path) > 0;

  if (!filled && run.kind === 'score') path.push(path[0]);

  if (!clip.AddPath(path, lib.PolyType.ptSubject, filled) || !clip.AddPath(outer, lib.PolyType.ptClip, true)) return 0;

  if (filled) {
    const result: Path[] = [];

    return clip.Execute(lib.ClipType.ctIntersection, result) ? result.reduce((sum, p) => sum + area(p), 0) : 0;
  }

  const result = new lib.PolyTree();

  if (!clip.Execute(lib.ClipType.ctIntersection, result)) return 0;

  const strokes: Path[] = lib.Clipper.OpenPathsFromPolyTree(result);
  let length = 0;

  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i++) {
      length += Math.hypot(stroke[i].X - stroke[i - 1].X, stroke[i].Y - stroke[i - 1].Y);
    }
  }

  return length;
}

function candidate(source: SourceGeometry, index: number) {
  const rings = source.runs
    .filter((r) => r.kind === 'cut')
    .map(({ points }) => {
      const path = polygon(points);

      return { area: area(path), box: bounds(points), path, points };
    })
    .sort((a, b) => b.area - a.area);
  const [outer, ...inner] = rings;

  // A disjoint compound glyph still travels as a single object. Its empty
  // bounding rectangle must not adopt unrelated objects as if it were a cut.
  if (!outer?.area || inner.some((r) => !contains(outer.box, r.box) || !inside(outer.path, r.path))) return;

  // An attached score may cross an edge. A separate stroke on the same SVG
  // path must instead travel inside a conservative box with the cut.
  if (source.runs.some((run) => run.kind !== 'cut' && !overlap(outer.path, run))) return;

  return {
    ...outer,
    index,
    piece: { cutouts: inner.map((r) => r.points), members: [index], points: outer.points },
  };
}

function standalone({ runs, width }: SourceGeometry) {
  if (runs.every((r) => r.kind === 'open')) {
    return strokeEnvelope(
      runs.map((r) => r.points),
      width,
    );
  }

  if (runs.length === 1 && area(polygon(runs[0].points))) return runs[0].points;

  const { maxX, maxY, minX, minY } = bounds(runs.flatMap((r) => r.points));

  return corners(minX, minY, maxX, maxY);
}

/**
 * Build virtual parts only. Source indices refer to the editor's existing
 * group units, so no SVG paths change parent, style or layer during search.
 */
export function physicalParts(sources: SourceGeometry[]): Piece[] {
  const cuts = sources.map(candidate);
  const ordered = cuts.filter((c) => c !== undefined).sort((a, b) => b.area - a.area);
  const roots: typeof ordered = [];

  for (const cut of ordered) {
    const owner = roots.find((r) => r.area > cut.area && contains(r.box, cut.box) && inside(r.path, cut.path));

    if (!owner) {
      roots.push(cut);
      continue;
    }

    owner.piece.members.push(cut.index);
    owner.piece.cutouts.push(cut.points, ...cut.piece.cutouts);
  }

  const result: Piece[] = roots.map((r) => r.piece);

  sources.forEach((source, index) => {
    if (cuts[index]) return;

    const extent = bounds(source.runs.flatMap((r) => r.points));
    // A compound can hold several disconnected slots in one parent. Never
    // infer containment from their combined box, or split the SVG element.
    const slots = source.runs.filter((r) => r.kind === 'cut');

    if (slots.length) {
      const sheet = roots.find(
        (root) =>
          contains(root.box, extent) &&
          source.runs.every((run) =>
            run.kind === 'cut' ? inside(root.path, polygon(run.points)) : overlap(root.path, run) > 0,
          ),
      );

      if (sheet) {
        sheet.piece.members.push(index);
        sheet.piece.cutouts.push(...slots.map((slot) => slot.points));
      } else {
        result.push({ cutouts: [], members: [index], points: standalone(source) });
      }

      return;
    }

    let best = 0;
    let owner: Piece | undefined;

    for (const root of roots) {
      if (source.groupBox || !intersects(root.box, extent)) continue;

      const score = source.runs.reduce((sum, r) => sum + overlap(root.path, r), 0);

      if (score > best) {
        best = score;
        owner = root.piece;
      }
    }

    if (owner) owner.members.push(index);
    else result.push({ cutouts: [], members: [index], points: standalone(source) });
  });

  return result.sort((a, b) => a.members[0] - b.members[0]);
}
