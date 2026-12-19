import paper from 'paper';

import { circle } from '../../../../dialogs/RecipeGenerator/builders/geometry';
import type { RecipePart } from '../../../../dialogs/RecipeGenerator/types';
import { part } from '../../parts';
import type { Builder } from '../../types';
import { contour, gap, plan, rect } from '../../Workshop/geometry';

import { check, roof, snap } from './catalog';
import { eaves } from './eaves';
import type { Elevation } from './elevation';
import { heritage } from './heritage';
import { joints } from './joints';
import { parapet } from './parapet';
import { portico } from './portico';
import { streetscape } from './streetscape';
import { tiles } from './tiles';

const finishes = [
  ['#f6dcae', '#34545a'],
  ['#f7e7cb', '#984934'],
  ['#dfac70', '#484b4a'],
  ['#fff6e7', '#c4b9a4'],
  ['#a5b49b', '#55575b'],
  ['#fae7c5', '#34485b'],
  ['#ce8263', '#4c4541'],
  ['#fff0d5', '#c56c45'],
];

interface Panel {
  body: paper.Path;
  detail: paper.Path[];
}

// Keep the grain direction of every wall. Tall façades and shallow canopies
// share one sheet, even when a porch or stepped gable changes the row height.
function pack(panels: Panel[], width: number) {
  // Assembly Lab samples contours on a 0.001 mm grid. Align origins so a
  // different sheet width cannot change a panel's sampled height by a tick.
  const extent = (mm: number) => Math.ceil(mm * 1000 - 1e-6) / 1000;
  const measured = panels.map((panel) => ({
    h: extent(panel.body.bounds.height),
    panel,
    w: extent(panel.body.bounds.width),
  }));
  const layout = (order: typeof measured) => {
    const placed: Array<{ bottom: number; panel: Panel; right: number; x: number; y: number }> = [];

    for (const { h, panel, w } of order) {
      let x = 0;
      let y = Infinity;

      for (const left of [0, ...placed.map((p) => p.right + gap)]) {
        if (left > 0 && left + w > width + 0.00001) continue;

        const column = placed
          .filter((p) => p.x < left + w + gap - 0.00001 && left < p.right + gap - 0.00001)
          .sort((a, b) => a.y - b.y);
        let top = 0;

        for (const other of column) {
          if (top + h + gap <= other.y + 0.00001) break;

          top = Math.max(top, other.bottom + gap);
        }

        if (top < y || (top === y && left < x)) {
          x = left;
          y = top;
        }
      }
      placed.push({ bottom: y + h, panel, right: x + w, x, y });
    }

    return { height: Math.max(...placed.map((p) => p.bottom)), placed };
  };
  const best = [
    layout([...measured].sort((a, b) => b.h - a.h || b.w - a.w)),
    layout([...measured].sort((a, b) => b.w - a.w || b.h - a.h)),
    layout([...measured].sort((a, b) => b.w * b.h - a.w * a.h)),
    layout(measured),
  ].sort((a, b) => a.height - b.height)[0];

  for (const {
    panel: { body, detail },
    x,
    y,
  } of best.placed) {
    const delta = new paper.Point(x - body.bounds.left, y - body.bounds.top);

    for (const path of [body, ...detail]) path.translate(delta);
  }
}

const half = Math.SQRT1_2;
const sideRotation = (sign: number): RecipePart['rotation'] => [0.5, sign * 0.5, sign * 0.5, 0.5];
const endRotation = (sign: number): RecipePart['rotation'] => (sign === 1 ? [0, half, half, 0] : [half, 0, 0, half]);

