import { SVGPathData as SVG } from 'svg-pathdata';

import { cross, type Point, subtract } from '@core/app/svgedit/warp/utils/field';
import { preparePath } from '@core/app/svgedit/warp/utils/path';

import type { Piece, ToolProps } from '../types';

interface Vertex extends Point {
  indices: number[];
  line: boolean;
}

interface Feature {
  depth: number;
  edgePoints?: Vertex[];
  id: string;
  kind: 'hole' | 'slot' | 'tab';
  nodes: Vertex[];
  width: number;
}

export interface Settings {
  depth: boolean;
  original: number;
  slot: number;
  tab: boolean;
  target: number;
  tolerance: number;
  width: boolean;
}

interface Drawing {
  commands: SVG['commands'];
  contours: Vertex[][];
  features: Feature[];
  id: string;
  skipped: number;
}

const eps = 1e-6;
const length = (v: Point) => Math.hypot(v.x, v.y);
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const scale = (v: Point, factor: number) => ({ x: v.x * factor, y: v.y * factor });
const unit = (v: Point) => scale(v, 1 / length(v));
const aligned = (a: Point, b: Point) => dot(a, b) > 0 && Math.abs(cross(unit(a), unit(b))) < 0.001;

// The four nodes go from the near shoulder around the U to the far shoulder.
// Winding makes concave and convex U shapes distinguishable after a reflection.
function detect(nodes: Vertex[], prefix: string): Feature[] {
  const count = nodes.length;
  const at = (i: number) => nodes[(i + count) % count];
  const area = nodes.reduce((sum, p, i) => sum + cross(p, at(i + 1)), 0);
  const features: Feature[] = [];
  const hole = count === 4;

  if (Math.abs(area) < eps || (!hole && count < 6)) return [];

  for (let i = 0; i < count; i++) {
    const a = at(i);
    const b = at(i + 1);
    const c = at(i + 2);
    const d = at(i + 3);

    if (!a.line || !b.line || !c.line || !d.line || (!hole && !at(i + 4).line)) continue;

    const side = subtract(b, a);
    const face = subtract(c, b);
    const depth = length(side);
    const width = length(face);

    if (Math.min(width, depth) < 0.01 || Math.abs(dot(unit(side), unit(face))) > 0.001) continue;

    if (length(subtract(side, subtract(c, d))) > 0.003) continue;

    if (hole) {
      // Mortises grow equally on both sides of the short axis. Squares are ambiguous.
      if (width >= depth - 0.003) continue;
    } else if (!aligned(subtract(a, at(i - 1)), face) || !aligned(subtract(at(i + 4), d), face)) {
      continue;
    }

    const kind = hole ? 'hole' : cross(side, face) * area > 0 ? 'tab' : 'slot';

    features.push({ depth, id: prefix + '-' + i, kind, nodes: [a, b, c, d], width });

    if (hole) break;
  }

  return features;
}

function inspect(piece: Piece): Drawing {
  const { d, id } = piece;
  const commands = new SVG(d).toAbs().normalizeHVZ(false).normalizeST().commands;
  const segments = preparePath(d, { height: 1, width: 1, x: 0, y: 0 });
  const contours: Vertex[][] = [];
  const features: Feature[] = [];
  let nodes: Vertex[] = [];
  let skipped = 0;
  let samples = 0;
  const finish = (closed: boolean) => {
    if (!nodes.length) return;

    const last = nodes[nodes.length - 1];

    if (nodes.length > 1 && length(subtract(nodes[0], last)) < eps) {
      nodes[0].indices.push(...last.indices);
      nodes[0].line = last.line;
      nodes.pop();
      closed = true;
    }

    if (closed) {
      const prefix = id + '-' + contours.length;
      let corners = nodes;

      // A straight edge may have additional anchors. Keep them in the output
      // and in collision checks, using just the four turns for hole detection.
      if (nodes.length > 4 && nodes.every((v) => v.line)) {
        const turns = nodes.filter((p, i) => {
          const before = nodes[(i + nodes.length - 1) % nodes.length];
          const after = nodes[(i + 1) % nodes.length];
          const a = subtract(p, before);
          const b = subtract(after, p);

          return dot(a, b) <= 0 || Math.abs(cross(a, b)) > eps * (length(a) + length(b));
        });

        if (turns.length === 4) corners = turns;
      }

      const found = detect(corners, prefix);

      if (corners !== nodes && found[0]) found[0].edgePoints = nodes.filter((node) => !corners.includes(node));

      features.push(...found);
    } else {
      skipped++;
      // A missing closing segment should never participate in collision checks.
      nodes[0].line = false;
    }

    contours.push(nodes);
    nodes = [];
  };

  // Sample only for winding and collision checks, never to serialize the output.
  segments.forEach((seg, i) => {
    if (seg.kind === 'move') finish(false);

    if (seg.kind === 'close') {
      finish(true);

      return;
    }

    if (!nodes.length && seg.kind !== 'move') throw new Error('Implicit subpath');

    const line = seg.kind === 'move' || commands[i].type === SVG.LINE_TO;
    const count = Math.max(1, Math.ceil(Math.sqrt(seg.acceleration / (8 * 0.005))));

    samples += count;

    if (!Number.isFinite(samples + seg.end.x + seg.end.y) || samples > 100000) throw new Error('Complex path');

    for (let k = 1; k < count; k++) nodes.push({ ...seg.at!(k / count), indices: [], line: false });

    const prev = nodes.at(-1);

    if (prev && line && length(subtract(seg.end, prev)) < eps) prev.indices.push(i);
    else nodes.push({ ...seg.end, indices: [i], line });
  });
  finish(false);

  return { commands, contours, features, id, skipped };
}

