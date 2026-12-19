import paper from 'paper';

import { circle } from '../../../../dialogs/RecipeGenerator/builders/geometry';
import { part } from '../../parts';
import type { Plan, Values } from '../../types';
import { contour, gap, rect } from '../../Workshop/geometry';

import { mudguards } from './mudguards';
import { laminatedHeights, profiles, surfRack } from './profiles';

type Parts = NonNullable<Plan['parts']>;
type Add = (piece: paper.Path, holes: paper.Path[]) => number[];

export const laminatedCount = ({ style }: Values) => (style === 6 ? 19 : 16);

// Blank height saved across all plies. Five omit the centre fin on
// the camper. The SUV rails and fire engine ladder sit on the skins.
const roofSavings = [0, 0, 5 * 6, 4 * 8, 4 * 5, 0, 0, 0, 4 * 7.5, 4 * 2, 0, 0];
// Height of the engraved nose above its lower lip, in 110 mm profile coordinates.
const noseHeight = [14, 21, 15, 14, 13, 16, 0, 16, 19, 22, 17, 17];
const tailHeight = 14;

// Let the lamp shoulders and bumper reach across the track. Revert to
// a flush plate whenever a large tyre projects beyond the nose.
const noseOverhang = ({ inset, stock, style, wheel }: Values) =>
  [0, 1, 7, 8].includes(style) && inset >= wheel / 2 + 1 ? Math.min(stock + 1, 4.5) : 0;

export function laminatedArea(v: Values, includeGuards = false) {
  const { length, stock, style } = v;

  if (style === 6) return Math.ceil((6 * length * 52) / 100);

  const scale = length / 110;
  const plies = length * scale * (6 * laminatedHeights[style] - roofSavings[style]);
  const ends = (6 * stock * (noseHeight[style] + tailHeight) + 2 * noseOverhang(v) * noseHeight[style]) * scale;

  return Math.ceil((plies + ends + (includeGuards ? mudguards({ ...v, construction: 1 }).area : 0)) / 100 - 1e-7);
}

// Each inner ply remains one connected part. Follow the roof round the
// header, turn back through the windshield, then rise over each seat on
// the way out to the bonnet. Profiles share a 110 mm reference length.
function core(style: number, passenger: boolean, fin = false, raised = false) {
  const rackLift = style === 8 ? 1.5 : 0;
  const height = laminatedHeights[style] - rackLift;
  const sill = height - 16;
  const seat = (x: number, y: number) => `H${x}L${x - 1} ${y + 2}q0 -2 2 -2h1q1.5 0 1.7 2L${x + 5} ${sill - 3}h4v3`;
  const shapes = [
    `M0 17Q0 13 4 13L19 11L35 2Q39 0 45 0H58Q64 0 66 2V4H40L23 14V20${seat(44, 9)}H74L81 12L102 16Q110 18 110 22`,
    `M0 20Q0 18 2 18H4V27H39V4Q39 0 45 0H68Q71 0 72 2V4H45V27${seat(50, 11)}H76L82 18H105Q110 18 110 22`,
    `${surfRack(fin)}Q95 14 97 17V19H5V47${seat(14, 28)}${seat(41, 28)}${seat(68, 28)}H96L103 34L110 44`,
    `M0 25Q0 21 4 21L15 20L26 10Q28 8 32 8${raised ? 'H39L41 0H64L66 8' : ''}H69Q73 8 74 10V12H32L20 23V28${seat(33, 17)}${seat(53, 17)}H78L85 21L104 23Q110 24 110 30`,
    `M0 23Q0 18 4 18L15 17L32 7Q35 5 41 5${raised ? 'H49V3.65H40V0H69V3.65H60V5' : ''}H66Q69 5 72 7V9H37L20 19V27${seat(32, 17)}${seat(51, 14)}H77L85 19L104 22Q110 23 110 28`,
    `M0 5Q0 0 5 0H59Q63 0 63 4V10H72L73 5H84L85 10Q88 10 89 12V14H67V38${seat(73, 23)}H91L98 29L106 31Q110 32 110 36`,
    '',
    `M0 6Q0 0 6 0H74Q81 0 83 2V5H64V32${seat(70, 14)}H90L97 22L107 26Q110 27 110 31`,
    `M0 23L7 9Q8 6 12 6H66Q70 6 72 8V10H12L5 24V30${seat(13, 16)}${seat(35, 16)}${seat(55, 16)}H79L87 20L104 21Q110 22 110 27`,
    `M0 17Q0 14 3 14H71V10Q71 7 74 7H80L81 2H94L95 7H101Q106 7 106 10V12H75V39${seat(84, 21)}H102L106 29H110`,
    `M0 10Q0 4 6 4H21L26 0H68L73 4H99Q106 4 108 9V11H4V36${[8, 21, 34, 72, 85].map((x) => seat(x, 20)).join('')}H103L106 29H110`,
    `M0 24L10 8V5H1V1H14V5L23 0H57Q62 0 65 2V4H23L13 19V25${seat(25, 11)}${seat(46, 11)}H78L84 17L103 21Q110 23 110 27`,
  ];

  const body = contour(shapes[style] + `V${height - 3}l-4 3H4L0 ${height - 3}`);

  if (rackLift) body.translate([0, rackLift]);

  return {
    body,
    windows: style === 2 ? [rect(36, 11, 34, 3)] : style === 7 && passenger ? [rect(5, 5, 54, 22, 2)] : [],
  };
}

