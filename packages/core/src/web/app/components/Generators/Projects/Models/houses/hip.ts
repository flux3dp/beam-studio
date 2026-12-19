import type { Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

// Use top-storey dimensions. The crest and chimney mortises must clear
// both diagonal seams. On smaller roofs retain a full gable for support.
export function hasHips({ depth, eave, style, width }: Values) {
  if (style === 0) return width >= 56 && depth >= 40 && width - depth >= 16 && eave >= 5;

  if (style === 7) return width - depth >= 8 && depth >= 36 && eave >= 3;

  return style === 5 && width >= 74 && width - depth >= 34;
}
export const hipStation = 5.5;

// A vertical key crosses a tilted sheet. Project both the wall thickness
// and the travel of the roof normal into the length of its mortise.
export function hipPanel(v: Values, angle: number, sign: number, end: boolean) {
  const { depth, eave, fit, stock: t, width } = v;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const run = depth / 2 + eave;
  const length = run / c;
  const start = end ? 0 : (width - depth) / 2;
  const half = start + run;
  const seat = depth / (2 * c);
  const slot = (t * (1 + s)) / c;
  const key = 5 + fit + 0.016;
  const edge = sign < 0 ? length : 0;
  const low = length - edge;
  // Half-round terracotta noses are cut into the gutter line. Leave
  // the two abutting corners square so the hip seams still meet.
  const courses = Math.floor((half - 3) / 2);
  const pitch = (2 * half - 6) / courses;
  const roll = `q${sign * 1.1} ${pitch / 2} 0 ${pitch}`;
  const gutter = v.style === 7 ? `V2.5l${-sign * 0.55} .5${roll.repeat(courses)}l${sign * 0.55} .5` : '';
  const body = contour(`M${edge} ${run}L${low} 0${gutter}V${half * 2}${end ? '' : `L${edge} ${run + 2 * start}`}`);
  const holes = [-1, 1].map((side) =>
    rect(
      sign < 0 ? length - seat - fit / 2 - 0.008 : seat - slot - fit / 2 - 0.008,
      half + side * hipStation - key / 2,
      slot + fit + 0.016,
      key,
    ),
  );
  // The front course overhangs both wall keys by at least 1.3 mm.
  // It follows the hip diagonals and shares the exact gutter contour.
  const cover = v.style === 7 && !end && sign < 0 ? length - seat + slot + 1.5 : 0;
  const apron = cover
    ? {
        art: [] as Array<ReturnType<typeof rect>>,
        body: contour(`M${cover} ${cover * c}L0 0${gutter}V${half * 2}L${cover} ${half * 2 - cover * c}`),
        length: cover,
      }
    : undefined;
  const art = [];

  if (v.style === 0 || v.style === 7) {
    // Run the raised ribs down each plane, stepping their starting
    // points along the diagonal. Split the bands around the wall keys.
    for (let i = 0; i <= courses; i++) {
      const y = 3 + i * pitch;
      const from = Math.max(1, (Math.abs(y - half) - start + 1.25) / c);
      const reaches = Math.abs(y - half) < 9.2;

      if (apron) {
        const to = Math.min(cover - 0.45, length - from);

        if (to > 1.7) apron.art.push(rect(1, y - 0.24, to - 1, 0.48));
      }

      const bands = apron
        ? [[from, length - cover - 0.45]]
        : reaches
          ? [
              [from, seat - slot - 0.7],
              [seat + 0.7, length - 1],
            ]
          : [[from, length - 1]];

      for (const [a, b] of bands) {
        if (b - a < 0.7) continue;

        const band = sign < 0 ? length - b : a;

        art.push(rect(band, y - 0.24, b - a, 0.48));

        if (v.style === 0 && b - a > 3) {
          // Twin seams on each rib read as a rolled tile in grazing light.
          art.push(rect(band + 0.4, y + 0.62, b - a - 0.8, 0.26));
        }
      }

      if (v.style !== 7 || i === courses) continue;

      // Shadow the curved open mouth just inside each cut barrel.
      if (i > 0 && i < courses - 1) {
        const x = sign > 0 ? length - 1.85 : 1.85;
        const dy = pitch - 0.65;

        (apron?.art ?? art).push(
          contour(
            `M${x} ${y + 0.325}q${sign * 1.65} ${dy / 2} 0 ${dy}h${-0.4 * sign}q${sign * 1.65} ${-dy / 2} 0 ${-dy}`,
          ),
        );
      }

      const limit = Math.max(from, (Math.abs(y + pitch - half) - start + 1.25) / c);

      for (let x = length - (i % 2 ? 3 : 4.7); x > limit; x -= 5.8) {
        if (apron && length - x >= cover - 0.35 && length - x < cover + 2) continue;

        if (!apron && Math.abs(y + pitch / 2 - half) < 11 && x > seat - slot - 2.1 && x < seat + 0.8) continue;

        // Offset each row and follow the barrel profile of the tile nose.
        const span = pitch - 0.5;
        const crown = sign * 2.35;
        const surface = apron && length - x < cover ? apron.art : art;

        surface.push(
          contour(
            `M${sign < 0 ? length - x : x} ${y + 0.25}q${crown} ${span / 2} 0 ${span}h${0.38 * sign}q${crown} ${-span / 2} 0 ${-span}`,
          ),
        );
      }
    }

    return { apron, art, body, holes, length };
  }

  for (let i = 1; i < Math.floor(length / 4); i++) {
    const x = (i * length) / Math.floor(length / 4);
    const reach = start + x * c - 2;

    if (reach < 1 || (x > seat - slot - 1 && x < seat + 1)) continue;

    const left = sign < 0 ? length - x : x;

    art.push(rect(left - 0.24, half - reach, 0.48, 2 * reach));

    const height = length / Math.floor(length / 4);

    if (x + height > seat - slot - 1 && x < seat + 1) continue;

    for (let y = -reach + 2 + (i % 2) * 3; y < reach - 1; y += 6) {
      art.push(rect(sign < 0 ? left - height + 0.24 : left + 0.24, half + y, height - 0.48, 0.32));
    }
  }

  return { apron, art, body, holes, length };
}
