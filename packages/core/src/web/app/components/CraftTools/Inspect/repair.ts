import { SVGPathData } from 'svg-pathdata';

import { readPaths } from '@core/app/svgedit/dashes/geometry';

import type { Piece } from '../types';

import { ContourError, inspect, type Inspection, isSelfIntersection, readContours, type Ring } from './geometry';
import { trimMicroLoop } from './microLoop';
import { closedFaces, openFixes } from './openCuts';
import { type MoveConstraints, separate } from './separation';

interface Site {
  center?: { x: number; y: number };
  dropped: string[];
  from: string;
  kept: string;
  kind: 'close' | 'duplicates' | 'self' | 'separate' | 'trim';
  removed: string;
  size: number;
  span?: number;
  to: string;
  x: number;
  y: number;
}

export interface RepairPlan {
  after: number;
  before: number;
  changes: Record<string, string>;
  kind: 'mixed' | Site['kind'];
  selected: (indices: number[]) => null | Record<string, string>;
  sites: Site[];
}

const label = (ring: Ring) => ring.piece.layer + ' #' + (ring.id + 1);

// Split at absolute moves so deleting one contour never shifts a relative
// sibling. Preserve the commands of the remaining contours, including arcs.
function rewrite(piece: Piece, edits: Map<number, string>, translating: boolean) {
  const { commands } = new SVGPathData(piece.d).toAbs();
  const starts = commands.flatMap(({ type }, i) => (type === SVGPathData.MOVE_TO ? [i] : []));

  if (
    starts[0] !== 0 ||
    starts.length !== readPaths(piece.d).children.length ||
    [...edits.keys()].some((i) => i >= starts.length)
  ) {
    return null;
  }

  const parts = starts.map((start, i) => commands.slice(start, starts[i + 1]));

  // Paper converts elliptical arcs to cubics on input. Do not silently change
  // an unrelated arc elsewhere on the outline when clipping a loop.
  if (!translating && parts.some((part, i) => edits.get(i) && part.some(({ type }) => type === SVGPathData.ARC))) {
    return null;
  }

  return parts.map((part, i) => edits.get(i) ?? SVGPathData.encode(part)).join('');
}

function hasSpecialProcessing(piece: Piece) {
  return !!piece.element?.closest('[data-tabs],[data-code],[data-textpath-g],[data-params-label],[data-pnc-cut]');
}

export interface RepairAction {
  edits: Map<Ring, string>;
  site: Site;
}

function collect(pieces: Piece[], result: ContourError | Inspection) {
  const { count, duplicates, rings } = readContours(pieces);
  const actions: RepairAction[] = [];

  for (const [keep, copies] of duplicates) {
    if (hasSpecialProcessing(keep.piece)) continue;

    const { bounds, pathData } = keep.path;

    if (copies.some(({ piece }) => keep.piece.layer !== piece.layer || keep.piece.group !== piece.group)) continue;

    actions.push({
      edits: new Map(copies.map((copy) => [copy, ''])),
      site: {
        dropped: copies.map(label),
        from: pathData,
        kept: label(keep),
        kind: 'duplicates',
        removed: pathData,
        size: Math.max(bounds.width, bounds.height),
        to: pathData,
        x: bounds.center.x,
        y: bounds.center.y,
      },
    });
  }

  if (result instanceof ContourError) {
    if (rings.some(({ path }) => !path.closed) && !closedFaces(rings)) {
      for (const { edits, ...proposal } of openFixes(rings)) {
        actions.push({ edits, site: { ...proposal, dropped: [], kept: [...edits.keys()].map(label).join(' · ') } });
      }
    }

    for (const ring of rings) {
      if (!ring.path.closed) continue;

      const hit = ring.path.getIntersections(ring.path).find(isSelfIntersection);

      if (!hit) continue;

      const cut = trimMicroLoop(new ContourError('self', ring, hit.point));

      if (!cut) continue;

      actions.push({
        edits: new Map([[ring, cut.d]]),
        site: {
          dropped: [],
          from: ring.path.pathData,
          kept: label(ring),
          kind: 'self',
          removed: cut.removed,
          size: cut.size,
          to: cut.d,
          x: hit.point.x,
          y: hit.point.y,
        },
      });
    }
  }

  return { actions, count };
}

