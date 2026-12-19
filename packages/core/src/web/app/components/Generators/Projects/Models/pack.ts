import paper from 'paper';

import { gap } from '../Workshop/geometry';

export interface Panel {
  body: paper.Path;
  detail: paper.Path[];
}

// Keep the grain direction of every wall. Tall façades and shallow canopies
// share one sheet, even when a porch or stepped gable changes the row height.
export function pack(panels: Panel[], width: number) {
  // Assembly Lab samples contours on a 0.001 mm grid. Align origins so a
  // different sheet width cannot change a panel's sampled height by a tick.
  const extent = (mm: number) => Math.ceil(mm * 1000 - 1e-6) / 1000;
  const measured = panels.map((panel) => ({
    h: extent(panel.body.bounds.height),
    panel,
    w: extent(panel.body.bounds.width),
  }));
  const layout = (order: typeof measured) => {
    const placed: Array<{ bottom: number; panel: Panel; right: number; x: number; y: number }> = [];

    for (const { h, panel, w } of order) {
      let x = 0;
      let y = Infinity;

      for (const left of [0, ...placed.map((p) => p.right + gap)]) {
        if (left > 0 && left + w > width + 0.00001) continue;

        const column = placed
          .filter((p) => p.x < left + w + gap - 0.00001 && left < p.right + gap - 0.00001)
          .sort((a, b) => a.y - b.y);
        let top = 0;

        for (const other of column) {
          if (top + h + gap <= other.y + 0.00001) break;

          top = Math.max(top, other.bottom + gap);
        }

        if (top < y || (top === y && left < x)) {
          x = left;
          y = top;
        }
      }
      placed.push({ bottom: y + h, panel, right: x + w, x, y });
    }

    return { height: Math.max(...placed.map((p) => p.bottom)), placed };
  };
  const best = [
    layout([...measured].sort((a, b) => b.h - a.h || b.w - a.w)),
    layout([...measured].sort((a, b) => b.w - a.w || b.h - a.h)),
    layout([...measured].sort((a, b) => b.w * b.h - a.w * a.h)),
    layout(measured),
  ].sort((a, b) => a.height - b.height)[0];

  for (const {
    panel: { body, detail },
    x,
    y,
  } of best.placed) {
    const delta = new paper.Point(x - body.bounds.left, y - body.bounds.top);

    for (const path of [body, ...detail]) path.translate(delta);
  }
}
