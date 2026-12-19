import { SVGPathData } from 'svg-pathdata';

import { simplifyPathD } from './simplifyPath';

const local = { angle: 0, cx: 0, cy: 0 };

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(SVGElement.prototype, 'getTotalLength', { configurable: true, value: () => 2000 });
});

it.each(['M500 700H1100V1100H500Z', 'M500 700l600 0l0 400l-600 0z'])(
  'keeps all four edges when simplifying %s',
  (source) => {
    const result = new SVGPathData(simplifyPathD(source, local));

    const { maxX, maxY, minX, minY } = result.getBounds();

    expect([minX, minY, maxX, maxY]).toEqual([500, 700, 1100, 1100]);
    expect(result.commands.at(-1)?.type).toBe(SVGPathData.CLOSE_PATH);
  },
);

it('preserves a tilted arc and anchors relative lines to the arc endpoint', () => {
  const result = simplifyPathD('M500 900A300 200 30 0 1 1100 900l50 10m-20 0h10', local);

  expect(SVGPathData.parse(result)).toEqual(
    SVGPathData.parse('M500 900A300 200 30 0 1 1100 900L1150 910M1130 910L1140 910'),
  );
});
