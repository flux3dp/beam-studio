import type paper from 'paper';

import type { Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

interface Piece {
  art: paper.Path[];
  body: paper.Path;
  color: string;
  holes: paper.Path[];
  name: string;
  position: [number, number, number];
  rotation: [number, number, number, number];
  spread: [number, number, number];
}

// Both edges must sit on the same 0.01 mm grid after centring a plate.
// Snap the half span as well as its origin before generating keys and slots.
const grid = (n: number) => Math.round(n * 100) / 100;

const span = ({ style, width }: Values) => {
  if (style === 4) return 2 * grid(width * 0.29);

  if (style === 5) return 2 * Math.max(18, grid(width * 0.225));

  return width;
};

const pediment = (v: Values) => {
  if (v.style === 5) return grid(Math.min(14, span(v) * 0.21));

  return 0;
};

const porchPitch = 0.23;

// Where the widened canopy projects beyond a single-storey gable, its
// back corner must clear the descending 0.24 / 0.32 main roof slope.
const porchDrop = (v: Values) => {
  const overhang = v.storeys === 1 ? Math.max(0, 3 - v.width * 0.03) : 0;

  return grid((v.eave + 4.5) * porchPitch + 0.3 + overhang * 0.75);
};

export const porticoHeight = (v: Values) =>
  v.style === 5
    ? v.storeys * (v.stock + v.height) + pediment(v)
    : v.height + v.stock + (v.style === 4 ? -porchDrop(v) : v.style === 7 ? 0 : -1);

// The entire screen sits ahead of the deepest eave. The horizontal shade
// runs back toward the wall beneath that eave, never into the wall itself.
export function portico(v: Values): { extension: number; pieces: Piece[]; slots: paper.Path[] } {
  const { depth, eave, fit, stock, style, width } = v;

  if (![4, 5, 7].includes(style)) return { extension: 0, pieces: [], slots: [] };

  const porch = style === 4;
  const arcade = style === 7;
  const center = porch ? grid(-0.18 * width) : 0;
  const w = span(v);
  const h = porticoHeight(v);
  const peak = pediment(v);
  const projection = eave + 5;
  const rear = -depth / 2 - projection;
  // A pitched tongue traverses a vertical post diagonally. Project
  // the full stock thickness and runout onto both mating pieces.
  const angle = porch ? Math.atan(porchPitch) : 0;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const relief = porch ? 0.01 : 0;
  const throat = (stock * (1 + s)) / c;
  const shadeDepth = (projection - 0.5 - stock * s - relief) / c;
  const y = rear - stock / 2;
  // The front roof falls toward the street. Keep the shade a quarter
  // millimetre below its lowest underside, allowing for rounded roof lengths.
  const pitch = style === 5 ? 0.35 : arcade && v.storeys === 1 ? 0.24 : 0;
  const drop = (eave * grid(depth * pitch)) / (depth / 2);
  const head = porch ? 0 : peak + Math.max(3, grid(drop + 0.25));
  const lintel = head + throat + (porch ? 2.3 : 3);
  const foot = h - stock;
  const opening = foot - lintel;
  const outer = porch ? Math.min(6, w * 0.16) : 6;
  const pier = arcade ? 4 : Math.min(4.5, w * 0.125);
  const middle = porch ? w * 0.225 : arcade ? (w - 12 - 2 * pier) / 3 : (w - 12 - 2 * pier) * 0.45;
  const side = (w - 2 * outer - 2 * pier - middle) / 2;
  const bays = [side, middle, side];
  const spring = arcade ? Math.min(middle * 0.41, opening * 0.42) : 0;
  const art: paper.Path[] = [];
  const holes: paper.Path[] = porch
    ? []
    : [3, w - 8].map((x) => rect(x - fit / 2, head - fit / 2, 5 + fit, throat + fit));
  const slots = [-1, 1].map((sign) =>
    rect(center + sign * (w / 2 - 3) - 3 - fit / 2, y - (stock + fit) / 2, 6 + fit, stock + fit),
  );

  // The full outer piers extend into the base. The inner columns bear on its
  // upper face. Leave the entrance open to the ground between them.
  let edge = 'M0 ' + h + 'H6';
  let left = outer;

  for (const [i, bay] of bays.entries()) {
    const right = left + bay;
    const mid = left + bay / 2;
    const radius = bay / 2;
    const last = i === bays.length - 1;

    if (porch) {
      // Two pierced side bays share a solid rail panel. Keep the six-mm
      // feet full-sized even where the posts narrow to fit a compact facade.
      const step = Math.min(0.9, pier * 0.17);
      const plinth = foot - Math.min(7, opening * 0.29);
      const cap = lintel + 1.6;
      const arch = `L${left - step} ${cap}H${left}V${lintel}H${right}V${cap}H${right + step}`;

      if (i === 1) {
        edge += `V${foot}H${left}V${plinth}${arch}L${right} ${plinth}V${foot}H${w - 6}V${h}H${w}`;
      } else {
        const rail = foot - Math.min(9, opening * 0.4);
        const bars = Math.max(2, Math.round(bay / 1.85));
        const pitch = bay / bars;

        holes.push(contour(`M${left} ${rail}${arch}L${right} ${rail}`));

        // Pierce balusters only when both rails and posts keep a full
        // two millimetres of wood. Small models retain the engraved rail.
        const lights = Math.floor((bay + 2.1) / 4.4);

        if (lights >= 3 && foot - rail >= 6.6) {
          const width = (bay - 2.1 * (lights - 1)) / lights;

          for (let k = 0; k < lights; k++) {
            holes.push(rect(left + k * (width + 2.1), rail + 2.2, width, foot - rail - 4.4));
          }
          art.push(rect(left, rail + 0.75, bay, 0.6), rect(left, foot - 1.45, bay, 0.6));
        } else {
          art.push(rect(left, rail + 0.5, bay, 0.55), rect(left, foot - 1.65, bay, 0.55));
          for (let j = 0; j < bars; j++) {
            art.push(rect(left + (j + 0.23) * pitch, rail + 1.4, pitch * 0.54, foot - rail - 3.4));
          }
        }
      }

      left = right + pier;
      continue;
    }

    if (arcade) {
      const start = lintel + spring;
      const crown = (rx: number, ry: number) =>
        `c0 ${-0.5523 * ry} ${rx * 0.4477} ${-ry} ${rx} ${-ry}s${rx} ${ry * 0.4477} ${rx} ${ry}`;

      edge += `V${start}${crown(radius, spring)}`;

      // Separate voussoirs follow the curve without bridging the opening,
      // even where a wide facade needs a shallow segmental arch.
      const point = (angle: number, offset: number) =>
        `${mid - Math.cos(angle) * (radius + offset)} ${start - Math.sin(angle) * (spring + offset)}`;
      const step = Math.PI / 10;

      for (let stone = 0; stone < 10; stone++) {
        const a = (stone + 0.08) * step;
        const b = (stone + 0.92) * step;

        art.push(contour(`M${point(a, 0.65)}L${point(a, 1.35)}L${point(b, 1.35)}L${point(b, 0.65)}`));
      }
      art.push(contour(`M${mid - 1.3} ${lintel - 2.6}h2.6l-0.35 1h-1.9`));
    } else {
      // Step the opening around a capital and plinth. A wider base anchors the porch.
      const step = 0.8;
      const base = foot - Math.min(3, opening * 0.24);
      const cap = lintel + 2;

      const taper = 0.25;

      edge += `V${base}h-${step - taper}L${left - step} ${cap}H${left}V${lintel}H${right}V${cap}h${step}L${right + step - taper} ${base}H${right}`;
    }

    edge += last ? `V${h}H${w}` : `V${foot}h${pier}`;
    left = right + pier;
  }
  // Locate the roof by a pair of vertical post extensions. The space
  // between them stays open under the uninterrupted pitched canopy.
  edge += porch ? `V${throat}h-3V0h-5V${throat}H8V0H3V${throat}H0` : peak ? `V${peak}L${w / 2} 0L0 ${peak}` : 'V0H0';

  if (peak) {
    art.push(
      contour(`M1 ${peak + 0.35}L${w / 2} 1L${w - 1} ${peak + 0.35}V${peak + 1.1}L${w / 2} 1.75L1 ${peak + 1.1}`),
    );

    art.push(rect(6, peak - 0.35, w - 12, 0.55));
  }

  if (!porch) art.push(rect(0.6, peak + 1.65, w - 1.2, 0.7));

  if (!arcade) art.push(rect(0.6, lintel - 1.7, w - 1.2, 0.75));

  const columns = [0, w - outer, outer + side, w - outer - side - pier];

  for (const x of columns) {
    const size = x === 0 || x === w - outer ? outer : pier;
    const cap = lintel + spring + 0.6;
    const base = foot - Math.min(porch ? 6 : 3, opening * 0.24);

    art.push(rect(x + 0.4, cap, size - 0.8, 0.65), rect(x + 0.4, base + 0.35, size - 0.8, 0.65));

    if (porch) {
      // Two courses on the broad plinth distinguish it from the tapered timber post.
      art.push(rect(x + 0.4, foot - 1.1, size - 0.8, 0.55));
    }

    if (!arcade && size > 3.9) {
      const inset = porch ? 1 : 1.05;

      for (const u of [x + inset, x + size - inset - 0.4]) art.push(rect(u, lintel + 2.3, 0.4, base - lintel - 2.6));
    }
  }

  const wing = porch ? 3 : 0;
  const wide = w + 2 * wing;
  const rearRun = projection - 0.5 + (stock * (1 - s)) / 2;
  const frontRun = 4 + (stock * (1 + s)) / 2;
  const length = porch ? (rearRun + frontRun) / c : shadeDepth;
  const shift = porch ? (rearRun - frontRun) / 2 : shadeDepth / 2;
  const shade = porch
    ? rect(0, 0, wide, length)
    : contour(`M0 0H${w}V${shadeDepth}h-3v${stock}h-5v-${stock}H8v${stock}H3v-${stock}H0`);
  const sockets = porch
    ? [3, w - 8].map((x) =>
        rect(
          x + wing - fit / 2 - relief,
          rearRun / c - (throat + fit) / 2 - relief,
          5 + fit + 2 * relief,
          throat + fit + 2 * relief,
        ),
      )
    : [];
  const stripes = [rect(1, 1, wide - 2, 0.7), rect(1, length - 1.7, wide - 2, 0.7)];

  if (porch) {
    for (let x = wide / 2; x < wide - 2; x += 5) {
      for (const u of x === wide / 2 ? [x] : [x, wide - x]) {
        const rib = rect(u - 0.25, 2, 0.5, length - 4);

        if (!sockets.some((slot) => slot.bounds.expand(1).intersects(rib.bounds))) stripes.push(rib);
      }
    }
  }

  if (arcade) {
    for (let x = 2; x < w - 1; x += 3) stripes.push(rect(x, 2, 0.55, shadeDepth - 4));
  }

  return {
    extension: projection + stock,
    pieces: [
      {
        art,
        body: contour(edge),
        color: porch ? '#fff1d8' : '#f6dfb7',
        holes,
        name: porch ? 'Porch posts' : arcade ? 'Arcade' : 'Pediment and columns',
        position: [center, y, h / 2],
        rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
        spread: [0, -24, 0],
      },
      {
        art: stripes,
        body: shade,
        color: porch ? '#786455' : arcade ? '#bd613f' : '#dfc094',
        holes: sockets,
        name: 'Canopy',
        position: [center, y + shift, h - head - throat / 2 + shift * Math.tan(angle) + relief],
        rotation: [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)],
        spread: [0, -12, 12],
      },
    ],
    slots,
  };
}