export function scan(pieces: Piece[]) {
  return pieces.map((piece) => {
    try {
      return inspect(piece);
    } catch {
      return { commands: [], contours: [], features: [], id: piece.id, skipped: 1 } as Drawing;
    }
  });
}

function intersects(a: Point, b: Point, c: Point, d: Point) {
  if (
    Math.max(a.x, b.x) < Math.min(c.x, d.x) - eps ||
    Math.min(a.x, b.x) > Math.max(c.x, d.x) + eps ||
    Math.max(a.y, b.y) < Math.min(c.y, d.y) - eps ||
    Math.min(a.y, b.y) > Math.max(c.y, d.y) + eps
  ) {
    return false;
  }

  const side = (p: Point, q: Point, r: Point) => cross(subtract(q, p), subtract(r, p));

  return side(a, b, c) * side(a, b, d) <= eps * eps && side(c, d, a) * side(c, d, b) <= eps * eps;
}

interface Edge {
  a: Vertex;
  b: Vertex;
  p: Point;
  q: Point;
}

// A moved face can pass completely over a small hole without crossing it at
// either endpoint of the adjustment. Include the area swept by that face.
function swept({ a, b, p, q }: Edge, point: Point) {
  if (Math.abs(cross(subtract(b, a), subtract(p, a))) < eps) return false;

  const turns = [a, b, q, p].map((v, i, ring) => cross(subtract(ring[(i + 1) % 4], v), subtract(point, v)));

  return turns.every((n) => n > eps) || turns.every((n) => n < -eps);
}

function validate(edges: Edge[]) {
  let checks = 0;

  for (const edge of edges) {
    const { a, b, p, q } = edge;

    if (a === p && b === q) continue;

    if (dot(subtract(q, p), subtract(b, a)) <= eps * eps) return 'collapse';

    for (const other of edges) {
      if (++checks > 8000000) return 'complex';

      if (a === other.a || a === other.b || b === other.a || b === other.b) continue;

      if (
        Math.min(a.x, p.x, b.x, q.x) > Math.max(other.a.x, other.b.x, other.p.x, other.q.x) + eps ||
        Math.max(a.x, p.x, b.x, q.x) < Math.min(other.a.x, other.b.x, other.p.x, other.q.x) - eps ||
        Math.min(a.y, p.y, b.y, q.y) > Math.max(other.a.y, other.b.y, other.p.y, other.q.y) + eps ||
        Math.max(a.y, p.y, b.y, q.y) < Math.min(other.a.y, other.b.y, other.p.y, other.q.y) - eps
      ) {
        continue;
      }

      if (
        swept(edge, other.a) ||
        intersects(p, q, other.p, other.q) ||
        intersects(a, p, other.a, other.b) ||
        intersects(b, q, other.a, other.b)
      ) {
        return 'cross';
      }
    }
  }

  return null;
}

// Only inspect stationary pieces near a moving edge. Cache their immutable
// geometry for this dialog, so typing a size never reparses the whole sheet.
export function stationaryEdges(pieces: Piece[]) {
  const stationary = pieces.filter((piece) => !piece.selected);
  const cache = new Map<Piece, Edge[]>();

  return (edges: Edge[]) => {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;

    for (const { a, b, p, q } of edges) {
      if (a === p && b === q) continue;

      left = Math.min(left, a.x, b.x, p.x, q.x);
      right = Math.max(right, a.x, b.x, p.x, q.x);
      top = Math.min(top, a.y, b.y, p.y, q.y);
      bottom = Math.max(bottom, a.y, b.y, p.y, q.y);
    }

    if (left > right) return;

    for (const piece of stationary) {
      if (
        piece.x > right + eps ||
        piece.x + piece.width < left - eps ||
        piece.y > bottom + eps ||
        piece.y + piece.height < top - eps
      ) {
        continue;
      }

      let fixed = cache.get(piece);

      if (!fixed) {
        fixed = [];
        for (const nodes of scan([piece])[0].contours) {
          for (let i = 0; i < nodes.length; i++) {
            const b = nodes[i];

            if (!i && !b.line && b.indices.length === 1) continue;

            const a = nodes[(i + nodes.length - 1) % nodes.length];

            fixed.push({ a, b, p: a, q: b });
          }
        }
        cache.set(piece, fixed);
      }

      for (const edge of fixed) edges.push(edge);
    }
  };
}

