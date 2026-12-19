jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/svgedit/bitmapInstances/model', () => ({ isBitmapUse: () => false }));
jest.mock('@core/app/svgedit/group/ungroup', () => jest.fn());
jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: jest.fn(() => ({ addSubCommand: jest.fn() })),
  InsertElementCommand: jest.fn(),
  MoveElementCommand: jest.fn(),
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/operations/delete', () => ({
  deleteElements: jest.fn((elements: Element[]) => elements.forEach((element) => element.remove())),
}));
jest.mock('@core/app/svgedit/selection', () => ({ selectOnly: jest.fn() }));
jest.mock('../color/updateElementColor', () => jest.fn());
jest.mock('../layer/layer-config-helper', () => ({ getLayerDpmm: () => 10 }));
jest.mock('../layer/layer-helper', () => ({ sortLayerNamesByPosition: () => [] }));
jest.mock('../layer/moveToLayer', () => jest.fn());
jest.mock('../path/convertToPath', () => ({}));
jest.mock('./convertGroupToImage', () => ({
  convertGroupToImage: jest.fn(({ svgElement }: { svgElement: SVGElement }) => ({
    imageElements: [],
    svgElements: [...svgElement.querySelectorAll('rect')],
  })),
}));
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

import history from '@core/app/svgedit/history/history';

import { combineImagesIntoSingleElement } from './combineImagesIntoSingleElement';
import { convertGroupToImage } from './convertGroupToImage';
import { convertSvgToImage } from './index';

test('To Image keeps the source object name on the final bitmap', async () => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  rect.setAttribute('data-object-name', 'Top cover');
  jest.mocked(combineImagesIntoSingleElement).mockResolvedValue(image);
  await convertSvgToImage({ svgElement: rect });
  expect(image).toHaveAttribute('data-object-name', 'Top cover');
});

test('records the replacement at its source position, below the original next sibling', async () => {
  const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  root.innerHTML = '<rect/><rect id="top"/><image/>';

  const [rect, top, image] = Array.from(root.children);

  jest.mocked(combineImagesIntoSingleElement).mockResolvedValue(image as SVGImageElement);
  await convertSvgToImage({ svgElement: rect as SVGRectElement });
  expect([...root.children]).toEqual([image, top]);
  expect(history.MoveElementCommand).toHaveBeenCalledWith(image, null, root);
});

test('removes converted nested groups but retains wrappers containing unconverted content', async () => {
  const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  root.innerHTML = '<g><g><rect/></g><foreignObject/></g><image/>';
  jest.mocked(combineImagesIntoSingleElement).mockResolvedValue(root.lastElementChild as SVGImageElement);
  await convertSvgToImage({ svgElement: root.firstElementChild as SVGGElement });
  expect(root.querySelectorAll('g')).toHaveLength(1);
  expect(root.querySelector('g > foreignObject')).not.toBeNull();
});

test('reuses the rasterized image and replaces a named group with hidden children as one object', async () => {
  const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  root.innerHTML = '<g data-object-name="Panel"><title>Panel</title><rect/><rect display="none"/></g><image/>';

  const group = root.firstElementChild as SVGGElement;
  const image = root.lastElementChild as SVGImageElement;

  jest.clearAllMocks();
  jest
    .mocked(convertGroupToImage)
    .mockResolvedValueOnce({ imageElements: [image], rasterized: true, svgElements: [group] });
  await convertSvgToImage({ svgElement: group });
  expect(combineImagesIntoSingleElement).not.toHaveBeenCalled();
  expect(history.InsertElementCommand).not.toHaveBeenCalled();
  expect(Array.from(root.children)).toEqual([image]);
  expect(image).toHaveAttribute('data-object-name', 'Panel');
  expect(group.children).toHaveLength(3);
});
