import paper from 'paper';

import { circle } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { part } from '../parts';
import type { Builder } from '../types';
import { contour, gap, plan, rect } from '../Workshop/geometry';

import { lettering, spark } from './art';

export const signs: Builder = ({ lines, outline, values: { fit, height, stock, width } }) => {
  const columns = Math.min(3, Math.floor((300 + gap) / (width + gap)));
  const tab = width * 0.42;
  const depth = Math.max(24, height * 0.7);
  const parts: paper.Path[] = [];
  const holes: paper.Path[] = [];
  const marks: paper.PathItem[] = [];

  for (const [i, line] of lines.entries()) {
    const x = (i % columns) * (width + gap);
    const y = Math.floor(i / columns) * (height + stock + depth + 2 * gap);
    const cx = x + width / 2;
    const baseY = y + height + stock + gap;
    const text = lettering(outline(line), cx, y + height * 0.56, width - 10, height * 0.46);

    if (!text) return null;

    const face = contour(`M${x} ${y + 8}q0 -8 8 -8h${width - 16}q8 0 8 8v${height - 8}
      H${cx + tab / 2}v${stock}h${-tab}v${-stock}H${x}`);

    parts.push(face, rect(x, baseY, width, depth, Math.min(width, depth) * 0.45));
    holes.push(rect(cx - tab / 2, baseY + (depth - stock - fit) / 2, tab, stock + fit));
    marks.push(text, spark(cx, y + height * 0.17, height * 0.09));
  }

  // plan emits the slots first, followed by each upright and its matching foot.
  const rows = Math.ceil(lines.length / columns);
  const upright = Math.SQRT1_2;

  return {
    ...plan(parts, holes, marks),
    parts: lines.flatMap((_, i) => {
      const row = Math.floor(i / columns);
      const count = Math.min(columns, lines.length - row * columns);
      const x = ((i % columns) - (count - 1) / 2) * (width + gap);
      const y = (row - (rows - 1) / 2) * (height + depth + gap);
      const face = holes.length + 2 * i;

      return [
        part('Base ' + (i + 1), [i, face + 1], stock, [x, y, stock / 2]),
        part('Sign ' + (i + 1), [face], stock, [x, y, (height + stock) / 2], [upright, 0, 0, upright]),
      ];
    }),
  };
};

export const medallion: Builder = ({ values: { diameter, ribbon, slot } }) => {
  const r = diameter / 2;
  const dx = 0.59 * r;
  const length = ribbon + 2;

  if (Math.hypot(dx + slot / 2, length / 2) > r * 0.9 - 2 || dx - slot / 2 < 0.39 * r + 1.5) return null;

  // Twelve rounded lobes. Each pair of handles is tangent to the same circle
  // at the peak or valley so the outline stays smooth through every join.
  const edge = new paper.Path({ closed: true, insert: false });
  const holes = [-1, 1].map((side) => rect(r + side * dx - slot / 2, r - length / 2, slot, length, slot * 0.4));
  const marks = [circle(r, r, r * 0.07)];
  const center = new paper.Point(r, r);

  for (let i = 0; i < 24; i++) {
    const angle = i * 15;
    const radial = new paper.Point({ angle, length: i % 2 === 0 ? r : 0.9 * r });
    const handle = new paper.Point({ angle: angle + 90, length: 0.09 * r });

    edge.add(new paper.Segment(center.add(radial), handle.multiply(-1), handle));
  }
  for (let i = 0; i < 8; i++) {
    const petal = contour(
      `M${r} ${r * 0.88}q${-0.15 * r} ${-0.12 * r} 0 ${-0.26 * r}q${0.15 * r} ${0.14 * r} 0 ${0.26 * r}`,
    );

    petal.rotate(i * 45, center);
    marks.push(petal);
  }

  return plan([edge], holes, marks);
};
