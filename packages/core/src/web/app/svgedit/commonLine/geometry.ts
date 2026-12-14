import paper from 'paper';
import { SVGPathData as SVG } from 'svg-pathdata';

interface Point {
  x: number;
  y: number;
}

interface Edge {
  end: Point;
  start: Point;
  // Portion already covered, measured from the lesser coordinate in bed space.
  trim?: number;
}

interface Interval {
  edge: Edge;
  high: number;
  low: number;
  reversed: boolean;
}

// Each straight subpath keeps its own command objects so adjacent runs can be joined
// by identity without ever connecting across an explicit move.
export function readEdges(d: string): Edge[] {
  if (!/^[MLHVZ0-9e+.,\s-]+$/i.test(d)) return [];

  const edges: Edge[] = [];
  let start: Point | undefined;

  try {
    for (const command of new SVG(d).toAbs().normalizeHVZ().commands) {
      if (command.type !== SVG.MOVE_TO && command.type !== SVG.LINE_TO) return [];

      if (!Number.isFinite(command.x + command.y)) return [];

      if (start && command.type === SVG.LINE_TO) edges.push({ end: command, start });

      start = command;
    }
  } catch {
    // A partially parsed path must never provide coverage for another object.
    return [];
  }

  return edges;
}

// Index by the dominant axis, slope and intercept. Restrict both endpoints to
// within half the tolerance of the same line, so even at the far end of a long
// overlap the two strokes differ by at most 0.00001 SVG unit (0.000001 mm).
export class LineIndex {
  private lines = new Map<string, Interval[]>();

  add(edges: Edge[], matrix: paper.Matrix) {
    for (const edge of edges) {
      const a = matrix.transform(new paper.Point(edge.start.x, edge.start.y));
      const b = matrix.transform(new paper.Point(edge.end.x, edge.end.y));
      const vertical = Math.abs(b.y - a.y) > Math.abs(b.x - a.x) * (1 + 1e-10);
      const [u, v] = vertical ? [a.y, b.y] : [a.x, b.x];
      const [p, q] = vertical ? [a.x, b.x] : [a.y, b.y];

      if (!Number.isFinite(u + v + p + q) || Math.abs(v - u) < 1e-8) continue;

      const slope = (q - p) / (v - u);
      const m = Math.round(slope * 1e10) / 1e10;
      const c = Math.round((p - slope * u) * 1e6) / 1e6;

      if (Math.max(Math.abs(m * u + c - p), Math.abs(m * v + c - q)) > 5e-6) continue;

      const key = [vertical, m, c].join('/');
      const line = this.lines.get(key) ?? [];

      line.push({ edge, high: Math.max(u, v), low: Math.min(u, v), reversed: v < u });
      this.lines.set(key, line);
    }
  }

  // In increasing lower-end order, earlier intervals can only cover a prefix.
  // Output is still written in document order and in the original direction.
  trimOverlaps() {
    for (const line of this.lines.values()) {
      if (line.length < 2) continue;

      line.sort((a, b) => a.low - b.low || b.high - a.high);

      let covered = -Infinity;

      for (const { edge, high, low, reversed } of line) {
        if (covered > low) {
          const fraction = covered >= high - 1e-9 ? 1 : (covered - low) / (high - low);

          edge.trim = reversed ? -fraction : fraction;
        }

        covered = Math.max(covered, high);
      }
    }
  }
}

function interpolate(a: Point, b: Point, fraction: number): Point {
  return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction };
}

/** Null keeps the original element. An empty string means every edge was covered. */
export function trimmedPath(edges: Edge[]): null | string {
  if (!edges.some((edge) => edge.trim)) return null;

  let previous: Point | undefined;
  const path: string[] = [];

  for (const { end, start, trim = 0 } of edges) {
    if (Math.abs(trim) === 1) continue;

    const a = trim > 0 ? interpolate(start, end, trim) : start;
    const b = trim < 0 ? interpolate(end, start, -trim) : end;

    if (previous !== a) path.push('M' + a.x + ' ' + a.y);

    path.push('L' + b.x + ' ' + b.y);
    previous = b;
  }

  return path.join('');
}
