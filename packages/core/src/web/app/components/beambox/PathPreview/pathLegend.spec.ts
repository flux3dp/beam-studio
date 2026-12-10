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
