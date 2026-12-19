import paper from 'paper';

import { circle } from '../../../../dialogs/RecipeGenerator/builders/geometry';
import type { RecipePart } from '../../../../dialogs/RecipeGenerator/types';
import { part } from '../../parts';
import type { Builder } from '../../types';
import { contour, plan, rect } from '../../Workshop/geometry';
import { pack, type Panel } from '../pack';

import { bladeCenters, canalAttic, crest, gallery, awning as rainRoof, stacks, sunshade, threshold } from './accents';
import { check, hipRoof, roof, snap } from './catalog';
import { eaves } from './eaves';
import type { Elevation } from './elevation';
import { entry } from './entry';
import { heritage } from './heritage';
import { hipPanel } from './hip';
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
  const hip = hipRoof(values);
  const joint = joints(t, fit, h);
  const entrance = portico(values);
  const stepKit = threshold(values, entrance.extension);
  const accents = [stepKit.piece];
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
    const balcony = i > 0 && [0, 2].includes(style);
    const awning = balcony && style === 2 ? eave - lip : 0;
    const overhang = balcony ? t + 4.8 + awning : i && style === 3 ? eave : extension;

    if (lighting) openings.push(circle(0, 0, diameter / 2));

    openings.push(...joint.feet(0, 0, w, d));

    if (!i) {
      openings.push(stepKit.slot);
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

    let sill: paper.Path | undefined;

    if (balcony && style === 2) {
      const kit = rainRoof(values, i, dx, deckD, deckW);

      sill = kit.deck;

      openings.push(...kit.slots);
      accents.push(...kit.pieces);
    } else if (balcony) {
      const kit = gallery(values, i, dx, dy + awning, deckW);

      openings.push(...kit.slots);
      accents.push(kit.piece);
    }

    const arc = Math.max(0, lip - 2.3) * 2;
    const apron =
      style === 3 && i
        ? contour(`M${-dx} ${-dy}H${dx}V${dy + overhang}H${deckW * 0.09}v-${overhang * 0.74}H${-dx}`)
        : null;
    const plate = !i
      ? stepKit.plate(dx, dy)
      : style === 0
        ? contour(
            `M-${dx} -${dy} Q0 ${-dy + arc} ${dx} -${dy} Q${dx - arc} 0 ${dx} ${dy}v${overhang}H${-dx}v${-overhang} Q${-dx + arc} 0 -${dx} -${dy}`,
          )
        : (sill ?? apron ?? rect(-dx, -dy, 2 * dx, 2 * dy + overhang));

    add(
      plate,
      part(i ? `Deck ${i + 1}` : 'Base', [], t, [0, -(overhang + (i ? 0 : stepKit.nose)) / 2, floor + t / 2]),
      i && style === 0 ? roofColor : i && style === 6 ? '#efc599' : i && style === 2 ? '#bc8655' : wallColor,
    );

    parts.at(-1)!.interior = [w / 2 - t, d / 2 - t, (overhang + (i ? 0 : stepKit.nose)) / 2];

    // Orient the structural gables independently of the entrance. The Kyoto,
    // Georgian and arcade houses run their ridge parallel to the street.
    for (const side of [false, true]) {
      for (const sign of [-1, 1]) {
        const end = side === acrossStreet;
        const span = (side ? d : w) - (end ? 0 : 2 * t);
        const peak = top && end && !hip ? rise : 0;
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

        if (style === 3 && i > 0 && face === 'front') {
          const fins = sunshade(values, i, w, d);

          openings.push(...fins.slots);
          accents.push(...fins.pieces);
          heritage(wall, width - 2 * t, true);
        } else if (style < 4) {
          heritage(wall, width - 2 * t);
        } else {
          streetscape(wall, values, stepped, localRidge);
        }

        if (stepped) {
          for (const dir of [-1, 1]) {
            openings.push(rect(w / 2 + dir * joint.edgeKey(w) - (5 + fit) / 2, -t - fit / 2, 5 + fit, t + fit));
          }
        }

        const body = joint.wall(0, 0, span, end, peak, localRidge, stepped, hip && top ? t / Math.cos(pitch(1)) : 0);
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

        const engravingColor = ['#753d20', '#57321d', '#64361f', '#975127', '#504535', '#304257', '#fff0ca', '#955e35'][
          style
        ];

        parts.at(-1)!.engravingColor = style === 3 && i > 0 && face === 'front' ? '#40332c' : engravingColor;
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
    const length = hip ? run / c : snap(run / c);
    const roofDepth = topDepth + lip * (crown ? 1 : 2);
    // Leave two microns per face at the hip ridge so contour serialization
    // cannot round two meeting arrises into an overlapping pair.
    const ridgeGap = hip ? 0.002 : 0;
    const offset = sign ? ridge + sign * ((length * c + t * s) / 2 + ridgeGap) : -terrace / 2;
    const relief = rise ? 0.002 : 0;
    const roofZ = relief + storeys * (h + t) + rise + (t * c - length * s) / 2;
    const sweep = style === 0 ? 0.04 : 0;
    const key = joint.edgeKey(topWidth);
    let body = rect(0, 0, length, roofDepth);
    let frontProjection = 0;

    const face = hip ? hipPanel(hip, angle, sign, false) : null;

    if (face) {
      body = face.body;
      openings.push(...face.holes);

      if (face.apron) {
        const { art, body, length: run } = face.apron;
        const delta = (run - length) / 2;
        const lift = t + 0.006;
        const q = sign * Math.sin(angle / 2) * half;
        const u = Math.cos(angle / 2) * half;

        accents.push({
          art,
          body,
          color: roofColor,
          holes: [],
          name: 'Eave tiles',
          position: [0, offset + delta * c - lift * s, roofZ + delta * s + lift * c],
          rotation: [-q, q, u, u],
          spread: [0, -14, storeys * 18 + 19],
        });
      }
    } else if (sign) {
      const projection = (key - sign * ridge) / c;

      openings.push(...joint.sockets(sign < 0 ? length - projection : projection, roofDepth / 2, topDepth, 4 * relief));
    } else if (crown) {
      // The roof stops BEHIND the stepped façade. Two tongues slide through
      // the front wall, with the rear slotted over the back wall's tenons.
      const upper = canalAttic(values);

      openings.push(...upper.slots);
      accents.push(...upper.pieces);

      const shoulder = roofDepth - t;
      let edge = `M0 0H${length}V${shoulder}`;

      for (const dir of [1, -1]) {
        const x = length / 2 + dir * key;

        openings.push(rect(x - (5 + fit) / 2, eave - fit / 2, 5 + fit, t + fit));
        edge += `H${x + 2.5}v${t}h-5v${-t}`;
      }
      body = contour(edge + 'H0');
    } else {
      // Stop the deep cantilever just before the fin bank. Retain a
      // 2.5 mm rim at the wall and parapet mortises, including the return.
      if (style === 3 && storeys > 1) {
        const blades = bladeCenters(values, topWidth);

        if (blades.length) {
          const stop = (length + terrace) / 2 + blades[0] - t / 2 - 1.5;

          frontProjection = eave;
          body = contour(`M0 0H${length}V${roofDepth}H${stop}v${frontProjection}H0`);
        }
      }

      openings.push(...attic.slots);
      openings.push(...joint.cap((length + terrace) / 2, roofDepth / 2, topWidth, topDepth));
    }

    if (sweep) {
      const trim = eaves(hip ?? values, sign, angle, length, roofDepth, sweep, offset, roofZ, !!hip);

      openings.push(...trim.slots);
      trims.push(trim);

      const start = sign < 0 ? length : 0;
      const taper = eave - 1.3;

      if (!hip) {
        body = contour(`M${start} ${taper}l${sign * length} ${-taper}v${roofDepth}l${-sign * length} ${-taper}`);
      }
    }

    // Draw the rake back to the gable at the ridge. The cut returns
    // to full width before the two shoulder mortises, preserving their web.
    if (style === 5 && !hip) {
      const start = sign < 0 ? length : 0;
      const rake = key / c - 5;
      const over = eave - 0.25;

      body = contour(
        `M${start} ${over}l${sign * rake} -${over}H${length - start}V${roofDepth}H${start + sign * rake}L${start} ${roofDepth - over}`,
      );
    }

    // Profile the exposed terracotta tile noses without reducing the
    // roof span or shifting the mortises relative to the panel centre.
    if (style === 7 && !hip) {
      const margin = eave + t + 1;
      const clear = roofDepth - 2 * margin;
      const count = Math.max(2, Math.floor(clear / 4));
      const pitch = clear / count;
      const edge = sign > 0 ? length : 0;
      const inset = edge - sign * 0.8;
      const roll = `q${sign * 1.6} ${pitch / 2} 0 ${pitch}`;

      body = contour(
        `M${length - edge} 0H${edge}V${margin - 1}L${inset} ${margin}${roll.repeat(count)}L${edge} ${roofDepth - margin + 1}V${roofDepth}H${length - edge}`,
      );
    }

    const equipment =
      sign === -1 && style === 0
        ? crest(hip ?? values, angle, length, roofDepth, offset, roofZ, !!hip)
        : sign === 1 && [1, 5].includes(style)
          ? stacks(values, angle, length, roofDepth, offset, roofZ)
          : null;
    const firstTile = art.length;

    if (face) {
      const fascia = sweep ? trims.at(-1) : undefined;

      for (const mark of face.art) {
        if (!fascia?.slots.some((slot) => slot.bounds.expand(0.8).intersects(mark.bounds))) art.push(mark);
      }
    } else if (!crown) {
      tiles(art, style, sign, length, roofDepth, eave + t + 1, sweep, sweep ? t + 2.5 : 0);
    }

    if (equipment) {
      openings.push(...equipment.slots);
      accents.push(...equipment.pieces);
      for (let j = art.length - 1; j >= firstTile; j--) {
        if (equipment.slots.some((slot) => slot.bounds.expand(0.8).intersects(art[j].bounds))) art.splice(j, 1);
      }
    }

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
        acrossStreet ? [0, offset, roofZ] : [offset, crown ? eave / 2 : -frontProjection / 2, roofZ],
        acrossStreet ? [-q * half, q * half, u * half, u * half] : [0, q, 0, u],
      ),
      roofColor,
    );
  }

  if (hip) {
    for (const sign of [-1, 1]) {
      const angle = pitch(sign);
      const face = hipPanel(hip, angle, sign, true);
      const x = (topDepth - topWidth + face.length * Math.cos(angle) + t * Math.sin(angle)) / 2;
      const z = storeys * (h + t) + rise + (t * Math.cos(angle) - face.length * Math.sin(angle)) / 2;

      openings.push(...face.holes);
      art.push(...face.art);
      add(
        face.body,
        part(
          sign < 0 ? 'West hip' : 'East hip',
          [],
          t,
          [sign * (x + 0.006), 0, z + 0.002],
          [0, sign * Math.sin(angle / 2), 0, Math.cos(angle / 2)],
        ),
        roofColor,
      );
    }
  }

  for (const trim of trims) {
    art.push(...trim.art);
    add(trim.body, trim.pose, roofColor);
  }
  for (const piece of [...entrance.pieces, ...attic.pieces, ...accents]) {
    art.push(...piece.art);
    openings.push(...piece.holes);
    add(piece.body, { ...part(piece.name, [], t, piece.position, piece.rotation), spread: piece.spread }, piece.color);
  }

  const door = entry(values);

  if (door) {
    art.push(...door.art);
    add(
      door.body,
      { ...part('Entrance door', [], t, [0, -(depth + t) / 2, door.z], [half, 0, 0, half]), spread: [0, -44, 6] },
      door.color,
    );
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
    viewDirection:
      style === 0
        ? [0.16, -1, 0.145]
        : [4, 5, 7].includes(style)
          ? [style === 5 ? 0.135 : style === 7 ? 0.12 : 0.21, -1, style === 7 ? 0.14 : 0.19]
          : [style === 3 ? 0.32 : 0.24, -1, style === 3 ? 0.16 : 0.19],
  };
};
