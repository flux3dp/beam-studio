import paper from 'paper';

import type { Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

import { hasHips } from './hip';
import { parapetHeight } from './parapet';
import type { portico } from './portico';

type Piece = ReturnType<typeof portico>['pieces'][number];

const half = Math.SQRT1_2;

// The first tread projects from the base. A tenoned riser provides the
// second tread without obscuring the door or blocking the porch screen.
export function threshold(v: Values, extension: number) {
  const { depth, fit, stock: t, style, width } = v;
  const clear = width - 2 * t;
  const center =
    Math.round(
      100 *
        [0, 0, clear / 2 - 3.2 - Math.min(clear * 0.245, v.height * 0.5) / 2, clear * 0.235, -width * 0.18, 0, 0, 0][
          style
        ],
    ) / 100;
  const span =
    Math.round(
      50 *
        Math.max(
          11,
          Math.min(
            width * [0.39, 0.32, 0.22, 0.32, 0.27, 0.47, 0.37, 0.3][style],
            [33, 23, 19, 32, 28, 47, 23, 29][style],
          ),
        ),
    ) / 50;
  const nose = t + 4.6;
  const seat = depth / 2 + extension + 3 + t / 2;
  const rise = Math.min(3, t);
  const color = ['#d6ac7c', '#d2a16b', '#bd8956', '#d4b792', '#b99061', '#c7b097', '#cfab80', '#e3c598'][style];
  const piece: Piece = {
    art: [rect(-span / 2 + 1, 0.55, span - 2, 0.38)],
    body: contour(`M${-span / 2} 0H${span / 2}V${rise}H3v${t}h-6V${rise}H${-span / 2}`),
    color,
    holes: [],
    name: 'Doorstep',
    position: [center, -seat, (rise + t) / 2],
    rotation: [half, 0, 0, half],
    spread: [0, -32, 6],
  };
  const left = center - span / 2 - 2;
  const right = center + span / 2 + 2;
  const plate = (x: number, y: number) =>
    contour(`M${-x} ${-y}H${x}V${y + extension}H${right}v${nose - 1}l-1 1H${left + 1}l-1 -1V${y + extension}H${-x}`);
  const slot = rect(center - 3 - fit / 2, seat - (t + fit) / 2, 6 + fit, t + fit);

  return { nose, piece, plate, slot };
}

// A pair of matching plies fills one double-width mortise. The shoulders
// follow the pitch and the tongue points along its normal. The shaft stays
// plumb, with a stepped coping cut directly into both blanks.
export function stacks(v: Values, angle: number, length: number, depth: number, offset: number, z: number) {
  const { fit, stock: t, storeys, style, width } = v;
  const mansion = style === 5;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const run = length * 0.43;
  const u = run - length / 2;
  const along = offset + c * u + s * (t / 2 + 0.006);
  const foot = z - u * s + c * (t / 2 + 0.006);
  const head = stackHeight(v);
  const rise = head - foot;
  const toe = 3 * c;
  const drop = 3 * s;
  const body = contour(
    `M-3 ${-rise}H3v1.6h2v2H4V${(4 * s) / c}L${toe} ${drop}l${-t * s} ${t * c}l${-2 * toe} ${-2 * drop}l${t * s} ${-t * c}L-4 ${(-4 * s) / c}V${3.6 - rise}h-1v-2h2`,
  );
  const pieces: Piece[] = [];
  const slots = [];
  const spacing = width * (hasHips(v) ? 0.21 : 0.25);
  const levels = mansion ? [-spacing, spacing] : [0];

  for (const station of levels) {
    slots.push(rect(run - (6 + fit + 0.012) / 2, depth / 2 + station - t - fit / 2, 6 + fit + 0.012, 2 * t + fit));
    for (const side of [-1, 1]) {
      const transverse = station + (side * t) / 2;
      const art = [rect(-3.5, 2.3 - rise, 7, 0.5)];

      for (let y = 5; y < rise - 4; y += 2.4) {
        art.push(rect(-3.5, y - rise, 7, 0.35), rect(y % 4 < 2 ? -1.8 : 1.4, y + 0.35 - rise, 0.4, 1.65));
      }

      const rotation: Piece['rotation'] = mansion ? [0.5, 0.5, 0.5, 0.5] : [half, 0, 0, half];
      const blank = body.clone({ insert: false });

      if (side < 0) {
        for (const path of [blank, ...art]) path.scale(-1, 1, new paper.Point(0, 0));

        if (mansion) rotation.splice(0, 4, 0.5, -0.5, -0.5, 0.5);
        else rotation.splice(0, 4, 0, half, half, 0);
      }

      pieces.push({
        art,
        body: blank,
        color: '#e6bd8c',
        holes: [],
        name: `Chimney ${levels.indexOf(station) + 1} · ${side < 0 ? 'inner' : 'outer'}`,
        position: mansion
          ? [transverse, along, foot - blank.bounds.center.y]
          : [along, -transverse, foot - blank.bounds.center.y],
        rotation,
        spread: [mansion ? side * 8 : 0, mansion ? 0 : -side * 8, storeys * 18 + 20],
      });
    }
  }

  return { pieces, slots };
}

export function stackHeight({ depth, height, stock, storeys, style, width }: Values) {
  if (style !== 1 && style !== 5) return 0;

  const rise = style === 1 ? width * 0.526 : depth * 0.35;

  return (height + stock) * storeys + Math.round(rise * 100) / 100 + stock + (style === 1 ? 2 : 6);
}

// Both intermediate roof types are supported by the projecting deck. Keep
// the pair of feet entirely outside the ground-floor wall and the cap keys.
export function gallery(v: Values, level: number, dx: number, dy: number, deckWidth: number) {
  const { fit, stock: t, style } = v;
  const station = Math.round(deckWidth * 18) / 100;
  const sweep = style === 0;
  const height = sweep ? 8 : 2.8;
  const y = dy + t / 2 + 2.3;
  const slots = [-1, 1].map((sign) => rect(sign * station - (5 + fit) / 2, y - (t + fit) / 2, 5 + fit, t + fit));
  const end = Math.round(dx * 100) / 100;
  const inner = end - 5;
  const rise = sweep
    ? `M${-inner} 0Q${-end} 0 ${-end} -8Q0 3 ${end} -8Q${end} 0 ${inner} 0`
    : `M${-end} 0V-2.8H${end}V0`;
  const body = contour(rise + `H${station + 2.5}v${t}h-5v-${t}H${-station + 2.5}v${t}h-5v-${t}`);
  const art = [rect(-inner, -1.55, inner * 2, 0.6)];

  if (sweep) {
    // Trace the rising eave with progressively taller rafter ends.
    for (let x = 0; x < inner - 1; x += 3) {
      const z = 2.5 + 5.5 * (x / end) ** 2;

      for (const side of x ? [-1, 1] : [1]) art.push(rect(side * x - 0.4, -z + 0.38, 0.8, z - 2.05));
    }
  }

  const piece: Piece = {
    art,
    body,
    color: sweep ? '#325052' : '#53483d',
    holes: [],
    name: `Gallery eave ${level + 1}`,
    position: [0, -y, level * (v.height + t) + (height + t) / 2],
    rotation: [half, 0, 0, half],
    spread: [0, -16, 18 * level],
  };

  return { piece, slots };
}

// The crown follows the roof normal just below the ridge. Measure the
// uppermost edge of the blank, including the uphill half of its thickness.
const ridgeMargin = 2.6;
const crestRise = 10.5;

export const crestProjection = (angle: number) =>
  (crestRise + 0.004) * Math.cos(angle) - ridgeMargin * Math.sin(angle) + 0.002;

export function crest(
  v: Values,
  angle: number,
  length: number,
  depth: number,
  offset: number,
  z: number,
  hipped = false,
) {
  const { eave, fit, stock: t, storeys } = v;
  const w = depth - 2 * eave;
  // Tuck both feet inside the short ridge formed by the two end planes.
  const station = hipped ? 4.4 : Math.round(w * 0.16 * 100) / 100;
  const seat = ridgeMargin + t / 2;
  const slots = [-1, 1].map((sign) =>
    rect(
      length - seat - (t + fit) / 2 - 0.006,
      depth / 2 + sign * station - (5 + fit) / 2 - 0.006,
      t + fit + 0.012,
      5 + fit + 0.012,
    ),
  );
  const end = hipped ? (w - v.depth) / 2 + 2 : w * 0.44;
  const q = Math.PI / 4 + angle / 2;
  const normal = t / 2 + (crestRise - t) / 2 + 0.004;
  const dy = (length / 2 - seat) * Math.cos(angle) - normal * Math.sin(angle);
  const dz = (length / 2 - seat) * Math.sin(angle) + normal * Math.cos(angle);
  const body = contour(
    `M${-end} 0v-2.5Q-7 -3 -4 -7h1v-1.5h-1v-2h8v2H3V-7h1Q7 -3 ${end} -2.5V0H${station + 2.5}v${t}h-5v-${t}H${-station + 2.5}v${t}h-5v-${t}`,
  );
  const piece: Piece = {
    art: [rect(-2.8, -9.7, 5.6, 0.55), rect(-end + 1, -1.5, 2 * end - 2, 0.6)],
    body,
    color: '#88603b',
    holes: [],
    name: 'Ridge crest',
    position: [0, offset + dy, z + dz],
    rotation: [Math.sin(q), 0, 0, Math.cos(q)],
    spread: [0, -8, storeys * 18 + 28],
  };

  return { pieces: [piece], slots };
}

// Layout in building coordinates, with a minimum 2 mm web in the front
// wall after accounting for the maximum positive slot adjustment.
export function bladeCenters(v: Values, width: number) {
  const { stock: t, width: ground } = v;
  const start = (ground - 2 * t) * 0.07;
  const end = width / 2 - t - 2.25;
  const count = Math.min(6, Math.floor((end - start + 2.5) / (t + 2.5)));
  const pitch = count > 1 ? (end - start - t) / (count - 1) : 0;

  return Array.from({ length: count }, (_, i) => Math.round((start + i * pitch) * 100) / 100 + t / 2);
}

export function sunshade(v: Values, level: number, width: number, depth: number) {
  const { fit, height: h, stock: t } = v;
  const slots: paper.Path[] = [];
  const top = level === v.storeys - 1;
  // A continuous blade wraps around the 2.5 mm projecting eave. The
  // open notch permits insertion from the street after the roof is on.
  const projection = top ? 8.4 : 4.5;
  const extra = top ? parapetHeight(v) + t + 0.13 : 0;
  const head = top ? `V${-t - 0.3}H${projection - 2.7}V0H${projection}` : '';
  const pieces: Piece[] = bladeCenters(v, width).map((x, i) => {
    slots.push(rect(width / 2 + x - (t + fit) / 2, h / 2 - (6 + fit) / 2, t + fit, 6 + fit));

    return {
      // A narrow reveal behind the leading edge continues through the
      // full height of the slat, including its return above the slab.
      art: [rect(0.75, 0.5 - extra, projection - 3.9, h + extra - 1.35)],
      body: contour(`M0 ${-extra}H${projection}${head}V${h / 2 - 3.15}h${t}v6h-${t}V${h - 0.3}H0`),
      color: '#b87443',
      holes: [],
      name: `Sun blade ${level + 1}.${i + 1}`,
      position: [x, (t - projection - depth) / 2, level * (h + t) + t + (h + extra) / 2],
      rotation: [0.5, 0.5, 0.5, 0.5],
      spread: [0, -12 - i * 4, level * 18 + 9],
    };
  });

  return { pieces, slots };
}

// A Dutch roof hides its ridge behind the stepped brick front. Two
// transverse frames sit on the attic deck and carry the slate panels.
export function canalAttic(v: Values) {
  const { depth, eave, fit, height, stock: t, storeys, width } = v;
  const deck = storeys * (height + t) + t;
  const run = width * 0.46;
  const rise = width * 0.26;
  const angle = Math.atan2(rise, run);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const length = Math.hypot(rise, run);
  const station = Math.round(depth * 22) / 100;
  const pin = Math.round(width * 17) / 100;
  const span = depth + eave - t - 0.5;
  const centre = (t + 0.5 + eave) / 2;
  const pieces: Piece[] = [];
  const slots: paper.Path[] = [];
  const socket = 5 + fit + 0.016;
  const thickness = t + fit + 0.016;

  for (const side of [-1, 1]) {
    const y = side * station;
    let edge = `M${-run} 0`;

    for (const dir of [-1, 1]) {
      slots.push(
        rect(width / 2 + eave + dir * pin - socket / 2, depth / 2 + eave - y - thickness / 2, socket, thickness),
      );

      const reach = (length - 5) / 2;

      edge += `l${reach * c} ${dir * reach * s}l${dir * t * s} ${-t * c}l${5 * c} ${dir * 5 * s}l${-dir * t * s} ${t * c}l${reach * c} ${dir * reach * s}`;
    }
    for (const x of [pin, -pin]) edge += `H${x + 2.5}v${t}h-5v-${t}`;

    const body = contour(edge);

    pieces.push({
      art: [],
      body,
      color: '#bd7853',
      holes: [],
      name: side < 0 ? 'Attic frame A' : 'Attic frame B',
      position: [0, y, deck - body.bounds.center.y],
      rotation: [half, 0, 0, half],
      spread: [0, side * 9, storeys * 18 + 12],
    });

    const art = [];

    for (let i = 1; i < Math.floor(length / 4); i++) {
      const x = (i * length) / Math.floor(length / 4);

      if (Math.abs(x - length / 2) > 3.4) art.push(rect(x - 0.25, 1, 0.5, span - 2));
    }
    pieces.push({
      art,
      body: rect(0, 0, length, span),
      color: '#434244',
      holes: [-1, 1].map((dir) =>
        rect((length - socket) / 2, span / 2 + centre - dir * station - thickness / 2, socket, thickness),
      ),
      name: side < 0 ? 'West slates' : 'East slates',
      position: [side * ((run + t * s) / 2 + 0.003), centre, deck + (rise + t * c) / 2 + 0.005],
      rotation: [0, side * Math.sin(angle / 2), 0, Math.cos(angle / 2)],
      spread: [side * 12, 0, storeys * 18 + 24],
    });
  }

  return { pieces, slots };
}

// Seat the two tapered cheeks on the gallery. Their upper tongues follow
// the awning normal, keeping the rain panel parallel to both bearing faces.
export function awning(v: Values, level: number, dx: number, depth: number, deckWidth: number) {
  const { eave, fit, height, stock: t } = v;
  const station = Math.round(deckWidth * 18) / 100;
  const projection = eave + t + 4.8;
  const key = eave + t / 2 + 1.05;
  const base = depth / 2;
  const floor = level * (height + t) + t;
  const pitch = 0.2;
  const angle = Math.atan(pitch);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const length = projection / c;
  const rise = 1.9;
  const tongue = 4;
  const slots: paper.Path[] = [];
  const holes: paper.Path[] = [];
  const pieces: Piece[] = [];
  const tip = projection - 1;
  const middle = projection / 2;
  const position = middle + 1;
  const z = rise + (projection - position) * pitch;
  const edge = `M-1 0L-1 ${-rise - (projection - 1) * pitch}L${-position + (tongue * c) / 2} ${-z - (tongue * s) / 2}l${-t * s} ${-t * c}l${-tongue * c} ${tongue * s}l${t * s} ${t * c}L${-tip} ${-rise - pitch}V0H${-key - 2}v${t}h4v-${t}`;

  for (const side of [-1, 1]) {
    const x = station * side;
    const body = contour(edge);

    slots.push(rect(x - (t + fit) / 2, base + key - (4 + fit) / 2, t + fit, 4 + fit));
    holes.push(
      rect(
        dx + x - (t + fit) / 2 - 0.008,
        (position - 1) / c - (tongue + fit) / 2 - 0.008,
        t + fit + 0.016,
        tongue + fit + 0.016,
      ),
    );
    pieces.push({
      art: [],
      body,
      color: '#ba8351',
      holes: [],
      name: `Awning support ${level + 1}.${side < 0 ? 1 : 2}`,
      position: [x, body.bounds.center.x - base, floor - body.bounds.center.y + 0.005],
      rotation: [0.5, 0.5, 0.5, 0.5],
      spread: [side * 9, -12, level * 18 + 5],
    });
  }

  const art = [];

  for (let i = 3; i < 2 * dx - 2; i += 5) {
    if (Math.abs(Math.abs(i - dx) - station) > t / 2 + 1) art.push(rect(i, 1, 0.42, length - 2));
  }
  pieces.push({
    art,
    body: rect(0, 0, dx * 2, length),
    color: '#514940',
    holes,
    name: `Gallery eave ${level + 1}`,
    position: [0, -base - position - (t * s) / 2, floor + z + (t * c) / 2 + 0.012],
    rotation: [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)],
    spread: [0, -20, level * 18 + 12],
  });

  // Only the two brackets need the full deck projection. Recess
  // the rest of the slab so it reads as a timber sill under the tiles.
  const rim = base + 2.3;
  const reach = base + projection;
  const pad = t / 2 + 2.5;
  let edgePath = `M${-dx} -${rim}H${dx}V${rim}`;

  for (const x of [station, -station]) edgePath += `H${x + pad}V${reach}H${x - pad}V${rim}`;

  const deck = contour(edgePath + `H${-dx}`);

  return { deck, pieces, slots };
}
