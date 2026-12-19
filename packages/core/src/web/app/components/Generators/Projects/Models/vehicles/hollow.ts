import paper from 'paper';

import { part } from '../../parts';
import type { Plan, Values } from '../../types';
import { contour, gap, rect } from '../../Workshop/geometry';

import { coachwork } from './bodywork';
import { dimensions } from './catalog';
import { closeBody } from './closures';
import { cabin } from './equipment';

type Parts = NonNullable<Plan['parts']>;
type Add = (piece: paper.Path, holes: paper.Path[]) => number[];

// Flat drawing coordinates are measured from the top-left of the near side.
// The far side is reflected before cutting, so both decorated faces point out.
export function hollowBody(values: Values, parts: Parts, marks: paper.Path[], add: Add, color: string) {
  const { axle, fit, inset, kerf, length: l, play, stock: t, wheel, width: w } = values;
  const { crown, height: h, roofEnd: front, roofStart: rear } = dimensions(values);
  const roof = front - rear;
  const sill = h - 14 - t;
  const ground = wheel / 2 - 7.5;
  const { body, extra, lettering, panels, trim, windows } = coachwork(values);

  const slots: paper.Path[] = [];
  const drills = [inset, l - inset].map(
    (x) => new paper.Path.Circle({ center: [x, h - 7.5], insert: false, radius: (axle + play - kerf) / 2 }),
  );
  const floorTabs = [l * 0.24, l * 0.76];
  const roofTabs = [rear + roof / 4, front - roof / 4];

  for (const x of floorTabs) slots.push(rect(x - 5 - fit / 2, sill - fit / 2, 10 + fit, t + fit));

  if (crown) for (const x of roofTabs) slots.push(rect(x - 3 - fit / 2, 3 - fit / 2, 6 + fit, t + fit));

  for (const x of [4, l - 4 - t]) slots.push(rect(x - fit / 2, h - 10 - fit / 2, t + fit, 6 + fit));

  const a = Math.SQRT1_2;

  for (const side of [-1, 1]) {
    const place = (path: paper.Path) => {
      const copy = path.clone({ insert: false });

      if (side === 1) {
        copy.scale(-1, 1, body.bounds.center);
      }

      copy.translate(new paper.Point(side === 1 ? body.bounds.width + gap : 0, -h - gap));

      return copy;
    };
    const cuts = add(place(body), [...windows, ...extra, ...slots, ...drills].map(place));

    marks.push(...trim.map(place), ...(lettering?.(side > 0) ?? []).map(place));
    parts.push({
      ...part(
        side < 0 ? 'Body left' : 'Body right',
        cuts,
        t,
        [0, (side * (w - t)) / 2, ground + (h + crown) / 2],
        side < 0 ? [a, 0, 0, a] : [0, a, a, 0],
      ),
      color,
      spread: [0, side * 14, 0],
    });
  }

  hollowBridges(values, parts, marks, add, color);
  closeBody(values, h, panels, parts, marks, add, color);
}

