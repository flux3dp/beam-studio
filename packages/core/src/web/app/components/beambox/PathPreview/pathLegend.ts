import type { ParsedGcode } from './tmpParseGcode';

export interface PathLegendContent {
  hasLaser: boolean;
  hasPrint: boolean;
}

/**
 * Which path legend entries a parsed task needs: laser-on records (g 1) mean laser, laser-on
 * records on a printer ink channel (t 7-11, fcode only) mean printing.
 * @param parsed stride-9 records [g, x, y, z, e, f, a, s, t]
 * @param canPrint false for gcode (Promark), whose `t` is a dotting time, not an ink channel
 */
export const getPathLegendContent = (
  parsed: Pick<ParsedGcode, 'getItem' | 'length'>,
  canPrint: boolean,
): PathLegendContent => {
  let hasLaser = false;
  let hasPrint = false;

  for (let i = 0; i + 8 < parsed.length && !(hasLaser && hasPrint); i += 9) {
    if (parsed.getItem(i) !== 1) continue;

    const t = parsed.getItem(i + 8);

    if (canPrint && t >= 7 && t <= 11) hasPrint = true;
    else hasLaser = true;
  }

  return { hasLaser, hasPrint };
};
