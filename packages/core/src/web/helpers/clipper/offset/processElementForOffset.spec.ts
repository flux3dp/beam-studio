import { SVGPathData } from 'svg-pathdata';

import { prepareOffsetPath } from './processElementForOffset';

jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));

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
