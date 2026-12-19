import paper from 'paper';

import { circle } from '../../../../dialogs/RecipeGenerator/builders/geometry';
import { part } from '../../parts';
import type { Builder, Plan } from '../../types';
import { contour, gap, plan } from '../../Workshop/geometry';

import { bodyWidth } from './catalog';
import { excavatorBody } from './excavator';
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

  const color = [
    '#dd5839',
    '#4e8b81',
    '#4596a1',
    '#f0b641',
    '#cedce6',
    '#fff0d2',
    '#e8a032',
    '#d0b383',
    '#618574',
    '#ce4939',
    '#428aa4',
    '#da8041',
  ][style];

  if (style === 6) {
    excavatorBody(values, parts, marks, add, color);
  } else if (!values.construction) {
    hollowBody(values, parts, marks, add, color);
  } else {
    const clearWidth = ((length - 2 * inset - wheel - 1) * 110) / length;
    const profile = (reverse: boolean) => profiles[style](reverse, !!values.passenger, clearWidth);
    const { body, trim, windows } = profile(false);
    const opposite = profile(true).trim;

    for (const path of [body, ...windows, ...trim, ...opposite]) path.scale(length / 110, origin);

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

      if (i === 0 || i === 5) marks.push(...(i === 5 ? opposite : trim).map(place));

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
        color: spacer ? '#b99067' : '#d6a76e',
        spread: [0, side * (spacer ? 25 : 36), 0],
      });
    }

    if (rim === 2) continue;

    const spokes = rim === 1 ? 10 : [6, 5, 8, 7, 5, 6, 8, 6, 5, 8, 7, 5][style];

    for (let j = 0; j < spokes; j++) {
      const angle = (360 * j) / spokes;
      const sector = (inner: number, outer: number, arc: number) => {
        const point = (r: number, dir: number) => [dir * r * Math.sin(arc), -r * Math.cos(arc)].join(' ');
        const segment = contour(
          `M${point(inner, -1)}L${point(outer, -1)}A${outer} ${outer} 0 0 1 ${point(outer, 1)}L${point(inner, 1)}A${inner} ${inner} 0 0 0 ${point(inner, -1)}`,
        );

        segment.translate(center);

        return segment;
      };

      if (rim === 1) {
        const dot = circle(x, y - radius * 0.65, radius * 0.12);

        dot.rotate(angle, center);
        marks.push(dot);
      } else {
        // Leave the hub, spokes and outside lip in bare wood. The tyre is
        // engraved in sectors so no filled path encloses the axle hole.
        for (const mark of [
          sector(radius * 0.29, radius * 0.7, (Math.PI * 0.62) / spokes),
          sector(radius * 0.78, radius - 0.45, (Math.PI * 0.96) / spokes),
        ]) {
          mark.rotate(angle, center);
          marks.push(mark);
        }
      }
    }
  }

  parts.forEach((piece, index) => {
    piece.cuts.push(holes.length + index);
    piece.interior = true;
  });

  return { ...plan(pieces, holes, marks), parts, viewDirection: style === 6 ? [0.26, -1, 0.29] : [0.38, -1, 0.24] };
};
