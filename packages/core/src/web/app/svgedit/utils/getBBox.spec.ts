jest.mock('../text/curve/bounds', () => ({}));
jest.mock('../text/textedit', () => ({ isFitText: () => false }));
jest.mock('../transform/transformlist', () => ({}));

import { ellipseBounds, getBBox, lineBounds, pathBounds, polygonBounds, roundedRectBounds } from './getBBox';

it('measures the rotated vertices of a triangular path without empty corners', () => {
  const k = Math.SQRT1_2;
  const matrix = { a: k, b: k, c: -k, d: k, e: 20, f: 10 } as SVGMatrix;
  const bounds = pathBounds('M0 0h10l-5 10z', matrix, 0.5)!;

  expect(bounds.x).toBeCloseTo(20 - 5 * k - 0.5);
  expect(bounds.width).toBeCloseTo(15 * k + 1);
  expect(bounds.height).toBeCloseTo(15 * k + 1);
});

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

it.each([
  ['stroke-opacity', '0'],
  ['style', 'stroke-opacity:0%'],
  ['stroke', 'rgba(255,0,0,0)'],
])('omits an invisible outline from the painted frame for %s=%s', (attr, value) => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  rect.getBBox = () => ({ height: 40, width: 60, x: 20, y: 10 }) as DOMRect;
  rect.setAttribute('stroke-width', '8');
  rect.setAttribute(attr, value);
  expect(getBBox(rect, { ignoreTransform: true, withStroke: true })).toEqual({ height: 40, width: 60, x: 20, y: 10 });
});

it('projects the rounded corners including a single inherited radius and unscaled stroke', () => {
  const k = Math.SQRT1_2;
  const matrix = { a: k, b: k, c: -k, d: k, e: 50, f: 60 } as SVGMatrix;
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  rect.setAttribute('rx', '15');
  Object.defineProperty(rect, 'rx', { value: { baseVal: { value: 15 } } });

  const box = { height: 44, width: 64, x: -32, y: -22 };
  const bound = roundedRectBounds(rect, box, matrix, 2)!;

  expect(bound.x).toBeCloseTo(50 - 20 * k - 17);
  expect(bound.height).toBeCloseTo(40 * k + 34);
  rect.setAttribute('ry', '0');
  Object.defineProperty(rect, 'ry', { value: { baseVal: { value: 0 } } });
  expect(roundedRectBounds(rect, box, matrix, 2)).toBeNull();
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

it('uses both endpoints instead of empty corners for a diagonal rotated onto the vertical axis', () => {
  const length = (value: number) => ({ baseVal: { value } });
  const line = { x1: length(10), x2: length(0), y1: length(10), y2: length(0) } as SVGLineElement;

  expect(lineBounds(line, { a: 1, b: 1, c: -1, d: 1, e: 4, f: 7 } as SVGMatrix, 1)).toEqual({
    height: 22,
    width: 2,
    x: 3,
    y: 6,
  });
});

it('projects flat caps along the normal and square caps along both axes', () => {
  const length = (value: number) => ({ baseVal: { value } });
  const line = { x1: length(10), x2: length(13), y1: length(5), y2: length(9) } as SVGLineElement;
  const matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } as SVGMatrix;

  expect(lineBounds(line, matrix, 5, 'butt')).toEqual({ height: 10, width: 11, x: 6, y: 2 });
  expect(lineBounds(line, matrix, 5, 'square')).toEqual({ height: 18, width: 17, x: 3, y: -2 });
  line.y2.baseVal.value = 5;
  expect(lineBounds(line, matrix, 5, 'butt')).toEqual({ height: 10, width: 3, x: 10, y: 0 });
});

it('includes a painted miter tip only while the join fits its limit', () => {
  const matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } as SVGMatrix;
  const d = 'M900 500L500 900L900 1300';

  expect(pathBounds(d, matrix, 50, 4)?.x).toBeCloseTo(500 - 50 * Math.SQRT2);
  expect(pathBounds(d, matrix, 50, 1)?.x).toBeCloseTo(450);
});
