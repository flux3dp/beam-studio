import type paper from 'paper';

import { part } from '../../parts';
import type { Plan, Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

import { dimensions } from './catalog';
import { busBays } from './profiles';

type Pieces = NonNullable<Plan['parts']>;
type Plate = {
  art: paper.Path[];
  base: number;
  color: string;
  holes: paper.Path[];
  horizontal?: boolean;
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

  const mortise = (x: number, y: number, transverse: boolean) => {
    const dx = (transverse ? t : 4) + fit;
    const dy = (transverse ? 4 : t) + fit;

    return rect(x - dx / 2, y - dy / 2, dx, dy);
  };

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

      targets.push(mortise(x, y, transverse));
    }

    const outline = contour(`M0 0${top}L${run} 0h-2v${t}h-4v-${t}h-${run - 12}v${t}h-4v-${t}`);

    // A swept wing support extends aft of its foot pattern.
    const origin = axis - l / 2 + (transverse ? 0 : outline.bounds.center.x - run / 2);

    parts.push({ art, base, color: finish, holes, name, origin, outline, side: offset, transverse });
  }

  if (style === 10) {
    const { bays } = busBays(l, l - 2 * v.inset - v.wheel - 1);
    const width = span - 2;
    const mid = width / 2;

    for (const [index, bay] of [bays[0], bays[2], bays[3]].entries()) {
      standing(
        `Seat back ${index + 1}`,
        '#996341',
        Math.round((bay.x + bay.span / 2) * 100) / 100,
        0,
        width,
        ground + 14 + t,
        true,
        `V-15q0 -2 2 -2H${mid - 5}v-3q0 -2 2 -2h6q2 0 2 2v3H${width - 2}q2 0 2 2`,
        [rect(mid - 4, -19, 8, 1, 0.4), ...[-14, -11, -8].map((y) => rect(2, y, width - 4, 1, 0.4))],
        [],
        'floor',
      );
    }
  } else if (style !== 6) {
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

  const roofZ = ground + h - (style === 8 ? 3 : 0);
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

  // Each carrier has two lower feet and a single upper tenon. Keep
  // the deck and its mortises in local XY until the flat layout is packed.
  if (style === 2) {
    const run = roof - 4;
    const rack = Math.min(32, span - 4);
    const pitch = Math.round(run * 0.2);
    const holes = [mortise(11, 0, false)];

    for (const sign of [-1, 1]) {
      standing(
        sign < 0 ? 'Rear rack' : 'Front rack',
        '#946137',
        centre + sign * pitch,
        0,
        rack,
        roofZ,
        true,
        `V-3q0 -2 2 -2H${rack / 2 - 2}v-${t}h4v${t}H${rack - 2}q2 0 2 2`,
        [],
      );
      holes.push(mortise(run / 2 + sign * pitch, 0, true));
    }

    parts.push({
      art: [-5, 5].map((y) => rect(8, y - 0.55, run - 23, 1.1, 0.5)),
      base: roofZ + 5 + t / 2,
      color: '#efbc76',
      holes,
      horizontal: true,
      name: 'Surfboard',
      origin: centre - l / 2,
      outline: contour(
        `M0 -4Q0 -11 ${run * 0.45} -11C${run * 0.75} -11 ${run} -4 ${run} 0C${run} 4 ${run * 0.75} 11 ${run * 0.45} 11Q0 11 0 4`,
      ),
      side: 0,
      transverse: false,
    });
    parts.push({
      art: [],
      base: roofZ + 5 + t,
      color: '#cc8747',
      holes: [],
      name: 'Surf fin',
      origin: centre - run / 2 + 10 - l / 2,
      outline: contour(`M3 0Q4 -4 0 -9Q9 -9 14 0H10v${t}H6V0`),
      side: 0,
      transverse: false,
    });
  }

  if (style === 9 || style === 10) {
    // A horizontal cap ties both side frames together. The outside
    // shoulders leave 3 mm beyond each slot, even on the narrow roof.
    const ladder = style === 9;
    const run = ladder ? roof - 4 : 30;
    const rise = ladder ? 12 : 5;
    const offset = Math.min(8, w / 2 - 1.5 * t - 3);
    const width = 2 * offset + t + 6;
    const holes: paper.Path[] = [];
    const art: paper.Path[] = [];
    const tenon = `v-${t}h4v${t}`;

    for (const sign of [-1, 1]) {
      const openings: paper.Path[] = [];
      const side = sign < 0 ? 'Left' : 'Right';

      if (ladder) {
        // Alternate up and down triangles to retain a continuous diagonal
        // web and straight 2.6 mm chords above and below the cutouts.
        const divisions = Math.floor((run - 2) / 9);
        const pitch = (run - 2) / divisions;
        const half = pitch - 4.2;

        for (let i = 1; i < divisions; i++) {
          const x = 1 + i * pitch;
          const y = i % 2 ? -2.6 : -9.4;

          openings.push(contour(`M${x - half} ${y}h${2 * half}L${x} ${-rise - y}`));
        }
      }

      standing(
        ladder ? `${side} ladder truss` : `${side} AC housing`,
        ladder ? '#e2a150' : '#515d65',
        centre,
        sign * offset,
        run,
        roofZ,
        false,
        `V-${rise}H4${tenon}H${run - 8}${tenon}H${run}`,
        [],
        openings,
      );
      for (const x of [6, run - 6]) holes.push(mortise(x, sign * offset, false));
    }

    if (ladder) {
      const count = Math.floor((run - 19) / 8);
      const pitch = (run - 19) / count;
      const clear = 2 * offset - t;

      for (let i = 0; i < count; i++) holes.push(rect(11 + i * pitch, -clear / 2, pitch - 3, clear, 0.6));
    } else {
      for (let i = 0; i < 5; i++) art.push(rect(10.4 + i * 2, -width / 2 + 2, 1.2, width - 4, 0.6));
      for (const x of [2, 22]) art.push(rect(x, -0.65, 6, 1.3, 0.5));
    }

    parts.push({
      art,
      base: roofZ + rise + t / 2,
      color: ladder ? '#ffce7b' : '#e2dfce',
      holes,
      horizontal: true,
      name: ladder ? 'Ladder rungs' : 'AC grille',
      origin: centre - l / 2,
      outline: rect(0, -width / 2, run, width, 1.8),
      side: 0,
      transverse: false,
    });
  }

  if (style === 8) {
    const run = roof - 4;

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

  if (style === 11) {
    const holes: paper.Path[] = [];

    for (const sign of [-1, 1]) {
      const offset = sign * (w / 2 - 1.5 * t - 3);

      standing(
        sign < 0 ? 'Left wing mount' : 'Right wing mount',
        '#423630',
        rear + 10,
        offset,
        16,
        roofZ,
        false,
        `L-5 -9H-2v-${t}h4v${t}H6`,
        [],
      );
      holes.push(mortise(8, -offset, false));
    }
    parts.push({
      art: [-1.1, 1.1].map((y) => rect(1, y - 0.45, 14, 0.9, 0.4)),
      base: roofZ + 9 + t / 2,
      color: '#e28336',
      holes,
      horizontal: true,
      name: 'Rear wing',
      origin: rear + 2 - l / 2,
      outline: rect(0, -w / 2 - 1, 16, w + 2, 2),
      side: 0,
      transverse: false,
    });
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

      // Start a fresh row below the upright parts, clear of the wheel column.
      if (p.horizontal || x + outline.bounds.width > 2 * l) {
        x = 0;
        y += 32;
      }

      const z = p.horizontal ? p.base : p.base - outline.bounds.center.y;
      const shift = [x - outline.bounds.left, y - outline.bounds.top] as [number, number];

      for (const shape of [outline, ...holes, ...art]) shape.translate(shift);

      const cuts = add(outline, holes);

      marks.push(...art);

      const a = Math.SQRT1_2;

      pieces.push({
        ...part(
          p.name,
          cuts,
          t,
          [p.origin, p.side, z],
          p.horizontal ? undefined : transverse ? [0.5, 0.5, 0.5, 0.5] : [a, 0, 0, a],
        ),
        color: p.color,
        spread: [0, 0, p.name.startsWith('Seat back') ? -6 : p.horizontal ? 52 : p.name === 'Surf fin' ? 68 : 36],
      });
      x += outline.bounds.width + 3;
    }
  }

  return { cabSlots, floorSlots, install, roofSlots };
}