// Engrave the arch along the actual tyre, stopping short of windows,
// handles and livery. Short bodies can hide the outer end of the arch.
function wheelArch(center: paper.Point, radius: number, body: paper.Path, obstacles: paper.Path[]) {
  const marks: paper.Path[] = [];
  const point = (angle: number, r: number) => {
    const a = (Math.PI * angle) / 180;

    return `${center.x + Math.cos(a) * r} ${center.y - Math.sin(a) * r}`;
  };
  const outer = radius + 2.1;
  const inner = radius + 1.3;

  for (const start of [12, 65, 118]) {
    const end = start + 50;
    const arc = contour(
      `M${point(start, outer)}A${outer} ${outer} 0 0 0 ${point(end, outer)}L${point(end, inner)}A${inner} ${inner} 0 0 1 ${point(start, inner)}`,
    );

    if (!body.contains(arc.firstSegment.point) || !body.contains(arc.bounds.center) || body.intersects(arc)) continue;

    if (
      obstacles.some(
        (p) =>
          p.bounds.intersects(arc.bounds) &&
          (p.intersects(arc) || p.contains(arc.firstSegment.point) || p.contains(arc.bounds.center)),
      )
    ) {
      continue;
    }

    marks.push(arc);
  }

  return marks;
}

// Each face is one plate. Draw the curved shoulders and bumper in a
// 100 × 100 frame, but size round lamps in real millimetres so their
// aspect ratio survives changes to both ply thickness and body length.
function nose(style: number, width: number, height: number) {
  const scale = new paper.Point(0, 0);
  const face = (data: string) => {
    const outline = contour(data);

    outline.scale(width / 100, height / 100, scale);

    return outline;
  };
  const art: paper.Path[] = [];
  const strip = (x: number, y: number, w: number, h: number) => {
    const dx = (width * w) / 100;
    const dy = (height * h) / 100;

    art.push(rect((width * x) / 100, (height * y) / 100, dx, dy, Math.min(dx, dy) * 0.27));
  };
  const bezel = (x: number, y: number, diameter: number) => {
    const cx = (width * x) / 100;
    const cy = (height * y) / 100;
    const r = diameter / 2;
    const inner = r * 0.62;

    // Leave a bare centre and a narrow gap between the two engraved arcs.
    for (const dir of [-1, 1]) {
      const sweep = dir === 1 ? 0 : 1;

      art.push(
        contour(
          `M${cx - r} ${cy + dir * 0.14}a${r} ${r} 0 0 ${sweep} ${diameter} 0H${cx + inner}a${inner} ${inner} 0 0 ${1 - sweep} ${-2 * inner} 0`,
        ),
      );
    }
  };
  const bars = (count: number, start: number, end: number, edge: number, taper = 0) => {
    const step = (end - start) / count;

    for (let i = 0; i < count; i++) {
      const margin = edge + i * taper;

      strip(margin, start + i * step, 100 - margin * 2, step * 0.59);
    }
  };

  if (style === 11) {
    const panel = face(
      'M0 14Q0 0 12.5 0Q21 0 25 6Q29 0 37.5 0Q46 0 50 6Q54 0 62.5 0Q71 0 75 6Q79 0 87.5 0Q100 0 100 14V37L96 47V73L100 87V96L94 100H6L0 96V87L4 73V47L0 37',
    );

    for (const x of [12.5, 37.5, 62.5, 87.5]) bezel(x, 21, Math.min(width * 0.206, height * 0.32));
    art.push(face('M6 42H27L33 51H10'), face('M94 42H73L67 51H90'));
    bars(3, 57, 84, 24, -3);
    strip(7, 89, 86, 6);

    return { art, panel };
  }

  if ([0, 2, 3].includes(style)) {
    const panel = face(
      [
        'M0 28Q0 0 18 0Q27 0 33 9H67Q73 0 82 0Q100 0 100 28V60Q100 74 94 82L86 96Q81 100 70 100H30Q19 100 14 96L6 82Q0 74 0 60',
        '',
        'M0 32Q0 13 12 8Q50 -8 88 8Q100 13 100 32V82Q100 100 81 100H19Q0 100 0 82',
        'M0 30Q0 9 15 9H30L37 0H63L70 9H85Q100 9 100 30V84L90 100H10L0 84',
      ][style],
    );

    for (const x of [17, 83]) bezel(x, style === 2 ? 43 : 35, Math.min(width * 0.273, height * 0.42));

    if (style === 0) {
      bars(4, 23, 72, 33);
      art.push(face('M6 64L27 69V76L9 73'), face('M94 64L73 69V76L91 73'));
    } else if (style === 2) {
      art.push(face('M15 15L50 40L85 15L50 49'));
      bars(2, 56, 77, 29);
    } else {
      for (let i = 0; i < 4; i++) strip(34 + i * 8.6, 17, 5.5, 55);
    }

    strip(16, 81, 68, 7);

    return { art, panel };
  }

  if (style === 9) {
    const panel = face('M0 9L8 0H92L100 9V67H95V76H100V96L96 100H4L0 96V76H5V67H0');

    bars(5, 9, 70, 20, 0.7);
    for (const x of [5, 84]) {
      strip(x, 39, 11, 17);
      strip(x, 59, 11, 5);
      strip(x + 2, 81, 8, 10);
    }
    strip(25, 81, 50, 10);

    return { art, panel };
  }

  if (style === 1 || style === 5 || style === 7 || style === 10) {
    const pickup = style === 1;
    const panel = face(
      pickup
        ? 'M3 6L9 0H91L97 6V70H100V94L95 100H5L0 94V70H3'
        : 'M0 26Q0 0 17 0H83Q100 0 100 26V58L96 67V76H100V89L90 100H10L0 89V76H4V67L0 58',
    );

    if (style === 10) {
      strip(8, 13, 84, 10);
      bars(3, 32, 69, 24, 2);
    } else {
      bars(pickup ? 4 : 3, 14, 68, 26, pickup ? 0 : 1.6);
    }

    for (const x of [8, 77]) {
      strip(x, style === 10 ? 34 : 22, 15, style === 10 ? 16 : 26);
      strip(x, 55, 15, 7);
    }

    if (pickup) {
      strip(5, 75, 90, 8);
    } else {
      strip(10, 79, 10, 9);
      strip(80, 79, 10, 9);
      strip(30, 75, 40, 12);
    }

    return { art, panel };
  }

  const panel = face('M0 12L11 0H89L100 12V49L94 58V83L81 100H19L6 83V58L0 49');

  art.push(face('M5 19L27 23L31 38L10 35'), face('M95 19L73 23L69 38L90 35'));

  if (style === 8) {
    bars(3, 14, 58, 33, 1);
    for (const x of [11, 76]) strip(x, 57, 13, 13);
    art.push(face('M14 77H86L78 91H22'));
  } else {
    bars(3, 15, 54, 34);
    strip(10, 53, 14, 7);
    strip(76, 53, 14, 7);
    bars(2, 66, 89, 19);
  }

  return { art, panel };
}

