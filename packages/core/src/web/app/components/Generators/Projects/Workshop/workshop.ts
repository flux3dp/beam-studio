import paper from 'paper';

import { circle } from '../../../dialogs/RecipeGenerator/builders/geometry';
import type { Builder } from '../types';

import { contour, gap, plan, rect, swivel } from './geometry';

// Seven independent strokes per digit. The machine-readable dimensions never depend on installed fonts.
// Segments run clockwise from the top, then across the middle.
const digits = ['012345', '12', '01643', '01623', '5612', '05623', '056423', '012', '0123456', '012356'];

export const label = (text: string, cx: number, cy: number, height: number): paper.CompoundPath => {
  const marks = new paper.CompoundPath({ insert: false });
  const unit = height / 10;
  const advance = (char: string) => (char === '.' ? 3 : 7) * unit;
  let x = cx - [...text].reduce((w, c) => w + advance(c), 0) / 2 + unit;

  for (const char of text) {
    if (char === '.') {
      marks.addChild(circle(x + unit / 2, cy + 4.5 * unit, 0.6 * unit));
    } else {
      const strokes = [
        [1.2, 0, 2.6, 1],
        [4, 1.2, 1, 3.1],
        [4, 5.7, 1, 3.1],
        [1.2, 9, 2.6, 1],
        [0, 5.7, 1, 3.1],
        [0, 1.2, 1, 3.1],
        [1.2, 4.5, 2.6, 1],
      ];

      for (const index of digits[Number(char)]) {
        const [dx, dy, w, h] = strokes[Number(index)];

        marks.addChild(rect(x + dx * unit, cy + (dy - 5) * unit, w * unit, h * unit));
      }
    }

    x += advance(char);
  }

  return marks;
};

export const pencils: Builder = ({ values: { allowance, diameter, length, rows, web } }) => {
  const slot = diameter + allowance;
  const width = length + allowance + 26;
  const height = 16 + slot * rows + web * (rows - 1);
  const marks: paper.PathItem[] = [];
  const holes: paper.Path[] = [];

  for (let row = 0; row < rows; row++) {
    const y = 8 + row * (slot + web);

    holes.push(rect(16, y, length + allowance, slot));
    marks.push(label(String(row + 1), 8, y + slot / 2, 4), rect(width - 8, y + slot / 2 - 0.2, 5, 0.4));
  }

  const center = 16 + (length + allowance) / 2;

  marks.push(rect(center - 0.2, 2, 0.4, 5), rect(center - 0.2, height - 7, 0.4, 5));

  return plan([rect(0, 0, width, height, 5)], holes, marks);
};

export const gauge: Builder = ({ values: { depth, each, step, stock } }) => {
  // Stock and increment are entered in hundredths of a millimetre.
  if (Math.round(stock * 100) - Math.round(step * 100) * each < 50) return null;

  const pitch = Math.max(14, stock + step * each + 5);
  const width = (2 * each + 1) * pitch + 6;
  const marks: paper.PathItem[] = [];
  let edge = 'M0 0';

  for (let i = -each; i <= each; i++) {
    const center = 3 + (i + each + 0.5) * pitch;
    const opening = stock + i * step;

    edge += `H${center - opening / 2}v${depth}h${opening}V0`;
    marks.push(label(opening.toFixed(2), center, depth + 6, 4));
  }
  marks.push(contour(`M${width / 2} ${depth + 9}l2 3h-4`));

  return plan([contour(edge + `H${width}v${depth + 10}q0 5 -5 5H5q-5 0 -5 -5`)], [], marks);
};

export const blanks: Builder = ({ values: { allowance, columns, diameter, rows, web } }) => {
  const radius = (diameter + allowance) / 2;
  const thumb = Math.min(9, radius * 0.6);
  const across = 2 * radius + thumb + web;
  const down = 2 * radius + web;
  const holes: paper.Path[] = [];

  // Intersection of the blank with a smaller circle centered on its right edge.
  const dx = radius - thumb ** 2 / (2 * radius);
  const dy = Math.sqrt(radius ** 2 - dx ** 2);

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = 8 + radius + column * across + dx;
      const y = 8 + radius + row * down;

      holes.push(
        contour(`M${x} ${y - dy}A${thumb} ${thumb} 0 1 1 ${x} ${y + dy}A${radius} ${radius} 0 1 1 ${x} ${y - dy}`),
      );
    }
  }

  return plan([rect(0, 0, columns * across + 16 - web, rows * down + 16 - web, 6)], holes);
};

export const radii: Builder = ({ values: { first, hole, step, stock } }) => {
  const parts: paper.Path[] = [];
  const holes: paper.Path[] = [];
  const marks: paper.PathItem[] = [];
  const side = Math.max(42, first + 3 * step + 18);
  const offset = side / 2 - 9;
  const colors = ['#3787c3', '#efa22a', '#4eb699', '#dc486d'];

  for (let i = 0; i < colors.length; i++) {
    const radius = first + i * step;
    const x = (i % 2) * (side + gap);
    const y = Math.floor(i / 2) * (side + gap);
    const arc = `M${x} ${y}h${side - radius}a${radius} ${radius} 0 0 1 ${radius} ${radius}`;

    parts.push(contour(arc + `V${y + side}H${x + 10}q-10 0 -10 -10`));
    holes.push(circle(x + 9, y + side - 9, hole / 2));
    marks.push(label(String(Number(radius.toFixed(1))), x + side / 2, y + side / 2, 7));
  }

  return {
    ...plan(parts, holes, marks),
    parts: colors.map((color, i) => {
      const label = `R${Number((first + i * step).toFixed(1))}`;
      const angle = ((i - 1.5) * Math.PI) / 12;

      return {
        ...swivel(label, [i, i + holes.length], stock, 3 - i, [-offset, -offset], angle),
        color,
        opacity: 0.85,
      };
    }),
  };
};
