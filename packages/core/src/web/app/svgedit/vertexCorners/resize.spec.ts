import { SVGPathData } from 'svg-pathdata';

import { fitCornerBounds } from './resize';
import { type CornerModel, renderCorners } from './utils/geometry';

const bounds = (model: CornerModel) => {
  const { maxX, maxY, minX, minY } = new SVGPathData(renderCorners(model)).getBounds();

  return { height: maxY - minY, width: maxX - minX, x: minX, y: minY };
};

it('fits the rendered width of a filleted triangle with fixed radii and height', () => {
  const model: CornerModel = {
    corners: Object.fromEntries([0, 1, 2].map((index) => [index, { size: 50, style: 'round' }])),
    source: 'M500 700L1100 800L600 1100Z',
    version: 1,
  };
  const before = bounds(model);
  const fitted = fitCornerBounds(model, before, 950, before.height)!;
  const after = bounds(fitted);

  expect(fitted.corners).toEqual(model.corners);
  expect(after.width).toBeCloseTo(950, 2);
  expect(after.height).toBeCloseTo(before.height, 2);
  expect(after.x).toBeCloseTo(before.x, 2);
  expect(after.y).toBeCloseTo(before.y, 2);
});
