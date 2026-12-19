import paper from 'paper';

import { circle } from '../../../../dialogs/RecipeGenerator/builders/geometry';
import { part } from '../../parts';
import type { Plan, Values } from '../../types';
import { contour, gap, rect } from '../../Workshop/geometry';

import { bodyWidth, dimensions } from './catalog';
import { hollowBridges } from './hollow';

type Parts = NonNullable<Plan['parts']>;
type Add = (piece: paper.Path, holes: paper.Path[]) => number[];
type Pivot = [number, number];

// Local profiles use sheet coordinates (down positive). Tilt about the pin
// in world XZ, carrying the centre of the blank along the same circular arc.
function offset([x, z]: Pivot, angle: number, dx: number, down: number): Pivot {
  const c = Math.cos(angle);
  const s = Math.sin(angle);

  return [x + c * dx + s * down, z + s * dx - c * down];
}

export function excavatorBody(values: Values, parts: Parts, marks: paper.Path[], add: Add, color: string) {
  const { axle, construction, fit, inset, kerf, length: l, play, stock: t, wheel } = values;
  const { height: h, roofEnd: front, roofStart: rear } = dimensions(values);
  const w = bodyWidth(values);
  const ground = wheel / 2 - 7.5;
  // Keep the yoke above the front axle and leave room for the blade to curl.
  const yoke = l - 23;
  const shoulder: Pivot = [yoke - l / 2, ground + 35];
  const bearing = (axle + play - kerf) / 2;
  const fixed = (axle - kerf) / 2;
  const a = Math.SQRT1_2;

  // Mirror only the far face on the sheet. Rotate it back in the assembly
  // so that both the bare bearing holes and the exterior engravings align.
  function sidePanel(
    name: string,
    blank: paper.Path,
    holes: paper.Path[],
    detail: paper.Path[],
    left: number,
    top: number,
    y: number,
    spread: number,
    pin: Pivot,
    angle = 0,
    finish = color,
  ) {
    const bounds = blank.bounds;
    const far = y > 0;
    const place = (p: paper.Path) => {
      const copy = p.clone({ insert: false });

      if (far) copy.scale(-1, 1, bounds.center);

      copy.translate(new paper.Point(left - bounds.left, top - bounds.top));

      return copy;
    };
    const cuts = add(place(blank), holes.map(place));
    const [x, z] = offset(pin, angle, bounds.center.x, bounds.center.y);
    const c = a * Math.cos(angle / 2);
    const s = a * Math.sin(angle / 2);

    marks.push(...detail.map(place));
    parts.push({
      ...part(name, cuts, t, [x, y, z], far ? [-s || 0, c, c, s] : [c, -s || 0, s, c]),
      color: finish,
      spread: [0, spread, 0],
    });
  }

  const body = contour(
    `M0 ${h}V23Q0 18 5 18H${rear - 3}L${rear} 0H${front}L${front + 5} 18H${yoke - 10}L${yoke - 6} 7Q${yoke} 3 ${yoke + 6} 7L${yoke + 11} 18H${l - 4}Q${l} 18 ${l} 22V${h}`,
  );
  const sill = h - 14 - t;
  const windows = [
    rect(rear + 3, 6 + t, 6, sill - 14 - t, 1.5),
    contour(`M${rear + 12} ${6 + t}H${front - 3}L${front + 1} ${sill - 5}H${rear + 17}L${rear + 12} ${sill - 10}`),
  ];
  const drills = [inset, l - inset].map((x) => circle(x, h - 7.5, bearing));
  const slots: paper.Path[] = [];

  if (!construction) {
    for (const x of [l * 0.24, l * 0.76]) slots.push(rect(x - 5 - fit / 2, sill - fit / 2, 10 + fit, t + fit));
    for (const f of [0.25, 0.75]) {
      slots.push(rect(rear + (front - rear) * f - 3 - fit / 2, 3 - fit / 2, 6 + fit, t + fit));
    }
    for (const x of [4, l - 4 - t]) slots.push(rect(x - fit / 2, h - 10 - fit / 2, t + fit, 6 + fit));
  }

  const trim = [
    ...[20, 22.7, 25.4].map((y) => rect(3, y, rear - 6, 1.6, 0.8)),
    rect(rear + 3, sill - 6, 6, 1.6, 0.8),
    rect(rear + 1, 5, 0.9, sill - 7, 0.45),
    rect(rear + 3, sill - 3, front - rear - 3, 1, 0.5),
    rect(l / 2 - 10, 37, 20, 2, 0.8),
    rect(l / 2 - 9, 40.5, 18, 2, 0.8),
    rect(l / 2 - 8, 44, 16, 1, 0.5),
  ];
  const count = construction ? 6 : 2;

  for (let i = 0; i < count; i++) {
    const side = i ? 1 : -1;

    sidePanel(
      construction ? `Body ${i + 1}` : `Body ${i ? 'right' : 'left'}`,
      body,
      [...windows, circle(yoke, h - 35, bearing), ...slots, ...drills],
      i === 0 || i === count - 1 ? trim : [],
      (i % 2) * (l + gap),
      Math.floor(i / 2) * (h + gap),
      construction ? (i - 2.5) * t : (side * (w - t)) / 2,
      construction ? (i - 2.5) * 6 : side * 14,
      [-l / 2, ground + h],
    );
  }

  if (!construction) hollowBridges(values, parts, marks, add, color);

  const boom = (values.boom * Math.PI) / 180;
  const bucket = (values.bucket * Math.PI) / 180;
  const wrist = offset(shoulder, boom, 52, 9);
  const arm = contour('M-6 0Q-6 -4 -3 -6L27 -26Q32 -29 36 -24L57 5Q61 10 55 14Q50 17 47 13L29 -12L3 5Q-6 8 -6 0');
  // Engrave the hydraulic barrel, collar and narrower rod on each leg.
  const actuator = (x: number, y: number, angle: number) => {
    const elements = [rect(0, -2, 12, 4, 1), rect(12.6, -2.5, 1.5, 5, 0.4), rect(14.7, -0.8, 7, 1.6, 0.6)];

    for (const element of elements) {
      element.rotate(angle, new paper.Point(0, 0));
      element.translate(new paper.Point(x, y));
    }

    return elements;
  };
  const relief = [...actuator(5, -4, -34), circle(30.5, -20, 2.2), ...actuator(35, -14, 54)];
  const cheek = contour(
    'M-6 0Q-6 -6 0 -6Q6 -6 7 1L8 14Q8 24 -5 24L-13 22L-21 18L-20 15L-16 16L-19 12L-17 10L-13 12L-15 8L-13 6L-10 8L-8 7',
  );
  const dark = '#55483b';
  const row = Math.max(4 * (wheel + gap), construction ? 3 * (h + gap) : h + 2 * w + 3 * gap);
  let left = 0;

  for (const side of [-1, 1]) {
    const label = side < 0 ? 'left' : 'right';

    sidePanel(
      `Boom ${label}`,
      arm,
      [circle(0, 0, fixed), circle(52, 9, bearing)],
      relief,
      left,
      row,
      (side * (w + t + 1)) / 2,
      side * 28,
      shoulder,
      boom,
    );
    left += arm.bounds.width + gap;
    sidePanel(
      `Bucket ${label}`,
      cheek,
      [circle(0, 0, fixed), rect(-9.05, 17.95 - t, 10.1, t + 0.1)],
      [contour('M-8 9H-5Q3 9 3 4L5 3Q6 11 -5 11H-8')],
      left,
      row,
      (side * (w + 3 * t + 2)) / 2,
      side * 42,
      wrist,
      bucket,
      dark,
    );
    left += cheek.bounds.width + gap;
  }

  // The transverse blade is nested across the sheet. Its two 10 mm tabs
  // seat in the cheek slots with the same 0.1 mm drawing allowance in either kit.
  const span = w + 2 * t + 2;
  const blade = contour(`M${left + t} ${row}h${span}v2h${t}v10h-${t}v2h-${span}v-2h-${t}v-10h${t}`);
  const [x, z] = offset(wrist, bucket, -4, 18 - t / 2);
  const c = a * Math.cos(bucket / 2);
  const s = a * Math.sin(bucket / 2);

  parts.push({
    ...part('Bucket blade', add(blade, []), t, [x, 0, z], [-s || 0, -s || 0, c, c]),
    color: dark,
    spread: [16, 0, -16],
  });
}
