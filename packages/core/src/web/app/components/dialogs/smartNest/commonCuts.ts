import paper from 'paper';

import { LineIndex } from '@core/app/svgedit/commonLine/geometry';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

// Measure the same redundant intervals as the export pass. Solver segments
// never replace SVG geometry or independently drive the machine.
export function sharedCuts(outlines: IPoint[][]) {
  const index = new LineIndex();
  const edges: Array<{ end: IPoint; start: IPoint; trim?: number }> = [];

  for (const ring of outlines) {
    ring.forEach((start, i) => edges.push({ end: ring[(i + 1) % ring.length], start }));
  }

  index.add(edges, new paper.Matrix());
  index.trimOverlaps();

  const shared: Array<[IPoint, IPoint]> = [];
  let length = 0;

  for (const { end, start, trim } of edges) {
    if (!trim) continue;

    const [a, b] = trim > 0 ? [start, end] : [end, start];
    const x = a.x + (b.x - a.x) * Math.abs(trim);
    const y = a.y + (b.y - a.y) * Math.abs(trim);

    shared.push([a, { x, y }]);
    length += Math.hypot(x - a.x, y - a.y);
  }

  return { length, shared };
}
