import type { Point } from '@doodle3d/clipper-js';

function turn(a: Point, b: Point, c: Point): number {
  return Math.sign((b.X - a.X) * (c.Y - a.Y) - (c.X - a.X) * (b.Y - a.Y));
}

// Reject crossings and touching contours before even-odd simplification can repair them.
export function validContours(paths: Point[][]): boolean {
  const edges = paths.flatMap((path) =>
    path.map((a, i) => {
      const b = path[(i + 1) % path.length];

      return {
        a,
        b,
        bottom: Math.min(a.Y, b.Y),
        left: Math.min(a.X, b.X),
        right: Math.max(a.X, b.X),
        top: Math.max(a.Y, b.Y),
      };
    }),
  );

  edges.sort((a, b) => a.left - b.left);
  for (let i = 0; i < edges.length; i++) {
    const { a, b, bottom, right, top } = edges[i];

    for (let j = i + 1; j < edges.length && edges[j].left <= right; j++) {
      const other = edges[j];

      if (other.top < bottom || other.bottom > top) continue;

      const { a: c, b: d } = other;

      if (b === c || a === d) {
        // Adjacent collinear segments may continue but cannot reverse.
        if (turn(a, b, c) || turn(a, b, d)) continue;

        if ((b.X - a.X) * (d.X - c.X) + (b.Y - a.Y) * (d.Y - c.Y) > 0) continue;

        return false;
      }

      if (turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0) return false;
    }
  }

  return paths.every((path) => path.length >= 3);
}
