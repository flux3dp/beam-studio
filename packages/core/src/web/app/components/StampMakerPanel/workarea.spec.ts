import { bedOverflow } from './workarea';

jest.mock('@core/app/constants/workarea-constants', () => ({ getWorkarea: () => ({ pxHeight: 2000, pxWidth: 3000 }) }));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { getState: () => ({ workarea: 'fbm1' }) } }));

describe('padded stamp at the work boundary', () => {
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
});