export function resize(
  drawings: Drawing[],
  settings: Settings,
  excluded: Set<string>,
  bed: ToolProps['bed'],
  addStationary?: ReturnType<typeof stationaryEdges>,
) {
  const { original, slot, target, tolerance } = settings;
  const matches = (value: number) => Math.abs(value - original) <= tolerance + eps;
  const changes: Record<string, string> = Object.create(null);
  const edges: Edge[] = [];
  const highlights: Array<{
    after: string;
    before: string;
    depth: boolean;
    feature: Feature;
    selected: boolean;
    width: boolean;
  }> = [];
  let shared = 0;
  let outside = false;
  let skipped = 0;

  for (const { commands, contours, features, id, skipped: count } of drawings) {
    skipped += count;

    const moves = new Map<Vertex, Point>();

    const move = (node: Vertex, delta: Point) => {
      if (length(delta) < eps) return;

      const base = moves.get(node) ?? node;
      const point = { x: base.x + delta.x, y: base.y + delta.y };

      moves.set(node, point);
    };
    const position = (node: Vertex) => moves.get(node) ?? node;
    const enabled = features
      .map((feature) => ({
        depth:
          feature.kind !== 'hole' && (feature.kind === 'tab' ? settings.tab : settings.depth) && matches(feature.depth),
        feature,
        width: feature.kind !== 'tab' && settings.width && matches(feature.width),
      }))
      .filter((item) => item.depth || item.width);

    // The shoulders at either end of a run tell which face is the baseline.
    // Tab–gap–tab grows both tabs. Slot–land–slot moves the two recesses.
    const neighbours = new Map<Vertex, Feature[]>();

    for (const { depth, feature } of enabled) {
      if (!depth) continue;

      for (const vertex of feature.nodes) neighbours.set(vertex, [...(neighbours.get(vertex) ?? []), feature]);
    }

    const rejected = new Set<Feature>();
    const visited = new Set<Feature>();

    for (const { depth, feature } of enabled) {
      if (!depth || visited.has(feature)) continue;

      const stack = [feature];
      const row: Feature[] = [];

      while (stack.length) {
        const here = stack.pop()!;

        if (visited.has(here)) continue;

        visited.add(here);
        row.push(here);
        for (const node of here.nodes) stack.push(...(neighbours.get(node) ?? []));
      }

      const preferTabs = row.filter((f) => f.kind === 'tab').length > row.length / 2;

      for (const f of row) if ((f.kind === 'tab') !== preferTabs) rejected.add(f);
    }

    // A shared shoulder rules out a second depth adjustment, not a width change.
    for (const item of enabled) {
      if (rejected.has(item.feature)) item.depth = false;
    }

    const candidates = enabled.filter((item) => item.depth || item.width);

    shared += rejected.size;
    for (const { depth, feature, width } of candidates) {
      const [a, b, c, d] = feature.nodes;
      const selected = !excluded.has(feature.id);

      if (selected && depth) {
        const offset = scale(unit(subtract(b, a)), target - feature.depth);

        move(b, offset);
        move(c, offset);
      }

      if (selected && width) {
        const offset = scale(unit(subtract(c, b)), (slot - feature.width) / 2);

        move(a, scale(offset, -1));
        move(b, scale(offset, -1));
        move(c, offset);
        move(d, offset);

        if (feature.edgePoints) {
          const axis = unit(subtract(c, b));

          for (const point of feature.edgePoints) {
            const u = dot(subtract(point, b), axis) / feature.width;

            move(point, scale(offset, 2 * u - 1));
          }
        }
      }
    }

    for (const { depth, feature, width } of candidates) {
      const { kind, nodes } = feature;
      const line = (points: Point[]) =>
        'M' + points.map((p) => p.x + ' ' + p.y).join('L') + (kind === 'hole' ? 'Z' : '');

      highlights.push({
        after: line(nodes.map(position)),
        before: line(nodes),
        depth,
        feature,
        selected: !excluded.has(feature.id),
        width,
      });
    }

    for (const nodes of contours) {
      nodes.forEach((b, i) => {
        if (!i && !b.line && b.indices.length === 1) return;

        const a = nodes[(i + nodes.length - 1) % nodes.length];

        edges.push({ a, b, p: position(a), q: position(b) });
      });
    }

    if (!moves.size) continue;

    const output = commands.slice();

    for (const [node, { x, y }] of moves) {
      outside ||= x < -eps || y < -eps || x > bed.width + eps || y > bed.height + eps;
      for (const i of node.indices) output[i] = { ...commands[i], x, y } as SVG['commands'][number];
    }
    changes[id] = SVG.encode(output);
  }

  if (!outside) addStationary?.(edges);

  const issue = outside ? 'outside' : validate(edges);

  return { changes, highlights, issue, shared, skipped };
}