export const build: Builder = ({ values, workarea }) => {
  if (check(values)) return null;

  const { depth, diameter, eave, fit, height: h, lighting, stock: t, storeys, style, width } = values;
  const [wallColor, roofColor] = finishes[style];
  const panels: Panel[] = [];
  const openings: paper.Path[] = [];
  const art: paper.Path[] = [];
  const parts: RecipePart[] = [];
  const { acrossStreet, crown, pitch, ridge, rise, slopes, step, topDepth, topWidth } = roof(values);
  const joint = joints(t, fit, h);
  const entrance = portico(values);
  const attic = parapet(values, topWidth, topDepth);
  let startHole = 0;
  let startArt = 0;

  function add(body: paper.Path, pose: RecipePart, color: string) {
    panels.push({ body, detail: [...openings.slice(startHole), ...art.slice(startArt)] });
    startArt = art.length;
    for (; startHole < openings.length; startHole++) pose.cuts.push(startHole);
    parts.push({ ...pose, color });
  }

  for (let i = 0; i < storeys; i++) {
    const w = snap(width * (1 - step * i));
    const d = snap(depth * (1 - step * i));
    const floor = i * (t + h);
    const top = i === storeys - 1;
    const lip = i ? (style === 0 ? eave : style === 3 ? 2.5 : 2.3) : 3;
    const deckW = i ? snap(width * (1 - step * (i - 1))) : w;
    const deckD = i ? snap(depth * (1 - step * (i - 1))) : d;
    const extension = i ? 0 : entrance.extension;
    const overhang = i && style === 2 ? eave - lip : i && style === 3 ? eave : extension;

    if (lighting) openings.push(circle(0, 0, diameter / 2));

    openings.push(...joint.feet(0, 0, w, d));

    if (!i) {
      for (const slot of entrance.slots) {
        slot.scale(1, -1, new paper.Point(0, 0));
        openings.push(slot);
      }
    } else if (acrossStreet) {
      for (const slot of joint.cap(0, 0, deckD, deckW)) {
        slot.rotate(90, new paper.Point(0, 0));
        openings.push(slot);
      }
    } else {
      openings.push(...joint.cap(0, 0, deckW, deckD));
    }

    const dx = deckW / 2 + lip;
    const dy = deckD / 2 + lip;
    const arc = Math.max(0, lip - 2.3) * 2;
    const plate =
      i && style === 0
        ? contour(
            `M-${dx} -${dy} Q0 ${-dy + arc} ${dx} -${dy} Q${dx - arc} 0 ${dx} ${dy} Q0 ${dy - arc} -${dx} ${dy} Q${-dx + arc} 0 -${dx} -${dy}`,
          )
        : rect(-dx, -dy, 2 * dx, 2 * dy + overhang);

    add(
      plate,
      part(i ? `Deck ${i + 1}` : 'Base', [], t, [0, overhang ? -overhang / 2 : 0, floor + t / 2]),
      i && [0, 2].includes(style) ? roofColor : i && style === 6 ? '#d29676' : wallColor,
    );

    parts.at(-1)!.interior = [w / 2 - t, d / 2 - t, overhang / 2];

    // Orient the structural gables independently of the entrance. The Kyoto,
    // Georgian and arcade houses run their ridge parallel to the street.
    for (const side of [false, true]) {
      for (const sign of [-1, 1]) {
        const end = side === acrossStreet;
        const span = (side ? d : w) - (end ? 0 : 2 * t);
        const peak = top && end ? rise : 0;
        const stepped = top && !side && sign < 0 ? crown : 0;
        const localRidge = top && end ? -sign * ridge : 0;
        const face = side ? (sign < 0 ? 'left' : 'right') : sign < 0 ? 'front' : 'back';
        const wall: Elevation = {
          art,
          face,
          h,
          level: i,
          openings,
          peak,
          style,
          w: span - (end ? 2 * t : 0),
          x: end ? t : 0,
          y: 0,
        };

        if (style < 4) heritage(wall, width - 2 * t);
        else streetscape(wall, values, stepped, localRidge);

        if (stepped) {
          for (const dir of [-1, 1]) {
            openings.push(rect(w / 2 + dir * joint.edgeKey(w) - (5 + fit) / 2, -t - fit / 2, 5 + fit, t + fit));
          }
        }

        const body = joint.wall(0, 0, span, end, peak, localRidge, stepped);
        const z = floor + Math.round(body.bounds.height * 1000) / 2000;
        const position: RecipePart['position'] = side ? [(sign * (w - t)) / 2, 0, z] : [0, (sign * (d - t)) / 2, z];

        add(
          body,
          part(
            `${face[0].toUpperCase() + face.slice(1)} ${i + 1}`,
            [],
            t,
            position,
            side ? sideRotation(sign) : endRotation(sign),
          ),
          wallColor,
        );
      }
    }
  }

  // Centre each pair of mortises on the corresponding gable keys.
  const terrace = style === 3 ? eave : 0;
  const lip = style === 3 ? 2.5 : eave;

  for (const [i, slope] of slopes.entries()) {
    const { angle, length: span, x, z } = slope;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const roofDepth = topDepth + 2 * eave;
    // At the change of pitch the steep panel's outer corner projects
    // over the garage. Leave the garage panel clear of that corner.
    const trim = i === 2 ? t * Math.sin(slopes[1].angle - angle) + 0.02 : 0;
    const length = snap(span - trim + (i === 1 ? 0 : eave / c));
    const start = i === 0 ? span - length : trim;
    const center = start + length / 2;
    const pose: RecipePart['position'] = [
      x + center * c + (t * s) / 2,
      0,
      storeys * (h + t) + z - center * s + (t * c) / 2 + 0.002,
    ];

    openings.push(...joint.sockets(span / 2 - start, roofDepth / 2, topDepth, 0.008));
    tiles(art, style, i ? 1 : -1, length, roofDepth, eave + t + 1, 0);
    add(
      rect(0, 0, length, roofDepth),
      part(['Left roof', 'Right roof', 'Garage roof'][i], [], t, pose, [
        0,
        Math.sin(angle / 2),
        0,
        Math.cos(angle / 2),
      ]),
      roofColor,
    );
  }

  const trims: Array<ReturnType<typeof eaves>> = [];

  for (const sign of slopes.length ? [] : rise ? [-1, 1] : [0]) {
    const angle = pitch(sign);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const run = sign ? topWidth / 2 - sign * ridge + eave : topWidth + 2 * lip + terrace;
    const length = snap(run / c);
    const roofDepth = topDepth + lip * (crown ? 1 : 2);
    const offset = sign ? ridge + (sign * (length * c + t * s)) / 2 : -terrace / 2;
    const relief = rise ? 0.002 : 0;
    const roofZ = relief + storeys * (h + t) + rise + (t * c - length * s) / 2;
    const sweep = style === 0 ? eave * 0.62 : 0;
    const key = joint.edgeKey(topWidth);
    let body = rect(0, 0, length, roofDepth);

    if (sign) {
      const projection = (key - sign * ridge) / c;

      openings.push(...joint.sockets(sign < 0 ? length - projection : projection, roofDepth / 2, topDepth, 4 * relief));
    } else if (crown) {
      // The roof stops BEHIND the stepped façade. Two tongues slide through
      // the front wall, with the rear slotted over the back wall's tenons.
      const shoulder = roofDepth - t;
      let edge = `M0 0H${length}V${shoulder}`;

      for (const dir of [1, -1]) {
        const x = length / 2 + dir * key;

        openings.push(rect(x - (5 + fit) / 2, eave - fit / 2, 5 + fit, t + fit));
        edge += `H${x + 2.5}v${t}h-5v${-t}`;
      }
      body = contour(edge + 'H0');
    } else {
      openings.push(...attic.slots);
      openings.push(...joint.cap((length + terrace) / 2, roofDepth / 2, topWidth, topDepth));
    }

    if (sweep) {
      const trim = eaves(values, sign, angle, length, roofDepth, sweep, offset, roofZ);

      openings.push(...trim.slots);
      trims.push(trim);

      const start = sign < 0 ? length : 0;
      const taper = eave - 1.3;

      body = contour(
        `M${start} ${taper}l${sign * length} ${-taper}q${-sign * sweep * 2} ${roofDepth / 2} 0 ${roofDepth}l${-sign * length} ${-taper}`,
      );
    }

    tiles(art, style, sign, length, roofDepth, eave + t + 1, sweep, sweep ? t + 2.5 : 0);

    const name = sign
      ? acrossStreet
        ? sign < 0
          ? 'Front roof'
          : 'Back roof'
        : sign < 0
          ? 'Left roof'
          : 'Right roof'
      : 'Roof';
    // A +90° plan rotation maps the transverse kit onto the street elevation.
    const q = sign * Math.sin(angle / 2);
    const u = Math.cos(angle / 2);

    add(
      body,
      part(
        name,
        [],
        t,
        acrossStreet ? [0, offset, roofZ] : [offset, crown ? eave / 2 : 0, roofZ],
        acrossStreet ? [-q * half, q * half, u * half, u * half] : [0, q, 0, u],
      ),
      roofColor,
    );
  }
  for (const trim of trims) {
    art.push(...trim.art);
    add(trim.body, trim.pose, roofColor);
  }
  for (const piece of [...entrance.pieces, ...attic.pieces]) {
    art.push(...piece.art);
    openings.push(...piece.holes);
    add(piece.body, { ...part(piece.name, [], t, piece.position, piece.rotation), spread: piece.spread }, piece.color);
  }
  parts.forEach((piece, i) => {
    piece.cuts.push(openings.length + i);

    if (!piece.interior) piece.interior = true;

    if (piece.spread) return;

    const [x, y] = piece.position;
    const level = Math.floor(i / 5);
    const lift = level === storeys ? 2 * storeys : 2 * level + Number(i % 5 !== 0);

    piece.spread = [Math.sign(x) * 9, i % 5 === 0 && level < storeys ? 0 : Math.sign(y) * 9, lift * 9];
  });
  pack(panels, workarea?.width ?? 300);

  return {
    ...plan(
      panels.map((p) => p.body),
      openings,
      art,
    ),
    parts,
    viewDirection: [4, 5, 7].includes(style)
      ? [style === 5 ? 0.135 : style === 7 ? 0.105 : 0.21, -1, 0.19]
      : [style === 3 ? 0.32 : 0.24, -1, style === 3 ? 0.16 : 0.19],
  };
};
