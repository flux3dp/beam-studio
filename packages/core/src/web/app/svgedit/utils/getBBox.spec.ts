jest.mock('../text/curve/bounds', () => ({}));
jest.mock('../text/textedit', () => ({}));
jest.mock('../transform/transformlist', () => ({}));

import { polygonBounds } from './getBBox';

it('uses transformed vertices when aligning a polygon rotated 45 degrees', () => {
  const vertices = [
    [0, 0],
    [10, 0],
    [5, 10],
  ];
  const points = {
    getItem: (i: number) => ({
      matrixTransform: (m: SVGMatrix) => {
        const [x, y] = vertices[i];

        return { x: x * m.a + y * m.c, y: x * m.b + y * m.d };
      },
    }),
    numberOfItems: vertices.length,
  } as SVGPointList;
  const k = Math.SQRT1_2;
  const matrix = { a: k, b: k, c: -k, d: k } as SVGMatrix;
  const bounds = polygonBounds(points, matrix, 0.5);

  expect(bounds.x).toBeCloseTo(-5 * k - 0.5);
  expect(bounds.width).toBeCloseTo(15 * k + 1);
  expect(bounds.height).toBeCloseTo(15 * k + 1);
});
