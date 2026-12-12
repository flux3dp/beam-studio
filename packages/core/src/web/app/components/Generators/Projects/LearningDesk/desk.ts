import paper from 'paper';

import { circle, compound, fitInto } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { MIN_TEXT_HEIGHT_MM } from '../../../dialogs/RecipeGenerator/constants';
import { part } from '../parts';
import type { Builder } from '../types';
import { contour, gap, plan, rect } from '../Workshop/geometry';
import { label } from '../Workshop/workshop';

const rotated = (path: paper.Path, angle: number, center = path.position) => {
  path.rotate(angle, center);

  return path;
};

const stars = (cx: number, cy: number, size: number) => {
  const star = contour('M0 -1Q0.12 -0.1 0.8 0Q0.12 0.1 0 1Q-0.12 0.1 -0.8 0Q-0.12 -0.1 0 -1');

  star.scale(size);
  star.position = new paper.Point(cx, cy);

  return [star, circle(cx - size, cy + size * 0.6, size * 0.14), circle(cx + size, cy - size * 0.7, size * 0.2)];
};

export const notebook: Builder = ({ values: { height, hole, holes: count, inset, pitch, width } }) => {
  const top = (height - (count - 1) * pitch) / 2;

  if (top < hole / 2 + 4 || inset < hole / 2 + 3 || pitch < hole + 3) return null;

  const parts = [rect(0, 0, width, height, 5), rect(width + gap, 0, width, height, 5)];
  const holes: paper.Path[] = [];

  for (let i = 0; i < count; i++) {
    const y = top + i * pitch;

    holes.push(circle(inset, y, hole / 2), circle(width * 2 + gap - inset, y, hole / 2));
  }

  // Keep the ridge and its reflections within the unbound area of the front.
  const spine = inset + hole / 2 + 4;
  const size = Math.min(width - spine, height) * 0.8;
  const cx = (spine + width) / 2;
  const cy = height * 0.5;
  const ridge = contour(
    'M-50 0L-26 -24L-17 -15L-10 -22L-2 -14L12 -31L26 -13L32 -19L50 0L12 -19L-2 -9L-10 -16L-17 -9L-26 -15Z',
  );

  ridge.scale(size / 100, new paper.Point(0, 0));
  ridge.translate(new paper.Point(cx, cy));

  const marks = [
    ridge,
    circle(cx - 0.15 * size, cy - 0.34 * size, size * 0.07),
    ...stars(cx + size * 0.31, cy - size * 0.35, size * 0.05),
  ];

  for (let i = 0; i < 5; i++) {
    const span = size * (0.82 - i * 0.15);

    marks.push(rect(cx - span / 2, cy + size * (0.06 + 0.046 * i), span, size * 0.014, size * 0.007));
  }

  const stock = 3;
  const binding = (side: number) => Array.from({ length: count }, (_, i) => 2 * i + side);

  // Both engraved faces point outward, so the back's right-side holes meet the front's left-side holes.
  return {
    ...plan(parts, holes, marks),
    parts: [
      part('Front', [...binding(0), holes.length], stock, [0, 0, stock * 1.5]),
      part('Back', [...binding(1), holes.length + 1], stock, [0, 0, stock / 2], [0, 1, 0, 0]),
    ],
  };
};

export const dividers: Builder = ({ values: { height, reach, tabs, width } }) => {
  const step = (height - 8) / tabs;
  const tab = step - 2;

  if (tab < 12) return null;

  const columns = Math.min(3, tabs);
  const parts: paper.Path[] = [];
  const marks: paper.PathItem[] = [];

  for (let i = 0; i < tabs; i++) {
    const x = (i % columns) * (width + reach + gap);
    const y = Math.floor(i / columns) * (height + gap);
    const top = y + 5 + step * i;
    const edge = x + width;
    const start = `M${x} ${y + 3}q0 -3 3 -3H${edge - 2}q2 0 2 2V${top - 2}`;
    const flap = `q0 2 2 2h${reach - 5}q3 0 3 3v${tab - 6}q0 3 -3 3h${5 - reach}q-2 0 -2 2`;

    parts.push(contour(start + flap + `V${y + height - 2}q0 2 -2 2H${x + 3}q-3 0 -3 -3`));
    marks.push(label(String(i + 1), edge + reach / 2, top + tab / 2, Math.min(7, reach * 0.7)));
  }

  const card = 0.5;

  return {
    ...plan(parts, [], marks),
    parts: parts.map((_, i) => part('Divider ' + (i + 1), [i], card, [0, 0, (tabs - i - 0.5) * card])),
  };
};

