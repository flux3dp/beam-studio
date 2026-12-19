import paper from 'paper';

import { circle } from '../../../../dialogs/RecipeGenerator/builders/geometry';
import { part } from '../../parts';
import type { Builder, Plan } from '../../types';
import { contour, gap, plan } from '../../Workshop/geometry';
import { pack } from '../pack';

import { bodyWidth } from './catalog';
import { excavatorBody } from './excavator';
import { hollowBody } from './hollow';
import { laminated } from './laminated';
import { mudguards } from './mudguards';

const half = Math.SQRT1_2;

export const build: Builder = ({ values, workarea }) => {
  const { axle, inset, kerf, length, rim, stock, style, wheel } = values;
  const pieces: paper.Path[] = [];
  const holes: paper.Path[] = [];
  const marks: paper.Path[] = [];
  const parts: NonNullable<Plan['parts']> = [];
  const bore = (axle - kerf) / 2;
  const radius = wheel / 2;
  const stations = [inset - length / 2, length / 2 - inset];

  // The serializer groups every interior cut before any perimeter.
  const add = (shape: paper.Path, inner: paper.Path[]) => {
    const cuts = inner.map((hole) => holes.push(hole) - 1);

    pieces.push(shape);

    return cuts;
  };

  const color = [
    '#cf5933',
    '#4e8b81',
    '#64a3a1',
    '#f0b641',
    '#eff2f2',
    '#fff0d2',
    '#e8a032',
    '#d0b383',
    '#8c8b4f',
    '#ce4939',
    '#428aa4',
    '#da8041',
  ][style];

  if (style === 6) {
    excavatorBody(values, parts, marks, add, color);
  } else if (!values.construction) {
    hollowBody(values, parts, marks, add, color);
  } else {
    laminated(values, parts, marks, add, color);
  }

  const guards = mudguards(values);

  for (let n = 0; n < guards.count; n++) {
    const side = n < 2 ? -1 : 1;
    const guard = contour(guards.path);

    guard.translate(new paper.Point(520, 40 * n));
    parts.push({
      ...part(
        `Fender ${n + 1}`,
        add(guard, []),
        stock,
        [stations[n % 2], (side * (bodyWidth(values) + stock)) / 2, radius + guards.z],
        side < 0 ? [half, 0, 0, half] : [0, half, half, 0],
      ),
      color: style === 8 ? '#404742' : style === 11 ? '#394157' : color,
      spread: [0, side * 20, 0],
    });
  }

  const spacerRadius = style === 6 ? 6 : radius - 0.35;
  const x = 2 * (length + gap) + radius;
  const spacerX = x + radius + gap + spacerRadius;

  for (let i = 0; i < 4; i++) {
    const y = radius + i * (wheel + gap);
    const center = new paper.Point(x, y);
    const side = i < 2 ? -1 : 1;
    const axleX = stations[i % 2];

    for (const spacer of [false, true]) {
      const cx = spacer ? spacerX : x;
      const piercings: paper.Path[] = [];

      if (!spacer && rim === 3) {
        // Five to seven radial openings leave a continuous wooden hub and
        // a tyre wide enough to bond to the smaller backing disc.
        const spokes = [6, 5, 6, 7, 7, 6, 6, 6, 5, 6, 7, 6][style];
        const hub = Math.max(bore + 2.5, radius * 0.29, 4.35);
        const outer = radius * 0.698;
        const halfGap = Math.PI / spokes - Math.asin(1.18 / hub);

        for (let j = 0; j < spokes; j++) {
          const at = (r: number, side: number) => [side * r * Math.sin(halfGap), -r * Math.cos(halfGap)].join(' ');
          const path = contour(
            `M${at(outer, -1)}A${outer} ${outer} 0 0 1 ${at(outer, 1)}L${at(hub, 1)}A${hub} ${hub} 0 0 0 ${at(hub, -1)}`,
          );

          path.translate(center);
          path.rotate((360 * j) / spokes, center);
          piercings.push(path);
        }
      }

      const cuts = add(circle(cx, y, spacer ? spacerRadius : radius), [...piercings, circle(cx, y, bore)]);
      const offset = bodyWidth(values) / 2 + (spacer ? 0.5 : 1.5) * stock + 0.5;

      parts.push({
        ...part(
          `${spacer ? 'Spacer' : 'Wheel'} ${i + 1}`,
          cuts,
          stock,
          [axleX, side * offset, radius],
          [half, 0, 0, -side * half],
        ),
        color: spacer ? '#372720' : '#956641',
        spread: [0, side * (spacer ? 25 : 36), 0],
      });
    }

    if (rim === 2) continue;

    const spokes = rim === 1 ? 10 : [9, 7, 8, 10, 8, 7, 8, 7, 8, 8, 9, 6][style];

    for (let j = 0; j < spokes; j++) {
      const angle = (360 * j) / spokes;
      const sector = (inner: number, outer: number, arc: number) => {
        const point = (r: number, dir: number) => [dir * r * Math.sin(arc), -r * Math.cos(arc)].join(' ');
        const segment = contour(
          `M${point(outer, -1)}A${outer} ${outer} 0 0 1 ${point(outer, 1)}L${point(inner, 1)}A${inner} ${inner} 0 0 0 ${point(inner, -1)}`,
        );

        segment.translate(center);

        return segment;
      };

      if (rim === 3) {
        const band = sector(radius * 0.748, radius - 0.3, (Math.PI * 0.992) / spokes);

        band.rotate(angle, center);
        marks.push(band);
      } else if (rim === 1) {
        const dot = circle(x, y - radius * 0.65, radius * 0.12);

        dot.rotate(angle, center);
        marks.push(dot);
      } else {
        // Leave the hub, spokes and outside lip in bare wood. The tyre is
        // engraved in sectors so no filled path encloses the axle hole.
        for (const mark of [
          sector(radius * 0.26, radius * 0.655, (Math.PI * 0.71) / spokes),
          sector(radius * 0.72, radius - 0.24, (Math.PI * 0.985) / spokes),
        ]) {
          mark.rotate(angle, center);
          marks.push(mark);
        }
      }
    }
  }

  // Keep holes and engraving registered to each blank across sheet widths.
  if (style !== 6) {
    const panels = pieces.map((body, i) => ({ body, detail: parts[i].cuts.map((index) => holes[index]) }));

    for (const mark of marks) {
      const owner = panels.find(({ body }) => body.bounds.contains(mark.bounds.center));

      if (!owner) throw new Error('Unbound vehicle engraving');

      owner.detail.push(mark);
    }
    pack(panels, workarea?.width ?? 300);
  }

  parts.forEach((piece, index) => {
    piece.cuts.push(holes.length + index);
    piece.interior = true;

    if (piece.name.startsWith('Body')) {
      piece.engravingColor = (
        { 2: '#214e55', 4: '#163b7c', 5: '#ae2420', 9: values.construction ? '#ffdf99' : '#502119' } as Record<
          number,
          string
        >
      )[style];
    }

    if (style === 9 && values.construction && piece.name === 'Grille') piece.color = '#eabe81';

    if (piece.name.startsWith('Wheel')) piece.engravingColor = '#37291e';

    if (style === 0 && ['Bonnet', 'Rear deck', 'Roof'].includes(piece.name)) piece.engravingColor = '#fff0c4';

    if (style === 11 && ['Bonnet', 'Rear wing'].includes(piece.name)) piece.engravingColor = '#182c42';

    if (piece.name === 'Light bar') piece.engravingColor = style === 4 ? '#275cbb' : '#d72819';
  });

  return { ...plan(pieces, holes, marks), parts, viewDirection: style === 6 ? [0.176, -1, 0.22] : [0.54, -1, 0.286] };
};
