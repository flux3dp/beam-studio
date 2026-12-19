import type paper from 'paper';

import { part } from '../../parts';
import type { Plan, Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

import { dimensions } from './catalog';

type Pieces = NonNullable<Plan['parts']>;
type Plate = {
  art: paper.Path[];
  base: number;
  color: string;
  holes: paper.Path[];
  name: string;
  origin: number;
  outline: paper.Path;
  side: number;
  transverse: boolean;
};
type Add = (shape: paper.Path, holes: paper.Path[]) => number[];

// Each accessory stands on two integral feet. Generate both mortises from
// the same centres as the feet, on the appropriate horizontal panel.
export function cabin(v: Values) {
  const { fit, length: l, stock: t, style, wheel, width: w } = v;
  const { beacon, cab, height: h, roofEnd: front, roofStart: rear } = dimensions(v);
  const floorSlots: paper.Path[] = [];
  const roofSlots: paper.Path[] = [];
  const cabSlots: paper.Path[] = [];
  const parts: Plate[] = [];
  const ground = wheel / 2 - 7.5;
  const roof = front - rear;
  const span = w - 2 * t - 2;

  function standing(
    name: string,
    finish: string,
    axis: number,
    offset: number,
    run: number,
    base: number,
    transverse: boolean,
    top: string,
    art: paper.Path[],
    holes: paper.Path[] = [],
    mount = 'roof',
  ) {
    const start = mount === 'floor' ? 0 : mount === 'cab' ? front : rear;
    const targets = mount === 'floor' ? floorSlots : mount === 'cab' ? cabSlots : roofSlots;
    const edge = run / 2 - 4;

    for (const sign of [-1, 1]) {
      const x = axis + (transverse ? 0 : sign * edge) - start;
      const y = w / 2 + offset + (transverse ? sign * edge : 0);
      const dx = (transverse ? t : 4) + fit;
      const dy = (transverse ? 4 : t) + fit;

      targets.push(rect(x - dx / 2, y - dy / 2, dx, dy));
    }

    const outline = contour(`M0 0${top}L${run} 0h-2v${t}h-4v-${t}h-${run - 12}v${t}h-4v-${t}`);

    parts.push({ art, base, color: finish, holes, name, origin: axis - l / 2, outline, side: offset, transverse });
  }

  if (style !== 6) {
    const seatH = Math.min(14, h - 20 - 2 * t - (cab?.y ?? 0));
    const width = span - 2;
    const station = cab ? cab.left + 6 : rear + roof * 0.4;

    standing(
      'Seat back',
      '#ab7446',
      station,
      0,
      width,
      ground + 14 + t,
      true,
      `V${-seatH + 3}q0 -3 3 -3h${width - 6}q3 0 3 3`,
      [rect(width / 2 - 0.45, 1 - seatH, 0.9, seatH - 2, 0.4)],
      [],
      'floor',
    );
  }

  const roofZ = ground + h - 3;
  const centre = (front + rear) / 2;

  if (beacon) {
    const x = cab ? (cab.left + cab.right) / 2 : centre;
    const lenses = Array.from({ length: 4 }, (_, i) => rect(1 + (i * (span - 1)) / 4, -6, (span - 1) / 4 - 1, 4, 0.7));

    standing(
      'Light bar',
      style === 4 ? '#37598f' : '#f08132',
      x,
      0,
      span,
      roofZ - (cab?.y ?? 0),
      true,
      `v-5q0 -3 3 -3h${span - 6}q3 0 3 3`,
      lenses,
      [],
      cab ? 'cab' : 'roof',
    );
  }

  if (style === 2 || style === 9 || style === 8) {
    const run = roof - 4;

    if (style === 2) {
      standing(
        'Surfboard',
        '#f3c57d',
        centre,
        0,
        run,
        roofZ,
        false,
        `V-3Q0 -7 6 -7H10l-3 -6q7 0 10 6H${run - 14}Q${run - 5} -7 ${run} -4`,
        [rect(4, -4, run - 8, 1, 0.5)],
      );
    } else if (style === 9) {
      const count = Math.floor((run - 3) / 9);
      const pitch = (run - 3) / count;
      const holes = Array.from({ length: count }, (_, i) => rect(3 + i * pitch, -8, pitch - 3, 5, 0.4));

      standing('Rescue ladder', '#e5b475', centre, 0, run, roofZ, false, `V-10.8H${run}`, [], holes);
    } else {
      for (const sign of [-1, 1]) {
        standing(
          sign < 0 ? 'Left rail' : 'Right rail',
          '#574a42',
          centre,
          sign * (w / 2 - t - 6),
          run,
          roofZ,
          false,
          `l4 -9h${run - 8}L${run - 0.35} -.8`,
          [],
          [rect(8, -6.3, run - 16, 3.5, 0.8)],
        );
      }
    }
  }

  if (style === 11) {
    standing(
      'Rear wing',
      '#433f39',
      rear + 6,
      0,
      span,
      roofZ,
      true,
      `v-8h${span}`,
      [],
      [rect(5, -5.5, span - 10, 3, 0.6)],
    );
  }

  if (style === 3) {
    const run = 24;

    standing('Taxi sign', '#f8cd5d', centre, 0, run, roofZ, false, 'l2 -10h20', [
      contour('M3 -8h5v1.3H6.2v4.7H4.8v-4.7H3'),
      contour('M8 -2l2 -6h1.5l2 6h-1.5l-1.25 -4l-1.3 4'),
      rect(10, -4, 1.5, 1),
      contour('M13.5 -8H15l1.1 1.9L17.3 -8h1.5l-1.9 3l1.9 3h-1.5l-1.2 -2l-1.2 2h-1.5l1.9 -3'),
      rect(19.3, -8, 1.35, 6),
    ]);
  }

  function install(pieces: Pieces, marks: paper.Path[], add: Add, y: number) {
    let x = 0;

    for (const p of parts) {
      const { art, holes, outline, transverse } = p;
      const z = p.base - outline.bounds.center.y;
      const shift = [x, y - outline.bounds.top] as [number, number];

      for (const shape of [outline, ...holes, ...art]) shape.translate(shift);

      const cuts = add(outline, holes);

      marks.push(...art);

      const a = Math.SQRT1_2;

      pieces.push({
        ...part(p.name, cuts, t, [p.origin, p.side, z], transverse ? [0.5, 0.5, 0.5, 0.5] : [a, 0, 0, a]),
        color: p.color,
        spread: [0, 0, p.name === 'Seat back' ? -6 : 36],
      });
      x += outline.bounds.width + 3;
    }
  }

  return { cabSlots, floorSlots, install, roofSlots };
}
