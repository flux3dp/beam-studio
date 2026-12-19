import { SVGPathData as SVG } from 'svg-pathdata';

import { arcsToCubics } from './arcCubics';

it('retains the extrema and exact seam of an ellipse formed by tilted arcs', () => {
  const original = 'M500 700A300 200 30 0 1 1100 700a300 200 30 0 1 -600 0Z';
  const cubics = new SVG(arcsToCubics(original));
  const bounds = cubics.getBounds();

  expect(bounds.minX).toBeCloseTo(481, 0);
  expect(bounds.maxX).toBeCloseTo(1119, 0);
  expect(bounds.minY).toBeCloseTo(437.5, 2);
  expect(bounds.maxY).toBeCloseTo(962.5, 2);
  expect(cubics.commands.at(-2)).toMatchObject({ type: SVG.CURVE_TO, x: 500, y: 700 });
  expect(cubics.commands.at(-1)).toMatchObject({ type: SVG.CLOSE_PATH });
});

it('keeps the straight segment for zero radii and omits arcs with coincident endpoints', () => {
  const converted = arcsToCubics('M10 20A0 4 45 0 1 30 40A10 10 0 1 0 30 40L55 44');

  expect(new SVG(converted).commands).toEqual(new SVG('M10 20L30 40L55 44').commands);
});

it('keeps the clipper sampler at one cubic per quarter turn', () => {
  const path = new SVG(arcsToCubics('M100 0A100 100 0 1 1 -100 0A100 100 0 1 1 100 0Z'));

  expect(path.commands.filter((command) => command.type === SVG.CURVE_TO)).toHaveLength(4);
});
