import { circle } from '../../../../dialogs/RecipeGenerator/builders/geometry';
import type { Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

// The arched oak leaf and the recessed-panel canal door sit inside the
// engraved jambs. Leave the frame visible as a registration guide, even
// when the builder chooses to leave the front completely flush.
export function entry({ height: h, stock, style, width }: Values) {
  if (style !== 1 && style !== 6) return null;

  const tudor = style === 1;
  const w = width - 2 * stock;
  const timber = Math.min(1.8, w * 0.048);
  const bay = (w - 0.9 - timber) / 3 - timber;
  const r = tudor ? Math.min((bay - 1.5) / 2, h * 0.23) - 0.55 : Math.min(12, (w * 0.68) / 3) / 2 - 0.25;
  const top = tudor ? 0.16 * h + 1.65 : 0.33 * h + 1;
  const foot = Math.max(3.15, stock > 3 ? stock : 0);
  const height = h - top - foot;
  const body = tudor
    ? contour(`M0 ${height}V${r}a${r} ${r} 0 0 1 ${2 * r} 0V${height}`)
    : rect(0, 0, r * 2, height, 0.4);
  const art = [];

  if (tudor) {
    for (const tier of [0.27, 0.78]) {
      const y = r + tier * (height - r);

      art.push(contour(`M.35 ${y - 0.48}h${r}l.7 .48l-.7 .48H.35`));
    }
    for (const fraction of [-0.5, 0, 0.5]) {
      const x = r * (1 + fraction);
      const end = Math.sqrt(r * r - (x - r) ** 2);

      art.push(rect(x - 0.145, r - end + 0.55, 0.29, end - 0.25));
    }
  } else {
    const row = (height - 2.4) / 2;

    for (const side of [-1, 1]) {
      for (const tier of [0, 1]) {
        const x = r + (side * r) / 2;
        const y = 0.75 + tier * (row + 0.75);

        art.push(rect(x - r * 0.33, y, r * 0.66, 0.53), rect(x - r * 0.33, y + row - 0.53, r * 0.66, 0.53));
        for (const edge of [-1, 1]) art.push(rect(x + edge * (r * 0.33 - 0.2) - 0.2, y + 0.53, 0.4, row - 1.06));
      }
    }
  }

  art.push(circle(tudor ? r * 1.58 : r, tudor ? (height + r) / 2 : height / 2, Math.min(0.5, r * 0.13)));

  return { art, body, color: tudor ? '#ac5b2d' : '#294d4e', z: stock + foot + height / 2 };
}
