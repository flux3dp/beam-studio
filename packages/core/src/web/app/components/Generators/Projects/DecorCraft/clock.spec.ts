import paper from 'paper';

import { clock } from './clock';

const build = (overrides: Record<string, number>) =>
  clock({ lines: [], outline: () => '', values: { diameter: 180, inset: 6, length: 14, shaft: 8, ...overrides } });

describe('G21 hour labels', () => {
  beforeAll(() => paper.setup(document.createElement('canvas')));

  test.each([
    [0, 0, 61],
    [1, 1, 17],
    [2, 0, 73],
    [3, 1, 25],
  ])('style %i, hide minutes %i leaves the movement and tick marks clear', (marks, minutes, count) => {
    const { cut, engrave } = build({ marks, minutes })!;
    const paths = engrave.map((pathData) => new paper.CompoundPath({ insert: false, pathData }));

    expect(cut).toEqual(build({})!.cut);
    expect(paths).toHaveLength(count);
    for (const [i, path] of paths.entries()) {
      expect(path.closed).toBe(true);
      expect(paths.slice(i + 1).some((other) => path.intersects(other))).toBe(false);
    }
  });

  test('only checks measured dimensions and excludes hardware from the artwork', () => {
    const measured = { hand: 72, hardware: 1, nut: 4, stock: 3, thread: 9 };

    expect(build(measured)).toEqual(build({}));
    expect(build({ ...measured, stock: 6 })).toBeNull();
    expect(build({ ...measured, hand: 91 })).toBeNull();
    expect(build({ ...measured, hand: 91, hardware: 0 })).toEqual(build({}));
  });
});
