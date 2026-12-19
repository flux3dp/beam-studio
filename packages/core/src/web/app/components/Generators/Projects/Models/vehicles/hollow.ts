import paper from 'paper';

import { part } from '../../parts';
import type { Plan, Values } from '../../types';
import { contour, gap, rect } from '../../Workshop/geometry';

import { dimensions } from './catalog';

type Parts = NonNullable<Plan['parts']>;
type Add = (piece: paper.Path, holes: paper.Path[]) => number[];

// Flat drawing coordinates are measured from the top-left of the near side.
// The far side is reflected before cutting, so both decorated faces point out.
export function hollowBody(values: Values, parts: Parts, marks: paper.Path[], add: Add, color: string) {
  const { axle, fit, inset, kerf, length: l, play, stock: t, style, wheel, width: w } = values;
  const { height: h, roofEnd: front, roofStart: rear } = dimensions(values);
  const roof = front - rear;
  const sill = h - 14 - t;
  const belt = sill - 4;
  const windowTop = 6 + t;
  const windowBottom = sill - 8;
  const ground = wheel / 2 - 7.5;
  const rake = style === 1 || style === 2 ? 0 : Math.floor(l * 0.15);
  const nose = Math.floor(l * (style === 1 ? 0.1 : 0.15));
  const end = Math.min(l - 5, front + nose);
  const start = Math.max(4, rear - rake);
  const body = contour(
    `M0 ${h}V${belt + 3}Q0 ${belt} 3 ${belt}H${start}L${rear} 0H${front}L${end} ${belt}H${l - 4}Q${l} ${belt} ${l} ${belt + 4}V${h}`,
  );
  const windows = [];
  const bays = [2, 1, 4, 2][style];
  const pitch = (roof - 3) / bays;

  for (let i = 0; i < bays; i++) {
    const x = rear + 3 + i * pitch;
    const y = windowBottom;
    const right = x + pitch - 3;

    windows.push(
      contour(
        `M${x} ${windowTop}H${right}L${right + (i === bays - 1 ? nose * 0.6 : 0)} ${y}H${x - (i ? 0 : rake * 0.6)}`,
      ),
    );
  }

  const slots: paper.Path[] = [];
  const drills = [inset, l - inset].map(
    (x) => new paper.Path.Circle({ center: [x, h - 7.5], insert: false, radius: (axle + play - kerf) / 2 }),
  );
  const floorTabs = [l * 0.24, l * 0.76];
  const roofTabs = [rear + roof / 4, front - roof / 4];

  for (const x of floorTabs) slots.push(rect(x - 5 - fit / 2, sill - fit / 2, 10 + fit, t + fit));
  for (const x of roofTabs) slots.push(rect(x - 3 - fit / 2, 3 - fit / 2, 6 + fit, t + fit));
  for (const x of [4, l - 4 - t]) slots.push(rect(x - fit / 2, h - 10 - fit / 2, t + fit, 6 + fit));

  const trim = [rect(4, belt + 1, l - 8, 1, 0.5)];
  const mid = l / 2;

  if (style === 3) {
    for (let i = -4; i <= 4; i++) trim.push(rect(mid + i * 3 - 1.4, h - 9 + (i % 2 ? 3 : 0), 2.8, 2.8));
  } else if (style === 2) {
    trim.push(contour(`M${mid - 14} ${h - 5}q8 -8 15 -4q6 3 13 -1q-5 8 -14 5q-5 -3 -14 0`));
  } else {
    for (let i = -2; i <= 2; i++) {
      const x = mid + i * 4;

      trim.push(style ? rect(x - 1, h - 9, 2, 6, 1) : contour(`M${x - 2} ${h - 3}l3 -6h2l-3 6`));
    }
  }

  const a = Math.SQRT1_2;

  for (const side of [-1, 1]) {
    const place = (path: paper.Path) => {
      const copy = path.clone({ insert: false });

      if (side === 1) {
        copy.scale(-1, 1, body.bounds.center);
        copy.translate(new paper.Point(l + gap, 0));
      }

      return copy;
    };
    const cuts = add(place(body), [...windows, ...slots, ...drills].map(place));

    marks.push(...trim.map(place));
    parts.push({
      ...part(
        side < 0 ? 'Body left' : 'Body right',
        cuts,
        t,
        [0, (side * (w - t)) / 2, ground + h / 2],
        side < 0 ? [a, 0, 0, a] : [0, a, a, 0],
      ),
      color,
      spread: [0, side * 14, 0],
    });
  }

  // All four cross pieces share the same opposed shoulder construction.
  const bridge = (x: number, y: number, size: number, tabs: number[], span: number) => {
    const fingers = (sign: number) =>
      tabs.map((cx) => `H${x + cx - span / 2}v${sign * t}h${span}v${-sign * t}`).join('');
    const top = y + t;
    const bottom = y + w - t;
    const lower = [...tabs]
      .reverse()
      .map((cx) => `H${x + cx + span / 2}v${t}h-${span}v-${t}`)
      .join('');

    return add(contour(`M${x} ${top}${fingers(-1)}H${x + size}V${bottom}${lower}H${x}`), []);
  };
  const y = h + gap;
  const roofX = l + gap;
  const floor = bridge(0, y, l, floorTabs, 10);
  const top = bridge(
    roofX,
    y,
    roof,
    roofTabs.map((x) => x - rear),
    6,
  );

  parts.push(
    { ...part('Floor', floor, t, [0, 0, ground + 14 + t / 2]), color: '#bb844b', spread: [0, 0, -16] },
    { ...part('Roof', top, t, [(rear + front - l) / 2, 0, ground + h - 3 - t / 2]), color, spread: [0, 0, 18] },
  );
  // Paired racing stripes, pickup bed rails, camper vents or taxi roof sign.
  for (const sign of [-1, 1]) {
    marks.push(rect(4, y + w / 2 + sign * 3 - 1, l - 8, 2, 0.6));

    if (style === 0) marks.push(rect(roofX + 2, y + w / 2 + sign * 3 - 1, roof - 4, 2, 0.6));
  }

  if (style === 3) marks.push(rect(roofX + roof / 2 - 4, y + w / 2 - 6, 8, 12, 2));

  if (style === 2 || style === 1) {
    for (let i = 4; i < roof - 3; i += 4) marks.push(rect(roofX + i, y + t + 3, 1, w - 2 * t - 6, 0.5));
  }

  for (const sign of [-1, 1]) {
    const x = sign < 0 ? 0 : 17;
    const row = y + w + gap;
    const cuts = bridge(x, row, 14, [7], 6);

    for (const u of [-1, 1]) marks.push(rect(x + 5, row + w / 2 + u * (w / 2 - t - 4) - 2, 4, 4, 1.5));
    for (const dx of [-2, 0, 2]) marks.push(rect(x + 6.5 + dx, row + w / 2 - 3, 1, 6, 0.4));

    parts.push({
      ...part(sign < 0 ? 'Tail' : 'Grille', cuts, t, [sign * (l / 2 - 4 - t / 2), 0, ground + 7], [0, sign * a, 0, a]),
      color: '#c99457',
      spread: [sign * 18, 0, 0],
    });
  }
}
