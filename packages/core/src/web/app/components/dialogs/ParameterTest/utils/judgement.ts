import type { Cell, Judgement, ParameterValue } from '../types';

/**
 * Turns the cells a tester picked into parameter values. Nothing is filled in: a cell that was not picked is
 * not acceptable, so the acceptable values of an axis are kept as separate stretches wherever a cell between
 * two of them was left out, rather than joined into one range.
 */
export const judgementToParameters = (
  cells: Cell[],
  keys: string[],
  judgement: Judgement,
  source: string,
): Record<string, ParameterValue> => {
  if (judgement.unsure || !judgement.best) return {};

  // cells left out of the coupon were never engraved: they cannot be an answer, and they end a stretch
  const engraved = cells.filter((c) => !c.skipped);
  const best = engraved.find((c) => c.id === judgement.best);

  if (!best) return {};

  const accepted = new Set([best.id, ...judgement.acceptable].filter((id) => engraved.some((c) => c.id === id)));
  const result: Record<string, ParameterValue> = {};

  keys.forEach((key) => {
    // An axis is read along the line through the best cell: the other axes held at the best cell's values.
    const line = cells
      .filter((c) => keys.every((k) => k === key || c.values[k] === best.values[k]))
      .sort((a, b) => a.values[key] - b.values[key]);
    const ranges: Array<[number, number]> = [];
    let open: [number, number] | null = null;

    line.forEach((c) => {
      if (accepted.has(c.id)) {
        if (open) open[1] = c.values[key];
        else open = [c.values[key], c.values[key]];
      } else if (open) {
        ranges.push(open);
        open = null;
      }
    });

    if (open) ranges.push(open);

    result[key] = { ranges, source, value: best.values[key] };
  });

  return result;
};

/**
 * Axes on which an accepted cell sits at the edge of the coupon: the real limit may lie beyond what was
 * engraved, so the coupon is worth extending that way. `limits` are the parameter's own bounds; an edge that
 * is already at one cannot be extended.
 */
export const edgesReached = (
  cells: Cell[],
  keys: string[],
  judgement: Judgement,
  limits: Record<string, [number, number]> = {},
): Array<{ direction: 'higher' | 'lower'; key: string }> => {
  if (judgement.unsure || !judgement.best) return [];

  const accepted = cells.filter((c) => c.id === judgement.best || judgement.acceptable.includes(c.id));
  const edges: Array<{ direction: 'higher' | 'lower'; key: string }> = [];

  keys.forEach((key) => {
    const all = cells.map((c) => c.values[key]);
    const [min, max] = [Math.min(...all), Math.max(...all)];
    const [lo, hi] = limits[key] ?? [-Infinity, Infinity];

    if (accepted.some((c) => c.values[key] === min) && min > lo) edges.push({ direction: 'lower', key });

    if (accepted.some((c) => c.values[key] === max) && max < hi) edges.push({ direction: 'higher', key });
  });

  return edges;
};

/**
 * A gray ladder is answered with its two ends: the first step that shows at all (`acceptable[0]`) and the
 * last one that still differs from the step before it (`best`). A cell's gray is the sum of its values, in %.
 * Below the first the dots do not mark and above the last they no longer add anything, so those two grays
 * are where the density range should start and end.
 */
export const ladderToParameters = (cells: Cell[], judgement: Judgement, source: string): Record<string, ParameterValue> => {
  if (judgement.unsure) return {};

  const gray = (id: null | string | undefined): number | undefined => {
    const cell = cells.find((c) => c.id === id && !c.skipped);

    return cell ? Object.values(cell.values).reduce((sum, v) => sum + v, 0) : undefined;
  };
  const [first, last] = [gray(judgement.acceptable[0]), gray(judgement.best)];

  if (first === undefined || last === undefined || first >= last) return {};

  return {
    galvo_tone_max: { source, value: Math.round(last) / 100 },
    galvo_tone_min: { source, value: Math.round(first) / 100 },
  };
};

/**
 * One cell for each row of a coupon: its first engraved one. A coupon that is answered row by row (the
 * columns only vary the pattern) keeps its judgement on these, and reads its parameters from them alone.
 */
export const rowRepresentatives = (cells: Cell[]): Cell[] => {
  const seen = new Set<string>();

  return cells.filter((c) => {
    const row = /\d+$/.exec(c.id)?.[0] ?? '';

    if (c.skipped || seen.has(row)) return false;

    seen.add(row);

    return true;
  });
};