export const pageHolder: Builder = ({ values: { rim, span, thumb } }) => {
  const x = span / 2;
  const r = thumb / 2 + rim;
  const wing = x - r;

  if (wing < 20) return null;

  // Preserve the full ring around the thumb, then sweep the lower edge up to each tip.
  const right = `M${x} 0C${x + r} 0 ${span} ${r * 0.32} ${span} ${r * 0.72}`;
  const lower = `C${span} ${1.24 * r} ${x + r * 1.2} ${r * 1.2} ${x + r * 0.65} ${r * 1.8}`;
  const arch = `Q${x + r * 0.5} ${2 * r} ${x} ${2 * r}T${x - r * 0.65} ${r * 1.8}`;
  const left = `C${x - r * 1.2} ${r * 1.2} 0 ${1.24 * r} 0 ${r * 0.72}C0 ${r * 0.32} ${wing} 0 ${x} 0`;
  const marks = [-1, 1].flatMap((side) => stars(x + side * (r + wing * 0.36), r * 0.7, Math.min(wing * 0.2, r * 0.23)));

  return plan([contour(right + lower + arch + left)], [circle(x, r, thumb / 2)], marks);
};

export const winder: Builder = ({ values: { length, slot, waist, width } }) => {
  const inset = (width - waist) / 2;
  const y = (width - slot) / 2;
  const r = slot / 2;

  if (inset < 5 || waist < slot + 8) return null;

  // Two rounded mouths feed into semicircular seats at the ends of the card.
  const end = `v${y - 5}q0 2 -2 2h-8a${r} ${r} 0 0 0 0 ${slot}h8q2 0 2 2v${y - 5}`;
  const top = `M0 3q0 -3 3 -3h9c8 0 3 ${inset} 13 ${inset}h${length - 50}c10 0 5 ${-inset} 13 ${-inset}h9q3 0 3 3`;
  const bottom = `q0 3 -3 3h-9c-8 0 -3 ${-inset} -13 ${-inset}h${50 - length}c-10 0 -5 ${inset} -13 ${inset}h-9q-3 0 -3 -3`;
  const other = `v${5 - y}q0 -2 2 -2h8a${r} ${r} 0 0 0 0 ${-slot}h-8q-2 0 -2 -2`;
  const marks = [-1, 0, 1].map((i) => rotated(rect(length / 2 + 4 * i - 0.7, width / 2 - 4, 1.4, 8, 0.7), 24));

  return plan([contour(top + end + bottom + other)], [], marks);
};

export const protractor: Builder = ({ values: { diameter, hole } }) => {
  const radius = diameter / 2;
  const center = new paper.Point(radius, radius);
  const body = contour(`M0 ${radius}A${radius} ${radius} 0 0 1 ${diameter} ${radius}v5q0 3 -3 3H3q-3 0 -3 -3`);
  const marks: paper.PathItem[] = [];

  for (let degree = 0; degree <= 180; degree++) {
    const length = degree % 10 === 0 ? 7 : degree % 5 === 0 ? 5 : 2.8;
    const width = degree % 5 === 0 ? 0.45 : 0.23;

    marks.push(rotated(rect(diameter - length - 0.8, radius - width / 2, length, width), -degree, center));

    if (degree % 10 === 0) {
      const point = new paper.Point(diameter - 13, radius).rotate(-degree, center);

      marks.push(label(String(degree), point.x, point.y, 3.3));
    }
  }

  const inner = hole / 2 + 1;

  for (const angle of [0, -90, 180]) {
    marks.push(rotated(rect(radius + inner, radius - 0.16, radius - 20 - inner, 0.32), angle, center));
  }

  return plan([body], [circle(radius, radius, hole / 2)], marks);
};

export const bookmark: Builder = ({ lines, outline, values: { hole, length, width } }) => {
  const r = width / 2;
  const left = r + hole / 2 + 5;
  const right = length - width * 0.93;
  const text = compound(outline(lines[0]));

  if (
    right - left < 12 ||
    !fitInto(text, { height: width * 0.46, width: right - left, x: left, y: width * 0.27 }) ||
    text.bounds.height < MIN_TEXT_HEIGHT_MM - 1e-6
  ) {
    return null;
  }

  const body = contour(
    `M${r} 0H${length}L${length - width * 0.23} ${r}L${length} ${width}H${r}A${r} ${r} 0 0 1 ${r} 0`,
  );

  return plan([body], [circle(r, r, hole / 2)], [text, ...stars(length - width * 0.57, r, width * 0.19)]);
};
