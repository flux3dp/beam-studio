import workareaManager from '@core/app/svgedit/workarea';

import { bedOverflow } from './workarea';

jest.mock('@core/app/svgedit/workarea', () => ({ boundary: {} }));

describe('padded stamp at the work boundary', () => {
  beforeEach(() => {
    workareaManager.boundary = { maxX: 3000, maxY: 2000, minX: 0, minY: 0 };
  });

  const object = (e: number) => {
    const transform = { a: 0, b: 1, c: -1, d: 0, e, f: 10 };
    const root = { getCTM: () => ({ inverse: () => ({ multiply: () => transform }) }) };

    return { closest: () => root, getCTM: () => transform } as unknown as SVGImageElement;
  };
  const expanded = { height: 310, width: 490, x: 35, y: -5 };

  it('checks rotated corners including a half-millimeter overshoot', () => {
    expect(bedOverflow(object(305), expanded)).toEqual([]);
    expect(bedOverflow(object(300), expanded)).toEqual([['←', 0.5]]);
    expect(bedOverflow(object(3000), expanded)).toEqual([['→', 0.5]]);
  });

  it('reports both sides of the bed if an enlarged image is too large to fit', () => {
    const tall = { ...expanded, width: 2100, x: -30 };

    expect(bedOverflow(object(305), tall)).toEqual([
      ['↑', 2],
      ['↓', 8],
    ]);
  });

  it('avoids a new size warning where no padding was needed', () => {
    expect(bedOverflow(object(300), {})).toEqual([]);
  });

  it('measures from the expanded top and bottom of the active workarea', () => {
    workareaManager.boundary = { maxX: 3000, maxY: 5000, minX: 0, minY: -400 };

    expect(bedOverflow(object(305), { ...expanded, width: 5400, x: -410 })).toEqual([]);
    expect(bedOverflow(object(305), { ...expanded, width: 5415, x: -415 })).toEqual([
      ['↑', 0.5],
      ['↓', 1],
    ]);
  });
});
