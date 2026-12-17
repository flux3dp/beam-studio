jest.mock('../text/curve/bounds', () => ({}));
jest.mock('../text/textedit', () => ({ isFitText: () => false }));
jest.mock('../transform/transformlist', () => ({}));

import { ellipseBounds, getBBox, polygonBounds } from './getBBox';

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

it('measures blank rows for height without widening narrow text', () => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  text.innerHTML = '<tspan>I</tspan><tspan></tspan>';
  text.getBBox = () =>
    ({ height: text.textContent === 'I' ? 20 : 40, width: text.textContent === 'I' ? 6 : 8, x: 10, y: 20 }) as DOMRect;
  document.body.appendChild(text);
  expect(getBBox(text, { ignoreTransform: true })).toEqual({ height: 40, width: 6, x: 10, y: 20 });
  expect(text.textContent).toBe('I');
  text.remove();
});

it('projects an ellipse onto the alignment axes without including the corners of its local frame', () => {
  const k = Math.SQRT1_2;
  const matrix = { a: k, b: k, c: -k, d: k, e: 10, f: 12 } as SVGMatrix;
  const bounds = ellipseBounds({ height: 8, width: 10, x: -5, y: -4 }, matrix, 1);
  const radius = 5 * k + 1;

  expect(bounds.x).toBeCloseTo(10 - radius);
  expect(bounds.y).toBeCloseTo(12 - radius);
  expect(bounds.width).toBeCloseTo(2 * radius);
  expect(bounds.height).toBeCloseTo(2 * radius);
});
