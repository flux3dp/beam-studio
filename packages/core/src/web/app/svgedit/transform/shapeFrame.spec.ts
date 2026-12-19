import {
  ellipseCenter,
  ellipseSizeAttributes,
  moveEllipseCenter,
  rectangleScale,
  rotatedRectAttributes,
} from './shapeFrame';

const shape = (tag: 'ellipse' | 'rect', transform: Partial<SVGTransform>) => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', tag);

  Object.assign(elem, { transform: { baseVal: { getItem: () => transform, numberOfItems: 1 } } });

  return elem;
};

it('maps a translated ellipse center to the canvas and back for either axis', () => {
  const matrix = { a: 1, b: 0, c: 0, d: 1, e: 150, f: 100 };
  const ellipse = shape('ellipse', { matrix: { ...matrix, inverse: () => matrix } as SVGMatrix, type: 2 });

  ellipse.setAttribute('cx', '800');
  ellipse.setAttribute('cy', '900');
  expect(ellipseCenter(ellipse)).toEqual({ cx: 950, cy: 1000 });
  expect(moveEllipseCenter(ellipse, 'cx', 1000)).toEqual({ cx: '850', cy: '900' });
  expect(moveEllipseCenter(ellipse, 'cy', 700)).toEqual({ cx: '800', cy: '600' });
});

it('keeps unequal canvas scale factors for the two corner radii', () => {
  const rect = shape('rect', { matrix: { a: -2, b: 0, c: 0, d: 1 } as SVGMatrix, type: 3 });

  expect(rectangleScale(rect)).toEqual({ x: 2, y: 1 });
});

it('moves an external pivot along with the rectangle center on position and size edits', () => {
  const rect = shape('rect', { angle: 180, matrix: { e: 1200, f: 1400 } as SVGMatrix, type: 4 });

  rect.setAttribute('x', '500');
  rect.setAttribute('width', '600');
  expect(rotatedRectAttributes(rect, 'x', 1000)).toEqual({ transform: 'rotate(180 1100 700)', x: '1000' });
  expect(rotatedRectAttributes(rect, 'width', 950)).toEqual({ transform: 'rotate(180 775 700)', width: '950' });
});

it('changes either projected diameter independently while fixing the center of a sheared ellipse', () => {
  const matrix = { a: 1, b: 0.25, c: 0.5, d: 1, e: 100, f: 200 } as SVGMatrix;
  const ellipse = shape('ellipse', { matrix, type: 1 });

  ellipse.setAttribute('cx', '800');
  ellipse.setAttribute('cy', '900');
  expect(ellipseSizeAttributes(ellipse, 'rx', 2)).toEqual({ transform: 'matrix(2 0.25 1 1 -1150 200)' });
  expect(ellipseSizeAttributes(ellipse, 'ry', 2)).toEqual({ transform: 'matrix(1 0.5 0.5 2 100 -900)' });
});

it('changes only the local radius if scaling precedes the editor rotation', () => {
  const ellipse = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
  const items = [
    { matrix: { a: 1.2, b: 0, c: 0, d: 1.2, e: 0, f: 0 }, type: 3 },
    { angle: 30, type: 4 },
  ];

  Object.assign(ellipse, { transform: { baseVal: { getItem: (i: number) => items[i], numberOfItems: 2 } } });
  ellipse.setAttribute('transform', 'scale(1.2) rotate(30 500 700)');
  ellipse.setAttribute('rx', '300');
  expect(ellipseSizeAttributes(ellipse, 'rx', 1.25)).toEqual({ rx: '375' });
});

it('uses resolved physical lengths when moving and resizing a transformed ellipse', () => {
  const matrix = { a: 1, b: 0, c: 0, d: 1, e: 100, f: 200 };
  const ellipse = shape('ellipse', { matrix: { ...matrix, inverse: () => matrix } as SVGMatrix, type: 2 });

  for (const [key, cm] of [
    ['cx', 2.54],
    ['cy', 5.08],
    ['rx', 1.27],
  ] as const) {
    ellipse.setAttribute(key, String(cm) + 'cm');
    Object.assign(ellipse, { [key]: { baseVal: { value: (cm * 96) / 2.54 } } });
  }
  expect(ellipseCenter(ellipse)).toEqual({ cx: 196, cy: 392 });
  expect(moveEllipseCenter(ellipse, 'cx', 300)).toEqual({ cx: '200', cy: '192' });
  expect(ellipseSizeAttributes(ellipse, 'rx', 2)).toEqual({ rx: '96' });
});

it('shifts a rotated rectangle pivot by half the resolved size difference', () => {
  const rect = shape('rect', { angle: 180, matrix: { e: 1200, f: 1400 } as SVGMatrix, type: 4 });

  rect.setAttribute('width', '2.54cm');
  Object.assign(rect, { width: { baseVal: { value: 96 } } });
  expect(rotatedRectAttributes(rect, 'width', 196)).toEqual({ transform: 'rotate(180 650 700)', width: '196' });
});