function tail(width: number, height: number) {
  const panel = rect(0, 0, width, height, Math.min(2, height * 0.13));
  const lamp = Math.min(4.6, width * 0.22, height * 0.3);
  const plate = (width - 2 * (lamp + 1.8)) * 0.88;
  const art = [
    rect((width - plate) / 2, height * 0.43, plate, height * 0.2, 0.35),
    rect(0.85, height * 0.77, width - 1.7, height * 0.105, 0.45),
  ];

  for (const x of [1.25, width - 1.25 - lamp]) {
    art.push(rect(x, height * 0.25, lamp, lamp * 0.72, 0.45), rect(x, height * 0.56, lamp, height * 0.08, 0.3));
  }

  return { art, panel };
}

export function laminated(values: Values, parts: Parts, marks: paper.Path[], add: Add, color: string) {
  const { axle, inset, kerf, length, play, stock, style, wheel } = values;
  const scale = length / 110;
  const h = laminatedHeights[style] * scale;
  const base = wheel / 2 - 7.5;
  const origin = new paper.Point(0, 0);
  const half = Math.SQRT1_2;
  const passenger = !!values.passenger;
  const inside = core(style, passenger);

  for (let i = 0; i < 6; i++) {
    // The two centre plies share a single raised sign. Face their
    // engraving outwards above the roof, including the far side.
    const raised = (style === 3 || style === 4) && (i === 2 || i === 3);
    const far = i === 5 || (raised && i === 3);
    const skin =
      i === 0 || i === 5
        ? profiles[style](
            far,
            passenger,
            (length - 2 * inset - wheel - 1) / scale,
            (wheel / 2 + 7.5) / scale,
            false,
            false,
          )
        : null;
    const fin = style === 2 && i === 2;
    const shape = skin ?? (raised || fin ? core(style, passenger, fin, raised) : inside);
    const move = new paper.Point((i % 2) * (length + gap), Math.floor(i / 2) * (h + gap));
    const place = (path: paper.Path) => {
      const copy = path.clone({ insert: false });

      if (far) copy.scale(-1, 1, shape.body.bounds.center);

      copy.scale(scale, origin);
      copy.translate(move);

      return copy;
    };
    const drills = [inset, length - inset].map((x) => circle(x + move.x, h - 7.5 + move.y, (axle + play - kerf) / 2));
    const body = place(shape.body);
    const holes = shape.windows.map(place);
    const cuts = add(body, [...holes, ...drills]);
    const stripe = style === 0 && (i === 1 || i === 4);

    if (raised) {
      const threshold = style === 3 ? 8 : 5;
      const lettering = profiles[style](far).trim.filter((p) => p.bounds.bottom < threshold);

      marks.push(...lettering.map(place));
    }

    if (skin) {
      const detail = skin.trim.map(place);

      marks.push(...detail);
      for (const drill of drills) marks.push(...wheelArch(drill.bounds.center, wheel / 2, body, [...holes, ...detail]));
    }

    parts.push({
      ...part(
        `Body ${i + 1}`,
        cuts,
        stock,
        [0, (i - 2.5) * stock, base + body.bounds.height / 2],
        far ? [0, half, half, 0] : [half, 0, 0, half],
      ),
      color: stripe ? '#f6d69d' : color,
      spread: [0, (i - 2.5) * 6, 0],
    });
  }

  const width = 6 * stock;
  const y = 3 * (h + gap);

  for (const sign of [-1, 1]) {
    const front = sign > 0;
    const height = (front ? noseHeight[style] : tailHeight) * scale;
    const x = front ? width + gap : 0;
    const { art, panel } = front ? nose(style, width + 2 * noseOverhang(values), height) : tail(width, height);

    for (const shape of [panel, ...art]) shape.translate([x, y]);
    marks.push(...art);
    parts.push({
      ...part(
        front ? 'Grille' : 'Tail',
        add(panel, []),
        stock,
        [(sign * (length + stock)) / 2, 0, base + 2 * scale + height / 2],
        front ? [0.5, 0.5, 0.5, 0.5] : [0.5, -0.5, -0.5, 0.5],
      ),
      color: front && [1, 7, 8].includes(style) ? '#d4ac79' : color,
      spread: [sign * 18, 0, 0],
    });
  }
}
