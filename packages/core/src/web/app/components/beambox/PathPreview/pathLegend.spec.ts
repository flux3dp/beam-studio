import { getPathLegendContent } from './pathLegend';

const records = (...rows: Array<[g: number, t: number]>) => {
  const items = rows.flatMap(([g, t]) => [g, 0, 0, 0, 0, 7500, 0, 0, t]);

  return { getItem: (index: number) => items[index], length: items.length };
};

describe('getPathLegendContent', () => {
  it('finds laser-on records', () => {
    expect(getPathLegendContent(records([0, 0], [1, 0]), true)).toEqual({ hasLaser: true, hasPrint: false });
    expect(getPathLegendContent(records([0, 6], [1, 6]), true)).toEqual({ hasLaser: true, hasPrint: false });
  });

  it('finds printer channel records', () => {
    expect(getPathLegendContent(records([0, 0], [1, 7], [1, 11]), true)).toEqual({ hasLaser: false, hasPrint: true });
  });

  it('shows both for mixed jobs', () => {
    expect(getPathLegendContent(records([1, 0], [1, 9]), true)).toEqual({ hasLaser: true, hasPrint: true });
  });

  it('ignores travel only', () => {
    expect(getPathLegendContent(records([0, 0], [0, 8]), true)).toEqual({ hasLaser: false, hasPrint: false });
  });

  it('treats a gcode dotting time as laser', () => {
    expect(getPathLegendContent(records([0, 0], [1, 8]), false)).toEqual({ hasLaser: true, hasPrint: false });
  });
});

it('splits engraving from cut moves without counting travel, rotary moves or G-code dwells', () => {
  const rows = [
    [0, 1, 3, 6],
    [1, 4, 3, 12],
    [0, 20, 20, 0],
    [1, 23, 24, 0],
  ].flatMap(([g, x, y, t]) => [g, x, y, 0, 0, 1200, 0, 0, t]);
  const parsed = { getItem: (i: number) => rows[i], length: rows.length };

  expect(getPathLegendContent(parsed, true).engraving).toEqual({ cutMm: 5, engravedMm: 3 });
  expect(getPathLegendContent(parsed, false).engraving).toBeUndefined();
  expect(getPathLegendContent(parsed, true, false).engraving).toBeUndefined();
});

it('keeps mixed ink, cut and engraving distances separate regardless of layer order', () => {
  const rows = [
    [0, 0, 0, 0],
    [1, 3, 4, 0],
    [0, 3, 5, 7],
    [1, 33, 5, 7],
    [0, 5, 9, 6],
    [1, 13, 9, 12],
  ].flatMap(([g, x, y, t]) => [g, x, y, 0, 0, 1200, 0, 0, t]);
  const parsed = { getItem: (i: number) => rows[i], length: rows.length };

  expect(getPathLegendContent(parsed, true)).toEqual({
    engraving: { cutMm: 5, engravedMm: 8 },
    hasLaser: true,
    hasPrint: true,
  });
});
