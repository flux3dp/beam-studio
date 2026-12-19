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

// Separate engraving sectors leave the pin bore free of fill on export.
function collar(x: number, y: number, radius: number) {
  const inside = radius + 0.5;
  const outside = 4.8;

  return [0, 90, 180, 270].map((angle) => {
    const segment = contour(
      `M${inside} .25H${outside}A${outside} ${outside} 0 0 1 .25 ${outside}V${inside}A${inside} ${inside} 0 0 0 ${inside} .25`,
    );

    segment.rotate(angle, new paper.Point(0, 0));
    segment.translate(new paper.Point(x, y));

    return segment;
  });
}

function cabinSeat(values: Values, parts: Parts, marks: paper.Path[], add: Add, color: string) {
  const { fit, length, stock: t, wheel, width: w } = values;
  const { height, roofStart } = dimensions(values);
  const station = roofStart + 13;
  const span = w - 2 * t - 4;
  const slots = [-1, 1].map((sign) =>
    rect(station - (t + fit) / 2, w / 2 + sign * (span / 2 - 4) - 2 - fit / 2, t + fit, 4 + fit),
  );

  hollowBridges(values, parts, marks, add, color, slots);

  // Nest beside the transverse end panels. The raised centre is a headrest.
  const x = 34;
  const y = height + 2 * gap + w;
  const mid = x + span / 2;
  const seat = contour(
    `M${x} ${y + 22}v-13q0 -3 3 -3H${mid - 5}v-4q0 -2 2 -2h6q2 0 2 2v4H${x + span - 3}q3 0 3 3v13h-2v${t}h-4v-${t}h-${span - 12}v${t}h-4v-${t}`,
  );

  for (const dy of [8, 11, 14]) marks.push(rect(x + 2, y + dy, span - 4, 1, 0.4));
  marks.push(rect(mid - 4, y + 4, 8, 0.8, 0.35));
  parts.push({
    ...part(
      'Seat back',
      add(seat, []),
      t,
      [station - length / 2, 0, wheel / 2 - 7.5 + 14 + (22 + t) / 2],
      [0.5, 0.5, 0.5, 0.5],
    ),
    color: '#805333',
    spread: [0, 0, -6],
  });
}

