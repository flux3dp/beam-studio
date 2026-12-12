import paper from 'paper';

import { circle } from '../../../dialogs/RecipeGenerator/builders/geometry';
import type { Builder } from '../types';
import { contour, plan, rect } from '../Workshop/geometry';

export const loom: Builder = ({ values: { pitch, slot, span, threads } }) => {
  if (pitch - slot < 1.5) return null;

  const width = span + 36;
  const height = 36 + (threads - 1) * pitch;
  const r = slot / 2;
  const marks: paper.Path[] = [];

  // Walk clockwise along the right comb, then in reverse along the left. Each
  // slot ends in a semicircle to keep the yarn away from sharp inner corners.
  let edge = `M5 0H${width - 5}q5 0 5 5`;

  for (let i = 0; i < threads; i++) {
    edge += `V${18 + i * pitch - r}h${r - 8}a${r} ${r} 0 0 0 0 ${slot}H${width}`;
  }
  edge += `V${height - 5}q0 5 -5 5H5q-5 0 -5 -5`;

  for (let i = threads - 1; i >= 0; i--) {
    edge += `V${18 + i * pitch + r}h${8 - r}a${r} ${r} 0 0 0 0 ${-slot}H0`;
  }

  const frame = contour(edge + 'V5q0 -5 5 -5');
  const opening = rect(18, 10, span, height - 20, 4);

  for (let i = 0; i <= span; i += 5) {
    const length = i % 10 === 0 ? 5 : 2.5;

    marks.push(rect(17.7 + i, 8 - length, 0.6, length, 0.24));
  }
  for (let i = -2; i <= 2; i++) {
    marks.push(contour(`M${width / 2 + i * 7} ${height - 8}l3 3 -3 3 -3 -3`));
  }

  return plan([frame], [opening], marks);
};

export const pendant: Builder = ({ values: { hole, petals, radius } }) => {
  const halfAngle = (55 * Math.PI) / 180;
  const cx = radius * Math.sin(halfAngle);
  const cy = hole / 2 + 2.5;
  const y = cy + radius * Math.cos(halfAngle);
  const seam = halfAngle / 3;
  const rimX = radius * Math.sin(seam);
  const rimY = cy + radius * Math.cos(seam);
  const arc = `A${radius} ${radius} 0 0 1`;
  const fan = contour(
    `M${cx - cy} ${cy}a${cy} ${cy} 0 0 1 ${2 * cy} 0L${2 * cx} ${y}${arc} ${cx + rimX} ${rimY}${arc} ${cx - rimX} ${rimY}${arc} 0 ${y}`,
  );
  const center = new paper.Point(cx, cy);
  const holes = [circle(cx, cy, hole / 2)];
  const marks: paper.Path[] = [];
  const step = (2 * halfAngle) / petals;
  const inner = radius * 0.35;
  const outer = radius * 0.84;
  // Bound the Bezier control polygon within each wedge, with a solid rib on
  // both sides. Limit the widest petals so they also clear the outer rim.
  const spread = (distance: number) =>
    Math.min(radius * 0.21, (distance * Math.sin(step / 2) - 0.85) / Math.cos(step / 2));
  const neck = spread(inner);
  const belly = spread(outer);

  if (neck < 0.4) return null;

  for (let i = 0; i < petals; i++) {
    const angle = ((i - (petals - 1) / 2) * step * 180) / Math.PI;
    const petal = contour(`M${cx} ${cy + inner}
      c${neck} 0 ${belly} ${outer - inner} 0 ${outer - inner}
      c${-belly} 0 ${-neck} ${inner - outer} 0 ${inner - outer}`);
    const dot = circle(cx, cy + 0.92 * radius, 0.025 * radius);

    petal.rotate(angle, center);
    dot.rotate(angle, center);
    holes.push(petal);
    marks.push(dot);
  }

  return plan([fan], holes, marks);
};
