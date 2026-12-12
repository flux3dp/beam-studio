import paper from 'paper';

import { circle, fitInto } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { part } from '../parts';
import type { Builder } from '../types';
import { contour, gap, plan, rect } from '../Workshop/geometry';
import { label } from '../Workshop/workshop';

// Only the assembly view needs a thickness for these flat classroom sets.
const stock = 3;

export const fractions: Builder = ({ values: { diameter, pieces } }) => {
  const parts: paper.Path[] = [];
  const marks: paper.PathItem[] = [];
  const half = Math.PI / pieces;
  const radius = diameter / 2;
  // Displace each apex along its bisector so adjacent radii are a full gap apart.
  const offset = gap / (2 * Math.sin(half));
  const dx = radius * Math.sin(half);
  const dy = radius * Math.cos(half);
  const pivot = new paper.Point(0, offset);
  const size = Math.min(8, radius / 7);
  const center = -0.61 * radius;

  for (let i = 0; i < pieces; i++) {
    const angle = (360 * i) / pieces;
    const slice = contour(`M0 0L${-dx} ${-dy}A${radius} ${radius} 0 0 1 ${dx} ${-dy}`);
    const fraction = [
      label('1', -size * 0.2, center - size * 0.74, size),
      rect(-size * 0.8, center - size * 0.05, 1.6 * size, size * 0.1),
      label(String(pieces), 0, center + size * 0.74, size),
    ];

    for (const item of [slice, ...fraction]) item.rotate(angle, pivot);
    parts.push(slice);
    marks.push(...fraction);
  }

  const shift = new paper.Point(-Math.min(...parts.map((p) => p.bounds.x)), -Math.min(...parts.map((p) => p.bounds.y)));

  for (const item of [...parts, ...marks]) item.translate(shift);

  // Each curved side is flattened to within 0.04 mm. Leave 0.06 mm between
  // adjacent sectors to absorb the resulting shifts in their bounding-box centers.
  const clearance = 0.03 / Math.sin(half);
  const sectors = parts.map((slice, i) => {
    const angle = (2 * i * Math.PI) / pieces;
    const center = slice.bounds.center.subtract(slice.firstSegment.point);

    return part('1/' + pieces, [i], stock, [
      center.x + clearance * Math.sin(angle),
      -center.y + clearance * Math.cos(angle),
      stock / 2,
    ]);
  });

  return { ...plan(parts, [], marks), parts: sectors };
};

export const pegboard: Builder = ({ values: { columns, hole, margin, pitch, rows } }) => {
  if (pitch < hole + 3) return null;

  const inset = margin + hole / 2;
  const width = inset * 2 + (columns - 1) * pitch;
  const height = inset * 2 + (rows - 1) * pitch;
  const holes: paper.Path[] = [];
  const marks: paper.Path[] = [];

  // Index the grid from all four edges with a longer tick at every fifth position.
  for (let i = 0; i < Math.max(rows, columns); i++) {
    const position = inset + i * pitch;
    const length = margin * ((i + 1) % 5 === 0 ? 0.6 : 0.3);

    if (i < columns) {
      marks.push(rect(position - 0.25, 1, 0.5, length), rect(position - 0.25, height - 1 - length, 0.5, length));
      for (let j = 0; j < rows; j++) holes.push(circle(position, inset + j * pitch, hole / 2));
    }

    if (i < rows) {
      marks.push(rect(1, position - 0.25, length, 0.5), rect(width - 1 - length, position - 0.25, length, 0.5));
    }
  }

  return plan([rect(0, 0, width, height, inset)], holes, marks);
};

// Independent silhouettes keep the game playable without color or a shared language.
const silhouettes = [
  'M0 0Q11 -11 21 1Q11 13 0 2L-6 7Q-4 1 -6 -5', // fish
  'M0 0C-3 14 6 22 18 17A12 12 0 1 1 0 0', // moon
  'M0 0Q15 0 13 12Q21 8 25 12Q19 24 10 19Q1 24 -5 12Q0 8 7 12Q6 6 0 0', // sprout
  'M10 0L13 7L21 8L15 14L17 22L10 18L3 22L5 14L-1 8L7 7', // star
  'M0 0C3 -15 22 -11 12 2C20 9 12 17 0 5C-12 17 -20 9 -12 2C-22 -11 -3 -15 0 0', // butterfly
  'M0 10Q0 6 6 6C8 -4 21 -2 22 6C30 4 32 16 25 16H5Q0 16 0 10', // cloud
  'M0 0Q8 10 8 14A8 8 0 0 1 -8 14Q-8 10 0 0', // drop
  'M0 0L7 9H4L11 17H3V22H-3V17H-11L-4 9H-7', // fir
  'M-3 -6C-3 -14 3 -14 3 -6L4 -6C12 -10 15 -1 8 2C14 8 6 14 0 8C-6 14 -14 8 -8 2C-15 -1 -12 -10 -4 -6', // blossom
  'M0 0C0 -16 22 -16 22 0H14L16 9Q11 11 6 9L8 0', // mushroom
];

export const memory: Builder = ({ values: { pairs, radius, side } }) => {
  if (2 * radius > side) return null;

  const columns = 2 * Math.ceil(Math.sqrt(pairs / 2));
  const parts: paper.Path[] = [];
  const marks: paper.Path[] = [];

  for (let i = 0; i < pairs * 2; i++) {
    const x = (i % columns) * (side + gap);
    const y = Math.floor(i / columns) * (side + gap);
    const icon = contour(silhouettes[i % pairs]);

    fitInto(icon, { height: side * 0.58, width: side * 0.58, x: x + side * 0.21, y: y + side * 0.21 });
    parts.push(2 * radius === side ? circle(x + radius, y + radius, radius) : rect(x, y, side, side, radius));
    marks.push(icon);
  }

  // The cut layout repeats the sequence of icons. Pair matching faces on the table.
  const pitch = side + gap;

  return {
    ...plan(parts, [], marks),
    parts: parts.map((_, i) => {
      const pair = i % pairs;
      const x = ((2 * pair) % columns) + Math.floor(i / pairs);
      const y = Math.floor((2 * pair) / columns);

      return part('Pair ' + (pair + 1), [i], stock, [x * pitch, -y * pitch, stock / 2]);
    }),
  };
};

export const rods: Builder = ({ values: { height, rods: count, unit } }) => {
  const parts: paper.Path[] = [];
  const marks: paper.PathItem[] = [];

  for (let length = 1; length <= count; length++) {
    const y = (length - 1) * (height + gap);
    const size = Math.min(height, unit) * 0.5;

    parts.push(rect(0, y, unit * length, height, 1));
    marks.push(label(String(length), unit * (length - 0.5), y + height / 2, size));
    for (let j = 1; j < length; j++) {
      const r = size * (j % 5 === 0 ? 0.35 : 0.2);

      marks.push(circle(unit * (j - 0.5), y + height / 2, r), rect(j * unit - 0.2, y + 1, 0.4, height - 2));
    }
  }

  return {
    ...plan(parts, [], marks),
    parts: parts.map((_, i) => part('Rod ' + (i + 1), [i], stock, [((i + 1) * unit) / 2, -i * height, stock / 2])),
  };
};
