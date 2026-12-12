import type { ParsedGcode } from './tmpParseGcode';

export interface PathLegendContent {
  engraving?: { cutMm: number; engravedMm: number };
  hasLaser: boolean;
  hasPrint: boolean;
}

/**
 * Which path legend entries a parsed task needs: laser-on records (g 1) mean laser, laser-on
 * records on a printer ink channel (t 7-11 in FCode or simulation) mean printing.
 * @param parsed stride-9 records [g, x, y, z, e, f, a, s, t]
 * @param tagged identifies FCode and local simulation. G-code uses the same field for dwell.
 */
export const getPathLegendContent = (
  parsed: Pick<ParsedGcode, 'getItem' | 'length'>,
  tagged: boolean,
  flat = true,
): PathLegendContent => {
  let cutMm = 0;
  let engravedMm = 0;
  let hasLaser = false;
  let hasPrint = false;

  for (let i = 0; i + 8 < parsed.length; i += 9) {
    if (parsed.getItem(i) !== 1) continue;

    const t = parsed.getItem(i + 8);

    if (tagged && t >= 7 && t <= 11) {
      hasPrint = true;
      continue;
    }

    hasLaser = true;

    if (!tagged || !flat || i < 9) continue;

    // The outgoing record carries the display tag. A scan ends at the
    // following record, which can also start a dim travel segment.
    const dx = parsed.getItem(i + 1) - parsed.getItem(i - 8);
    const dy = parsed.getItem(i + 2) - parsed.getItem(i - 7);

    if (parsed.getItem(i - 1) === 6) engravedMm += Math.abs(dx);
    else cutMm += Math.sqrt(dx * dx + dy * dy);
  }

  if (engravedMm > 0) return { engraving: { cutMm, engravedMm }, hasLaser, hasPrint };

  return { hasLaser, hasPrint };
};
