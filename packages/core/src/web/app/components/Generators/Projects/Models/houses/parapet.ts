import type { Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

import type { portico } from './portico';

type Parapet = Pick<ReturnType<typeof portico>, 'pieces' | 'slots'>;

export const parapetHeight = ({ height, style }: Values) => (style === 3 ? Math.min(12, Math.round(height * 0.3)) : 0);

// The three faces sit flush with the walls below the slab. Roof slots are
// in sheet coordinates, including the extra cantilever on the left.
export function parapet(v: Values, topWidth: number, topDepth: number): Parapet {
  const { pieces, slots }: Parapet = { pieces: [], slots: [] };
  const { eave, fit, height, stock, storeys } = v;
  const rise = parapetHeight(v);

  if (!rise) return { pieces, slots };

  const lip = 2.5;
  const right = topWidth / 2;
  const sheetX = right + eave + lip;
  const z = storeys * (height + stock) + (stock + rise) / 2;
  const lift = 18 * storeys + 12;
  const half = Math.SQRT1_2;
  // The wall key is at 0.32 × width. Keep the new six-mm foot at least
  // 8.5 mm away (2.7 mm solid web at +0.3 mm fit), even at minimum width.
  const key = Math.round(topWidth * 32) / 100;
  const foot = Math.min(right / 2, key - 8.5);
  const left = Math.min(0, foot - 5.5);
  const span = right - left;
  const depth = topDepth - 2 * stock;
  const size = 6 + fit;
  const thickness = stock + fit;
  const face = (length: number, tab: number, capped = false) => ({
    art: [rect(0.5, 0.6, length - 1, 0.7)],
    body: contour(
      `M0 0${capped ? `H${length / 2 - 3}v${-stock}h6v${stock}` : ''}H${length}V${rise}H${tab + 3}v${stock}h-6v-${stock}H0`,
    ),
    color: '#fff6e7',
    holes: [],
  });

  for (const sign of [-1, 1]) {
    const y = (sign * (topDepth - stock)) / 2;

    slots.push(rect(sheetX + foot - size / 2, topDepth / 2 + lip - y - thickness / 2, size, thickness));
    pieces.push({
      ...face(span, sign < 0 ? foot - left : right - foot, true),
      name: sign < 0 ? 'Front parapet' : 'Rear parapet',
      position: [(left + right) / 2, y, z + stock / 2],
      rotation: sign < 0 ? [half, 0, 0, half] : [0, half, half, 0],
      spread: [0, sign * 9, lift],
    });
  }

  const x = right - stock / 2;

  slots.push(rect(sheetX + x - thickness / 2, topDepth / 2 + lip - size / 2, thickness, size));
  pieces.push({
    ...face(depth, depth / 2),
    name: 'Right parapet',
    position: [x, 0, z],
    rotation: [0.5, 0.5, 0.5, 0.5],
    spread: [9, 0, lift],
  });

  // The flat penthouse roof locks the two long parapets parallel.
  const reach = topDepth / 2 + 2.5;
  const wide = span / 2 + 2.5;

  pieces.push({
    art: [rect(-wide + 0.6, reach - 1.2, 2 * wide - 1.2, 0.45)],
    body: rect(-wide, -reach, 2 * wide, 2 * reach),
    color: '#e5d3b8',
    holes: [-1, 1].map((sign) =>
      rect(-size / 2 - 0.006, (sign * (topDepth - stock)) / 2 - thickness / 2 - 0.006, size + 0.012, thickness + 0.012),
    ),
    name: 'Penthouse cap',
    position: [(left + right) / 2, 0, storeys * (height + stock) + rise + stock * 1.5],
    rotation: [0, 0, 0, 1],
    spread: [0, 0, lift + 14],
  });

  return { pieces, slots };
}
