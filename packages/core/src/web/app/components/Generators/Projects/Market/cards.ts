import type paper from 'paper';

import { circle, compound } from '../../../dialogs/RecipeGenerator/builders/geometry';
import type { Builder } from '../types';
import { contour, plan, rect } from '../Workshop/geometry';

import { lettering, spark } from './art';

export const backing: Builder = ({ lines, outline, values: { height, hole, spacing, width } }) => {
  if (spacing + hole + 8 > width) return null;

  const x = width / 2;
  const arch = Math.min(height * 0.28, x);
  const card = contour(
    `M0 ${arch}C0 ${arch * 0.35} ${x * 0.45} 0 ${x} 0S${width} ${arch * 0.35} ${width} ${arch}V${height - 4}q0 4 -4 4H4q-4 0 -4 -4`,
  );
  const name = lettering(outline(lines[0]), x, height * 0.32, width - 10, height * 0.12);

  if (!name) return null;

  const holes = [-1, 1].map((side) => circle(x + (side * spacing) / 2, height * 0.51, hole / 2));
  const scale = Math.min(height, width * 1.6);
  const sky = [-1, 1].map((side) => spark(x + side * width * 0.12, height * 0.16, scale * 0.021));

  return plan([card], holes, [name, spark(x, height * 0.135, scale * 0.05), ...sky]);
};

export const tag: Builder = ({ lines, outline, values: { height, hook, slot, width } }) => {
  if (slot + 10 > width || hook + 6 > slot) return null;

  const cx = width / 2;
  const top = 6;
  const bottom = top + hook;
  const rise = hook - 5;
  const half = hook / 2;
  const card = contour(`M6 0H${width - 6}l6 6V${height - 8}q0 8 -8 8H8q-8 0 -8 -8V6`);
  const euro = contour(`M${cx - slot / 2 + 2.5} ${bottom - 5}H${cx - half}
    C${cx - half} ${top + rise * 0.35} ${cx - half * 0.6} ${top} ${cx} ${top}
    S${cx + half} ${top + rise * 0.35} ${cx + half} ${bottom - 5}
    H${cx + slot / 2 - 2.5}a2.5 2.5 0 0 1 0 5h${5 - slot}a2.5 2.5 0 0 1 0 -5`);
  const y = bottom + (height - bottom) * 0.43;
  const name = lettering(outline(lines[0]), cx, y, width - 10, (height - bottom) * 0.23);

  if (!name) return null;

  const ruleY = bottom + (height - bottom) * 0.72;
  const rules = [5, cx + 5].map((x) => rect(x, ruleY - 0.3, cx - 10, 0.6, 0.24));

  return plan([card], [euro], [name, ...rules, spark(cx, ruleY, 2.6)]);
};

export const carrier: Builder = ({ lines, outline, values: { depth, height, margin, width } }) => {
  // The slot axis intersects both adjacent edges at "depth" from the corner.
  // Extend by 3 mm along each axis so a stiff card can pass through the ends.
  if (2 * (depth + 3) + 5 > Math.min(width, height)) return null;

  const w = width + 2 * margin;
  const h = height + 2 * margin + 18;
  const card = rect(0, 0, w, h, 6);
  const name = lettering(outline(lines[0]), w / 2, 11, w - 26, 10);

  if (!name) return null;

  const holes: paper.Path[] = [];
  const length = (depth + 6) * Math.SQRT2;

  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = w / 2 + (sx * (width - depth)) / 2;
      const y = (h + 18) / 2 + (sy * (height - depth)) / 2;
      const slit = rect(x - length / 2, y - 0.65, length, 1.3, 0.5);

      slit.rotate(-45 * sx * sy);
      holes.push(slit);
    }
  }

  return plan([card], holes, [name, spark(7, 11, 3.2), spark(w - 7, 11, 3.2)]);
};

export const loyalty: Builder = ({ lines, outline, values: { columns, diameter, gap } }) => {
  const pitch = diameter + gap;
  const w = Math.max(60, columns * pitch - gap + 12);
  const h = 25 + 2 * diameter;
  const name = lettering(outline(lines[0]), w / 2, h / 2, w - 24, 7);

  if (!name) return null;

  const marks: paper.PathItem[] = [name, spark(6, h / 2, 2.5), spark(w - 6, h / 2, 2.5)];

  for (let i = 0; i < columns; i++) {
    for (const y of [5 + diameter / 2, h - 5 - diameter / 2]) {
      const x = w / 2 + (i - (columns - 1) / 2) * pitch;
      const inner = circle(x, y, diameter / 2 - 0.5);

      inner.reverse();
      marks.push(compound(circle(x, y, diameter / 2).pathData + inner.pathData));
    }
  }

  return plan([rect(0, 0, w, h, 4)], [], marks);
};
