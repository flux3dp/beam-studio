import paper from 'paper';

import { circle } from '../../../../dialogs/RecipeGenerator/builders/geometry';
import { part } from '../../parts';
import type { Builder } from '../../types';
import { contour, gap, plan, rect } from '../../Workshop/geometry';

import { check, roof, snap } from './catalog';
import { joints } from './joints';

const finishes = [
  ['#eed7ac', '#27575d'],
  ['#f6d8a8', '#ac5036'],
  ['#dba36a', '#433e3b'],
  ['#f5e8cf', '#709ba5'],
];

export const build: Builder = ({ values }) => {
  if (check(values)) return null;

  const { depth, diameter, eave, fit, height: h, lighting, stock: t, storeys, style, width } = values;
  const [wallColor, roofColor] = finishes[style];
  const bodies: paper.Path[] = [];
  const openings: paper.Path[] = [];
  const art: paper.Path[] = [];
  const parts: Array<ReturnType<typeof part>> = [];
  const { angle, rise, step, topWidth } = roof(values);
  const joint = joints(t, fit, h);
  const stride = h + 2 * t + gap;
  const deckY = storeys * stride + rise;
  let deckX = 0;
  let firstHole = 0;

  // Keep each storey's walls together. The final row holds the base, decks and roof.
  function add(body: paper.Path, pose: ReturnType<typeof part>, color: string) {
    bodies.push(body);
    for (; firstHole < openings.length; firstHole++) pose.cuts.push(firstHole);
    parts.push({ ...pose, color });
  }

  function facade(x: number, y: number, w: number, door: boolean) {
    const mid = x + w / 2;
    const rail = (left: number, top: number, length: number, size = 0.8) => art.push(rect(left, top, length, size));

    if (style === 0) {
      // A round moon gate with a low threshold. Upper floors have twin lantern windows.
      const r = Math.min(w * 0.158, h * 0.3);

      if (door) openings.push(circle(mid, y + h - 2 - r, r));

      for (const sign of [-1, 1]) {
        const cx = mid + sign * w * 0.31;
        const size = w * 0.14;

        openings.push(rect(cx - size / 2, y + h * 0.28, size, h * 0.4, Math.min(size * 0.4, h * 0.14)));
        rail(cx - size * 0.7, y + h * 0.72, size * 1.4);
        art.push(rect(mid + sign * w * 0.45 - 0.5, y + h * 0.2, 1, h * 0.74));
      }
      rail(x + 1, y + h * 0.13, w - 2, 1.2);

      if (!door) {
        // Traditional lattice medallion, kept as one continuous engraved ribbon.
        const radius = Math.min(w * 0.16, h * 0.22);
        const cy = y + h * 0.5;

        art.push(
          contour(
            `M${mid} ${cy - radius}l${radius} ${radius}l-${radius} ${radius}l-${radius} -${radius}l${radius - 0.8} -${radius - 0.8}v1.4L${mid - radius + 1.4} ${cy}L${mid} ${cy + radius - 1.4}L${mid + radius - 1.4} ${cy}L${mid} ${cy - radius + 1.4}`,
          ),
        );
        art.push(circle(mid, cy, radius * 0.23));
      }
    } else if (style === 1) {
      for (const sign of [-1, 1]) {
        const cx = mid + sign * w * 0.29;

        openings.push(rect(cx - w * 0.09, y + h * 0.29, w * 0.18, h * 0.31, 0.6));
        for (const u of [0.145, 0.44]) art.push(rect(mid + sign * w * u - 0.45, y + h * 0.16, 0.9, h * 0.8));

        const a = mid + sign * w * 0.18;
        const b = mid + sign * w * 0.4;

        art.push(contour(`M${a} ${y + h * 0.93}L${b} ${y + h * 0.72}v1L${a} ${y + h * 0.93 + 1}`));
      }
      rail(x + 1, y + h * 0.09, w - 2, 1.2);

      if (door) openings.push(rect(mid - w * 0.1, y + h * 0.35, w * 0.2, h * 0.65 - 2, 2));
    } else if (style === 2) {
      const bays = Math.floor(w / 5);
      const pitch = (w - 4) / bays;

      for (let i = 0; i < bays; i++) {
        const left = x + 2 + i * pitch;
        const entry = door && i < 2;

        openings.push(rect(left, y + h * 0.2, pitch - 2, h * (entry ? 0.72 : 0.54)));
        art.push(rect(left + pitch - 1.35, y + 2, 0.7, h - 4));
      }
    } else {
      openings.push(rect(x + w * 0.11, y + h * 0.17, w * 0.78, h * 0.23, h * 0.06));
      rail(x + w * 0.08, y + h * 0.44, w * 0.84);

      if (door) openings.push(rect(x + w * 0.64, y + h * 0.52, w * 0.22, h * 0.48 - 2));

      openings.push(circle(x + w * 0.23, y + h * 0.7, Math.min(w * 0.1, h * 0.16)));
    }
  }

  const a = Math.SQRT1_2;

  for (let i = 0; i < storeys; i++) {
    const w = snap(width * (1 - step * i));
    const d = snap(depth * (1 - step * i));
    const side = d - 2 * t;
    const floor = i * (t + h);
    const peak = i === storeys - 1 ? rise : 0;
    const y = i * stride + t + peak;
    const wallZ = (body: paper.Path) => floor + body.bounds.height / 2;
    const lip = i ? eave : 3;
    const deckW = i ? snap(width * (1 - step * (i - 1))) : w;
    const deckD = i ? snap(depth * (1 - step * (i - 1))) : d;

    const cx = deckX + lip + deckW / 2;
    const cy = deckY + lip + deckD / 2;

    if (lighting) openings.push(circle(cx, cy, diameter / 2));

    openings.push(...joint.feet(cx, cy, w, d));

    if (i) openings.push(...joint.cap(cx, cy, deckW, deckD));

    add(
      rect(deckX, deckY, deckW + 2 * lip, deckD + 2 * lip, style === 3 ? 2 * lip : 0),
      part(i ? `Deck ${i + 1}` : 'Base', [], t, [0, 0, floor + t / 2]),
      i ? roofColor : wallColor,
    );
    deckX += deckW + 2 * lip + gap;

    for (const j of [0, 1]) {
      const x = j * (w + gap);
      const edge = y;

      facade(x + t, edge, w - 2 * t, !i && !j);

      if (peak) {
        openings.push(circle(x + w / 2, edge - peak * 0.35, peak * 0.16));

        if (style === 1) {
          for (const sign of [-1, 1]) {
            const center = x + w / 2;

            art.push(
              contour(
                `M${center + sign * w * 0.12} ${edge - peak * 0.62}l${sign * w * 0.26} ${peak * 0.58}h${-sign * 1.5}L${center + sign * w * 0.12} ${edge - peak * 0.62 + 1.5}`,
              ),
            );
          }
        }
      }

      const body = joint.wall(x, edge, w, true, peak);

      add(
        body,
        part(
          `${j ? 'Back' : 'Front'} ${i + 1}`,
          [],
          t,
          [0, ((j ? 1 : -1) * (d - t)) / 2, wallZ(body)],
          j ? [0, a, a, 0] : [a, 0, 0, a],
        ),
        wallColor,
      );
    }
    for (const j of [0, 1]) {
      const x = 2 * (w + gap) + j * (d + gap) + t;
      const body = joint.wall(x, y, side, false, 0);

      facade(x, y, side, false);
      add(
        body,
        part(
          `${j ? 'Right' : 'Left'} ${i + 1}`,
          [],
          t,
          [((j ? 1 : -1) * (w - t)) / 2, 0, wallZ(body)],
          j ? [0.5, 0.5, 0.5, 0.5] : [0.5, -0.5, -0.5, 0.5],
        ),
        wallColor,
      );
    }
  }

  // Place the underside against both gable slopes, accounting for the normal offset of half a sheet.
  const roofDepth = snap(depth * (1 - step * (storeys - 1))) + 2 * eave;
  // Cantilever the villa toward its terrace. The sockets stay centred over the walls.
  const terrace = style === 3 ? eave : 0;
  const length = snap((topWidth + terrace + eave * 2) / (rise ? 2 * Math.cos(angle) : 1));
  const offset = (length * Math.cos(angle) + t * Math.sin(angle)) / 2;
  // Allow two microns for projection to the 0.001 mm contour grid.
  // Angled seats otherwise round into a spurious overlap in Assembly Lab.
  const relief = rise ? 0.002 : 0;
  const roofZ = relief + storeys * (h + t) + rise + (t * Math.cos(angle) - length * Math.sin(angle)) / 2;

  for (const sign of rise ? [-1, 1] : [0]) {
    const roofCenter = deckY + roofDepth / 2;
    const topDepth = roofDepth - 2 * eave;
    const margin = eave + t + 1;
    const clear = roofDepth - 2 * margin;

    if (sign) {
      const key = joint.edgeKey(topWidth) / Math.cos(angle);

      openings.push(...joint.sockets(deckX + (sign < 0 ? length - key : key), roofCenter, topDepth, 4 * relief));
    } else {
      openings.push(...joint.cap(deckX + (length - terrace) / 2, roofCenter, topWidth, topDepth));
    }

    let panel = rect(deckX, deckY, length, roofDepth, style === 3 ? 2 * eave : 0);
    const sweep = style === 0 ? eave * 0.6 : 0;

    if (sweep) {
      // Sweep the eave inward at midspan, leaving its corners extended.
      const ridge = deckX + (sign < 0 ? length : 0);

      panel = contour(
        `M${ridge} ${deckY}h${sign * length}q${-sign * sweep * 2} ${roofDepth / 2} 0 ${roofDepth}h${-sign * length}`,
      );
    }

    if (style === 1) {
      // Stagger the exposed lower edges of the shingles. Mirror the two slopes.
      const rows = Math.floor(length / 5);
      const run = length / rows;

      for (let row = 0; row < rows; row++) {
        const x = deckX + (sign < 0 ? length - 3 - row * run : row * run + 3);
        const start = deckY + margin + (row % 2) * 3;
        const scallops = Math.floor((clear - (row % 2) * 3) / 6);
        const curve = (dir: number) => `q${-sign * 3} ${dir * 3} 0 ${dir * 6}`.repeat(scallops);

        art.push(contour(`M${x} ${start}${curve(1)}h${sign * 0.6}${curve(-1)}`));
      }
    } else if (style === 0 || style === 2) {
      for (let s = margin; s < roofDepth - margin - 0.55; s += 4) {
        art.push(rect(deckX + 1 + (sign < 0 ? sweep : 0), deckY + s, length - 2 - sweep, 0.55));
      }
    } else {
      for (let s = eave; s < length - eave; s += 5) art.push(rect(deckX + s, deckY + margin, 0.55, clear));
    }

    add(
      panel,
      part(
        sign ? (sign < 0 ? 'Left roof' : 'Right roof') : 'Roof',
        [],
        t,
        [sign * offset + terrace / 2, 0, roofZ],
        [0, sign * Math.sin(angle / 2), 0, Math.cos(angle / 2)],
      ),
      roofColor,
    );
    deckX += length + gap;
  }
  // Separate each deck, its four walls and the roof in their original assembly order.
  parts.forEach((piece, i) => {
    const [x, y] = piece.position;
    const level = Math.floor(i / 5);
    const lift = level === storeys ? 2 * storeys : 2 * level + Number(i % 5 !== 0);

    piece.cuts.push(openings.length + i);
    piece.spread = [Math.sign(x) * 9, Math.sign(y) * 9, lift * 9];
  });

  // Remove the unused top margin of the first row.
  const top = Math.min(...bodies.map((body) => body.bounds.top));

  for (const path of [...bodies, ...openings, ...art]) path.translate(new paper.Point(0, -top));

  return { ...plan(bodies, openings, art), parts };
};
