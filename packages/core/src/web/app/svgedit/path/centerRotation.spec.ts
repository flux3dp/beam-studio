import { centerRotation } from './centerRotation';

it('keeps the edited points in place while recentering the pivot', () => {
  const path = {
    getAttribute: () => 'M0 0L20 10',
    getBBox: () => ({ height: 10, width: 20, x: 0, y: 0 }),
    transform: {
      baseVal: {
        getItem: () => ({ angle: 90, matrix: { a: 0, b: 1, c: -1, d: 0, e: 10, f: 0 }, type: 4 }),
        numberOfItems: 1,
      },
    },
  } as unknown as SVGPathElement;

  expect(centerRotation(path)).toEqual({ d: 'M-5 5L15 15', transform: 'rotate(90 5 10)' });
});