export function hollowBridges(
  values: Values,
  parts: Parts,
  marks: paper.Path[],
  add: Add,
  color: string,
  floorSlots: paper.Path[] = [],
) {
  const { length: l, stock: t, style, wheel, width: w } = values;
  const { cab, crown, height: h, roofEnd: front, roofStart: rear } = dimensions(values);
  const roof = front - rear;
  const floorTabs = [l * 0.24, l * 0.76];
  const roofTabs = [rear + roof / 4, front - roof / 4];
  const ground = wheel / 2 - 7.5;
  const a = Math.SQRT1_2;
  // All four cross pieces share the same opposed shoulder construction.
  const bridge = (x: number, y: number, size: number, tabs: number[], span: number, holes: paper.Path[] = []) => {
    const fingers = (sign: number) =>
      tabs.map((cx) => `H${x + cx - span / 2}v${sign * t}h${span}v${-sign * t}`).join('');
    const top = y + t;
    const bottom = y + w - t;
    const lower = [...tabs]
      .reverse()
      .map((cx) => `H${x + cx + span / 2}v${t}h-${span}v-${t}`)
      .join('');

    return add(contour(`M${x} ${top}${fingers(-1)}H${x + size}V${bottom}${lower}H${x}`), holes);
  };
  const y = h + crown + gap;
  const roofX = l + gap;
  const equipment = cabin(values);
  const translate = (cuts: paper.Path[], x: number, y: number) =>
    cuts.map((p) => {
      p.translate(new paper.Point(x, y));

      return p;
    });
  const floor = bridge(0, y, l, floorTabs, 10, translate([...equipment.floorSlots, ...floorSlots], 0, y));
  const row = y + w + gap;
  const top = bridge(
    roofX,
    y,
    roof,
    roofTabs.map((x) => x - rear),
    6,
    translate(equipment.roofSlots, roofX, y),
  );

  parts.push(
    { ...part('Floor', floor, t, [0, 0, ground + 14 + t / 2]), color, spread: [0, 0, -16] },
    {
      ...part('Roof', top, t, [(rear + front - l) / 2, 0, ground + h - (crown || style === 6 ? 3 : 0) - t / 2]),
      color,
      spread: [0, 0, 18],
    },
  );
  // Paired racing stripes, pickup bed rails, camper vents or taxi roof sign.
  for (const sign of [-1, 1]) {
    if (style === 0 || style === 1 || style === 11) {
      const offset = y + w / 2 + sign * 3 - 1;

      marks.push(rect(4, offset, rear - 5, 2, 0.6), rect(front, offset, l - front - 3, 2, 0.6));
    } else {
      marks.push(
        rect(2, y + w / 2 + sign * (w / 2 - t - 4) - 0.55, Math.max(1, rear - 3), 1.1, 0.55),
        rect(cab?.right ?? front, y + w / 2 + sign * (w / 2 - t - 4) - 0.55, l - (cab?.right ?? front) - 2, 1.1, 0.55),
      );
    }

    if (style === 0) marks.push(rect(roofX + 2, y + w / 2 + sign * 3 - 1, roof - 4, 2, 0.6));
  }

  if (style === 1) {
    for (let i = 4; i < roof - 3; i += 4) marks.push(rect(roofX + i, y + t + 3, 1, w - 2 * t - 6, 0.5));
  }

  for (const sign of [-1, 1]) {
    const x = sign < 0 ? 0 : 17;

    const cuts = bridge(x, row, 14, [7], 6);

    const center = row + w / 2;
    const round = [0, 2, 3, 11].includes(style);

    for (const side of [-1, 1]) {
      const lamp = center + side * (w / 2 - t - 3.8);

      marks.push(rect(x + 3.5, lamp - 2.6, 5.2, 5.2, round ? 2.6 : 0.8));
    }

    const grille = w - 2 * t - 14;

    if (sign > 0 && style === 3) {
      for (let k = -3; k <= 3; k++) marks.push(rect(x + 3, center + (k * (grille - 1)) / 6 - 0.4, 7, 0.8, 0.3));
    } else {
      for (const dx of [-3, 0, 3]) marks.push(rect(x + 5.9 + dx, center - grille / 2, 1.6, grille, 0.6));
    }

    marks.push(rect(x + (sign > 0 ? 12 : 1), row + t + 1, 1, w - 2 * t - 2, 0.5));

    parts.push({
      ...part(sign < 0 ? 'Tail' : 'Grille', cuts, t, [sign * (l / 2 - 4 - t / 2), 0, ground + 7], [0, sign * a, 0, a]),
      color: sign < 0 ? color : style === 4 ? '#55728b' : color,
      spread: [sign * 18, 0, 0],
    });
  }

  if (cab) {
    const { left, right, tab } = cab;
    const cuts = bridge(34, row, right - left, [tab - left], 6, translate(equipment.cabSlots, 34, row));

    parts.push({
      ...part('Cab roof', cuts, t, [(left + right - l) / 2, 0, ground + h - cab.y - t / 2]),
      color,
      spread: [0, 0, 18],
    });
  }

  equipment.install(parts, marks, add, row + w + gap);
}
