import { SVGPathData } from 'svg-pathdata';

import { prepareOffsetPath, processElementForOffset } from './processElementForOffset';

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (params: unknown) => void) =>
    callback({ Edit: { utilities: { getPathDFromElement: (elem: SVGElement) => elem.getAttribute('d') } } }),
}));

it('offsets the displayed outline about its explicit origin', async () => {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const matrix = { a: 0, b: 1, c: -1, d: 0, e: 300, f: 100 } as DOMMatrix;

  group.append(path);
  path.setAttribute('transform-origin', '100 200');
  path.setAttribute('transform', 'rotate(90)');
  path.setAttribute('d', 'M100 200L120 200');
  group.getScreenCTM = () => ({ inverse: () => ({ multiply: () => matrix }) }) as DOMMatrix;
  path.getScreenCTM = () => matrix;

  const sampler = jest.fn(() => [
    [
      { X: 100, Y: 200 },
      { X: 100, Y: 220 },
    ],
  ]);
  const clipper = { addPaths: jest.fn() } as unknown as Parameters<typeof processElementForOffset>[1];

  await processElementForOffset(
    path,
    clipper,
    { dPathToPointPathsAndScale: sampler, EndType: {}, JoinType: {} },
    'round',
    'inward',
  );
  expect(sampler).toHaveBeenCalledWith('M100 200L100 220', { angle: 0 }, expect.any(Number));
});

it.each(['M500 700H1000V1200H500Z', 'M500 700l500 0l0 500l-500 0Z'])(
  'supplies the sampler with absolute coordinate pairs for %s',
  (source) => {
    const expected = new SVGPathData('M500 700L1000 700L1000 1200L500 1200Z');

    expect(new SVGPathData(prepareOffsetPath(source, null)).commands).toEqual(expected.commands);
  },
);

it('expands smooth quadratic controls before the offset transform', () => {
  const source = 'M500 700Q600 480 820 700T1100 700';
  const matrix = { a: 1, b: 0, c: 0, d: 2, e: 0, f: 10 } as SVGMatrix;
  const result = new SVGPathData(prepareOffsetPath(source, matrix));

  expect(result.commands.at(-1)).toMatchObject({
    type: SVGPathData.QUAD_TO,
    x: 1100,
    x1: 1040,
    y: 1410,
    y1: 1850,
  });
});

it('retains explicit coordinates without serializing an ordinary untransformed path', () => {
  const source = 'M0 0 L15.000 100 C30 5 10 3 0 0Z';

  expect(prepareOffsetPath(source, null)).toBe(source);
});
