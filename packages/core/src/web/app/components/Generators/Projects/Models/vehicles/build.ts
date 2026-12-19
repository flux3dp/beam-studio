import paper from 'paper';

import { circle } from '../../../../dialogs/RecipeGenerator/builders/geometry';
import { part } from '../../parts';
import type { Builder, Plan } from '../../types';
import { gap, plan, rect } from '../../Workshop/geometry';

import { bodyWidth } from './catalog';
import { hollowBody } from './hollow';
import { profiles } from './profiles';

const half = Math.SQRT1_2;
const origin = new paper.Point(0, 0);

export const build: Builder = ({ values }) => {
  const { axle, inset, kerf, length, play, rim, stock, style, wheel } = values;
  const pieces: paper.Path[] = [];
  const holes: paper.Path[] = [];
  const marks: paper.Path[] = [];
  const parts: NonNullable<Plan['parts']> = [];
  const bearing = (axle + play - kerf) / 2;
  const bore = (axle - kerf) / 2;
  const radius = wheel / 2;
  const axleHeight = 7.5;
  const stations = [inset - length / 2, length / 2 - inset];

  // The serializer groups every interior cut before any perimeter.
  const add = (shape: paper.Path, inner: paper.Path[]) => {
    const cuts = inner.map((hole) => holes.push(hole) - 1);

    pieces.push(shape);

    return cuts;
  };

  const color = ['#c65134', '#488a80', '#38779a', '#eeb638'][style];

  if (!values.construction) {
    hollowBody(values, parts, marks, add, color);
  } else {
    const { body, trim, windows } = profiles[style]();

    for (const path of [body, ...windows, ...trim]) path.scale(length / 110, origin);

    const height = body.bounds.height;

    for (let i = 0; i < 6; i++) {
      const move = new paper.Point((i % 2) * (length + gap), Math.floor(i / 2) * (height + gap));
      const place = (path: paper.Path) => {
        const copy = path.clone({ insert: false });

        if (i === 5) copy.scale(-1, 1, body.bounds.center);

        copy.translate(move);

        return copy;
      };
      const drills = stations.map((x) => circle(length / 2 + x + move.x, height - axleHeight + move.y, bearing));
      const cuts = add(place(body), [...windows.map(place), ...drills]);

      if (i === 0 || i === 5) marks.push(...trim.map(place));

      parts.push({
        ...part(
          `Body ${i + 1}`,
          cuts,
          stock,
          [0, (i - 2.5) * stock, radius + height / 2 - axleHeight],
          i === 5 ? [0, half, half, 0] : [half, 0, 0, half],
        ),
        color,
        spread: [0, (i - 2.5) * 6, 0],
      });
    }
  }

  const spacerRadius = 6;
  const x = 2 * (length + gap) + radius;
  const spacerX = x + radius + gap + spacerRadius;

  for (let i = 0; i < 4; i++) {
    const y = radius + i * (wheel + gap);
    const center = new paper.Point(x, y);
    const side = i < 2 ? -1 : 1;
    const axleX = stations[i % 2];

    for (const spacer of [false, true]) {
      const cx = spacer ? spacerX : x;
      const cuts = add(circle(cx, y, spacer ? spacerRadius : radius), [circle(cx, y, bore)]);
      const offset = bodyWidth(values) / 2 + (spacer ? 0.5 : 1.5) * stock + 0.5;

      parts.push({
        ...part(
          `${spacer ? 'Spacer' : 'Wheel'} ${i + 1}`,
          cuts,
          stock,
          [axleX, side * offset, radius],
          [half, 0, 0, -side * half],
        ),
        color: spacer ? '#be925a' : '#594338',
        spread: [0, side * (spacer ? 25 : 36), 0],
      });
    }

    if (rim === 2) continue;

    const spokes = rim === 1 ? 10 : [6, 5, 8, 7][style];

    for (let j = 0; j < spokes; j++) {
      const slot =
        rim === 1
          ? circle(x, y - radius * 0.65, radius * 0.12)
          : rect(x - radius * 0.1, y - radius * 0.8, radius * 0.2, radius * 0.4, radius * 0.1);

      slot.rotate((360 * j) / spokes, center);
      marks.push(slot);
    }
  }

  parts.forEach(({ cuts }, index) => cuts.push(holes.length + index));

  return { ...plan(pieces, holes, marks), parts };
};
