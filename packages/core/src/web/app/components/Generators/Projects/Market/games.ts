import paper from 'paper';

import { circle, compound } from '../../../dialogs/RecipeGenerator/builders/geometry';
import type { RecipePart } from '../../../dialogs/RecipeGenerator/types';
import { part } from '../parts';
import type { Builder } from '../types';
import { contour, gap, plan, rect } from '../Workshop/geometry';

// Nominal preview stock for the flat game sets. It never changes the cutting paths.
const stock = 3;
const faces = ['', '4', '08', '048', '0268', '02468', '023568', '0234568', '01235678', '012345678'];

export const dominoes: Builder = ({ values: { max, pip, size } }) => {
  if (pip + 1 > size * 0.28) return null;

  const parts: paper.Path[] = [];
  const marks: paper.PathItem[] = [];
  const tiles: RecipePart[] = [];
  const total = ((max + 1) * (max + 2)) / 2;
  const columns = Math.ceil(Math.sqrt(total * 0.75));

  for (let a = 0; a <= max; a++) {
    for (let b = a; b <= max; b++) {
      const x = (parts.length % columns) * (2 * size + gap);
      const y = Math.floor(parts.length / columns) * (size + gap);

      tiles.push(part(a + '–' + b, [parts.length], stock, [x + size, -y - size / 2, stock / 2]));
      parts.push(rect(x, y, 2 * size, size, size * 0.14));
      marks.push(rect(x + size - 0.35, y + size * 0.1, 0.7, size * 0.8, 0.28));

      for (const [side, value] of [a, b].entries()) {
        const dots = new paper.CompoundPath({ insert: false });

        for (const digit of faces[value]) {
          const col = Number(digit) % 3;
          const row = Math.floor(Number(digit) / 3);

          dots.addChild(
            circle(x + (side + 0.5 + (col - 1) * 0.28) * size, y + (0.5 + (row - 1) * 0.28) * size, pip / 2),
          );
        }

        if (value) marks.push(dots);
      }
    }
  }

  return { ...plan(parts, [], marks), parts: tiles };
};

export const ticTacToe: Builder = ({ values: { border, cell, diameter } }) => {
  if (cell < diameter + 4) return null;

  const size = 2 * border + 3 * cell;
  const parts = [rect(0, 0, size, size, border)];
  const marks: paper.PathItem[] = [];
  const radius = diameter / 2;

  for (const index of [1, 2]) {
    const offset = border + index * cell;

    marks.push(rect(offset - 0.6, border, 1.2, 3 * cell, 0.48));
    for (let i = 0; i < 3; i++) {
      marks.push(rect(border + i * cell + 1.6, offset - 0.6, cell - 3.2, 1.2, 0.48));
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = size + gap + radius + Math.floor(i / 5) * (diameter + gap);
    const y = radius + (i % 5) * (diameter + gap);

    parts.push(circle(x, y, radius));

    if (i < 5) {
      const cross = contour('M-6 -4L-4 -6L0 -2L4 -6L6 -4L2 0L6 4L4 6L0 2L-4 6L-6 4L-2 0');

      cross.scale(radius / 10);
      cross.position = new paper.Point(x, y);
      marks.push(cross);
    } else {
      const inner = circle(x, y, radius * 0.46);

      inner.reverse();
      marks.push(compound(circle(x, y, radius * 0.73).pathData + inner.pathData));
    }
  }

  // A drawn game uses five Xs and four Os. The spare O stays beside the board.
  const squares = [0, 2, 3, 7, 8, 1, 4, 5, 6];

  return {
    ...plan(parts, [], marks),
    parts: [
      part('Board', [0], stock, [0, 0, stock / 2]),
      ...parts.slice(1).map((_, i) => {
        const square = squares[i];
        const token = part(
          i < 5 ? 'X' : 'O',
          [i + 1],
          stock,
          square === undefined
            ? [size / 2 + gap + radius, 0, stock / 2]
            : [((square % 3) - 1) * cell, (1 - Math.floor(square / 3)) * cell, stock * 1.5],
        );

        return { ...token, color: i < 5 ? '#dc9269' : '#77b3ae' };
      }),
    ],
  };
};