// Merge by source and subpath once. A deselected contour inside the same SVG
// element must survive even if several of its siblings are removed.
function materialize(pieces: Piece[], actions: RepairAction[]) {
  const byPiece = new Map<Piece, Map<number, string>>();
  const translations = new Set<Piece>();
  let removed = 0;

  for (const { edits, site } of actions) {
    for (const [{ piece, subpath }, d] of edits) {
      if (hasSpecialProcessing(piece)) return null;

      const parts = byPiece.get(piece) ?? new Map<number, string>();

      if (parts.has(subpath)) return null;

      if (site.kind === 'separate') translations.add(piece);

      if (!d) removed++;

      parts.set(subpath, d);
      byPiece.set(piece, parts);
    }
  }

  const candidate: Piece[] = [];
  const changes = new Map<string, string>();

  for (const piece of pieces) {
    const parts = byPiece.get(piece);
    const d = parts ? rewrite(piece, parts, translations.has(piece)) : piece.d;

    if (d === null) return null;

    if (parts) changes.set(piece.id, d);

    if (d) candidate.push(parts ? { ...piece, d } : piece);
  }

  if (!changes.size || byPiece.size !== changes.size) return null;

  return { candidate, changes: Object.fromEntries(changes), removed };
}

function check(pieces: Piece[]) {
  try {
    return inspect(pieces);
  } catch (e) {
    if (e instanceof ContourError) return e;

    throw e;
  }
}

export function prepareRepair(
  pieces: Piece[],
  result: ContourError | Inspection,
  constraints?: MoveConstraints,
): null | RepairPlan {
  try {
    if (pieces.some((p) => !p.id) || new Set(pieces.map((p) => p.id)).size !== pieces.length) return null;

    const { actions, count: before } = collect(pieces, result);
    let batch = materialize(pieces, actions);
    let outcome = batch ? check(batch.candidate) : result;

    // Re-evaluate placement after each move. Restrict repairs to disjoint
    // pairs, so keeping one pair unchanged cannot invalidate another move.
    const moved = new Set<Piece>();

    while (outcome instanceof ContourError && outcome.reason === 'crossing' && constraints && moved.size < 16) {
      const pair = [outcome.ring.piece, outcome.other?.piece];

      if (pair.some((p) => !p || moved.has(p) || !pieces.includes(p))) return null;

      const { rings } = readContours(batch?.candidate ?? pieces);
      const crossing = outcome;
      const moving = rings.find((r) => r.id === crossing.ring.id);
      const fixed = rings.find((r) => r.id === crossing.other?.id);

      if (!moving || !fixed) return null;

      const action = separate(new ContourError('crossing', moving, outcome.point, fixed), rings, constraints);

      if (!action) return null;

      moved.add(moving.piece);
      moved.add(fixed.piece);
      actions.push(action);
      batch = materialize(pieces, actions);

      if (!batch) return null;

      outcome = check(batch.candidate);
    }

    if (!batch || outcome instanceof ContourError || outcome.duplicates.size || !outcome.roots.length) return null;

    const { changes, removed } = batch;
    const sites = actions.map(({ site }) => site);
    const kind = sites.every((site) => site.kind === sites[0].kind) ? sites[0].kind : 'mixed';

    // Full repair must validate. Partial selection can intentionally leave a
    // known gap, loop or overlap. Do not accept a different failure type.
    const selected = (indices: number[]) => {
      if (
        !indices.length ||
        new Set(indices).size !== indices.length ||
        indices.some((i) => !Number.isInteger(i) || !actions[i])
      ) {
        return null;
      }

      if (indices.length === actions.length) return changes;

      try {
        const partial = materialize(
          pieces,
          indices.map((i) => actions[i]),
        );

        if (!partial) return null;

        const post = check(partial.candidate);

        if (post instanceof ContourError) {
          const remaining = actions.filter((_, i) => !indices.includes(i));
          const expected = remaining.some(
            ({ site }) =>
              (post.reason === 'open' && (site.kind === 'trim' || site.kind === 'close')) ||
              (post.reason === 'self' && site.kind === 'self') ||
              (post.reason === 'crossing' && site.kind === 'separate'),
          );

          if (!expected) return null;
        }

        return partial.changes;
      } catch {
        return null;
      }
    };

    return { after: before - removed, before, changes, kind, selected, sites };
  } catch {
    return null;
  }
}
