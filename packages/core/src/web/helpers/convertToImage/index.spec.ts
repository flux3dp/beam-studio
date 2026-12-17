jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/svgedit/bitmapInstances/model', () => ({ isBitmapUse: () => false }));
jest.mock('@core/app/svgedit/group/ungroup', () => jest.fn());
jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: jest.fn(() => ({ addSubCommand: jest.fn() })),
  InsertElementCommand: jest.fn(),
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/operations/delete', () => ({ deleteElements: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({ selectOnly: jest.fn() }));
jest.mock('../color/updateElementColor', () => jest.fn());
jest.mock('../layer/layer-config-helper', () => ({ getLayerDpmm: () => 10 }));
jest.mock('../layer/layer-helper', () => ({ sortLayerNamesByPosition: () => [] }));
jest.mock('../layer/moveToLayer', () => jest.fn());
jest.mock('../path/convertToPath', () => ({}));
jest.mock('./convertGroupToImage', () => ({}));
jest.mock('./convertUseToImage', () => ({}));
jest.mock('./getLayerTitles', () => ({ getLayerTitles: () => [] }));
jest.mock('./waitForHrefTransformation', () => ({ waitForHrefTransformation: jest.fn() }));
jest.mock('./rasterizeGenericSvgElement', () => ({
  rasterizeGenericSvgElement: ({ svgElement }: { svgElement: SVGElement }) => ({
    imageElements: [],
    svgElements: [svgElement],
  }),
}));
jest.mock('./combineImagesIntoSingleElement', () => ({ combineImagesIntoSingleElement: jest.fn() }));

import { combineImagesIntoSingleElement } from './combineImagesIntoSingleElement';
import { convertSvgToImage } from './index';

test('To Image keeps the source object name on the final bitmap', async () => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  rect.setAttribute('data-object-name', 'Top cover');
  jest.mocked(combineImagesIntoSingleElement).mockResolvedValue(image);
  await convertSvgToImage({ svgElement: rect });
  expect(image).toHaveAttribute('data-object-name', 'Top cover');
});