export function excavatorBody(values: Values, parts: Parts, marks: paper.Path[], add: Add, color: string) {
  const { axle, construction, fit, inset, kerf, length: l, play, stock: t, wheel } = values;
  const { height: h, roofEnd, roofStart: rear } = dimensions(values);
  const w = bodyWidth(values);
  const ground = wheel / 2 - 7.5;
  // Keep the yoke above the front axle and leave room for the blade to curl.
  const yoke = l - 23;
  // Bring the cab to the yoke, keeping the original arm sweep and axle spacing.
  const front = construction ? Math.max(roofEnd, yoke - 19) : roofEnd;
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
      engravingColor: name.startsWith('Boom') ? '#292724' : undefined,
      spread: [0, spread, 0],
    });
  }

  const sill = h - 14 - t;
  const seat = rear + 13;
  const engine = `M0 ${h - 2}V21Q0 14 6 14H7V11Q7 10 8 10H12Q13 10 13 11V14H${rear - 2}L${rear} 3Q${rear} 0 ${rear + 3} 0H${front - 3}`;
  const deck = `H${yoke - 11}L${yoke - 6} 11Q${yoke} 7 ${yoke + 6} 11L${yoke + 12} 27H${l - 3}Q${l} 27 ${l} 30V${h - 2}l-2 2H2`;
  const body = contour(`${engine}Q${front} 0 ${front + 1} 3L${front + 6} 27${deck}`);
  // The inner four blanks support the roof from behind. Leave the
  // windscreen open all the way down to the instrument panel.
  // A sloping control pedestal grows out of the cab floor. Keep the
  // straight instrument sill where the seat leaves less than 4 mm.
  const consoleBay = construction && front - rear >= 40;
  const consoleEdge = consoleBay ? `H${front - 9}l-3 -10q-1 -4 3 -4h2l6 9` : `H${front - 3}l3 -5`;
  const cabin = contour(
    `${engine}Q${front} 0 ${front + 1} 3V5H${rear + 4}V32H${seat}l-2 -17q0 -2 2 -2h1q1 0 1.5 2l2 12h7v5${consoleEdge}${deck}`,
  );
  const windows = [
    rect(rear + 3, 6 + t, 6, 16 - t, 1.5),
    contour(
      `M${rear + 12} ${6 + t}H${front - (consoleBay ? 6 : 2)}L${front + (consoleBay ? -2 : 2)} ${sill - 5}H${rear + 17}L${rear + 12} ${sill - 10}`,
    ),
  ];
  const step = contour(`M${l / 2 - 10} ${h - 11}h20l-2 6h-16`);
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
    rect(7.8, 10.8, 4.4, 2.2, 0.5),
    ...[17, 20.5, 24].map((y) => rect(3, y, rear - 6, 1.8, 0.8)),
    rect(rear + 3, sill - 6, 6, 1.6, 0.75),
    rect(rear + 1, 5, 0.9, sill - 9.4, 0.4),
    // Continuous dark turntable joint below the glazing. Its lower edge
    // follows the floor mortises as the sheet thickness changes.
    rect(1.2, sill - 4.1, l - 2.4, 3.45, 0.8),
    contour(`M${front - 1} 6h1l4 ${sill - 10.4}h-1`),
    rect(rear + 4, 1, front - rear - 8, 0.85, 0.35),
    ...(consoleBay ? [contour(`M${front - 4.5} ${6 + t}h1.8l2 9h-1.8`)] : []),
    rect(l / 2 - 12, sill + 0.3, 24, 1.8, 0.6),
    rect(l / 2 - 12, h - 13, 24, 1, 0.45),
    rect(l / 2 - 9, h - 3.6, 18, 1.1, 0.5),
    ...[-1, 1].map((sign) => contour(`M${l / 2 + sign * 13} ${h - 5}l${sign * 3} -6h${sign * 2}l${-sign * 3} 6`)),
  ];
  const count = construction ? 6 : 2;

  for (let i = 0; i < count; i++) {
    const side = i ? 1 : -1;
    const skin = i === 0 || i === count - 1;

    sidePanel(
      construction ? `Body ${i + 1}` : `Body ${i ? 'right' : 'left'}`,
      skin ? body : cabin,
      [...(skin ? windows : []), circle(yoke, h - 35, bearing), step, ...slots, ...drills],
      skin ? trim : [],
      (i % 2) * (l + gap),
      Math.floor(i / 2) * (h + gap),
      construction ? (i - 2.5) * t : (side * (w - t)) / 2,
      construction ? (i - 2.5) * 6 : side * 14,
      [-l / 2, ground + h],
    );
  }

  if (!construction) cabinSeat(values, parts, marks, add, color);

  const boom = (values.boom * Math.PI) / 180;
  const bucket = (values.bucket * Math.PI) / 180;
  const wrist = offset(shoulder, boom, 52, 9);
  const arm = contour(
    'M-6 0Q-6 -4 -3 -6L15 -23Q18 -26 22 -26L40 -28Q46 -30 48 -23L58 7Q60 14 53 15Q48 16 46 11L36 -11L22 -12L4 5Q-6 7 -6 0',
  );
  const linkage = contour('M23 -23L39 -25V-21L23 -20');
  // Engrave the hydraulic barrel, collar and narrower rod on each leg.
  const actuator = (x: number, y: number, angle: number) => {
    const elements = [
      rect(0, -2.55, 12, 5.1, 1.1),
      rect(12.6, -3.1, 1.5, 6.2, 0.4),
      rect(14.7, -1, angle < 0 ? 4.8 : 7, 2, 0.6),
    ];

    for (const element of elements) {
      element.rotate(angle, new paper.Point(0, 0));
      element.translate(new paper.Point(x, y));
    }

    return elements;
  };
  const relief = [
    ...collar(0, 0, fixed),
    ...collar(52, 9, bearing),
    ...actuator(4, -4, -44),
    circle(19, -21, 2.3),
    circle(43, -23, 2.4),
    rect(23, -17.8, 15, 3.2, 1.5),
    ...actuator(43, -18, 71),
  ];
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
      [circle(0, 0, fixed), circle(52, 9, bearing), linkage],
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
      [...collar(0, 0, fixed), contour('M-8 9H-5Q2 9 3 5L5 4Q6 11 -5 11H-8')],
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
