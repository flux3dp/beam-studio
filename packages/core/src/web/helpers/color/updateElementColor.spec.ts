import updateImageDisplay from '@core/helpers/image/updateImageDisplay';

import updateElementColor from './updateElementColor';

const mockLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

jest.mock('@core/helpers/layer/layer-helper', () => ({ getObjectLayer: () => ({ elem: mockLayer }) }));
jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ use_layer_color: true }) },
}));
jest.mock('@core/helpers/image/updateImageDisplay', () => jest.fn().mockResolvedValue(undefined));
jest.mock('@core/app/svgedit/bitmapInstances/display', () => ({}));
jest.mock('@core/app/svgedit/bitmapInstances/model', () => ({ isBitmap: () => true, isBitmapUse: () => false }));
jest.mock('@core/helpers/color/printingColorFilter', () => jest.fn());
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({}));

it('tints prepared grayscale without producing another display bitmap at the SVG size', () => {
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  mockLayer.setAttribute('data-color', '#abcdef');
  updateElementColor(image, { grayscalePrepared: true });
  expect(image.getAttribute('filter')).toBe('url(#filter#abcdef)');
  mockLayer.setAttribute('data-color', '#000');
  updateElementColor(image, { grayscalePrepared: true });
  expect(image.hasAttribute('filter')).toBe(false);
  expect(updateImageDisplay).not.toHaveBeenCalled();

  updateElementColor(image);
  expect(updateImageDisplay).toHaveBeenCalledTimes(1);
  mockLayer.setAttribute('data-fullcolor', '1');
  updateElementColor(image, { grayscalePrepared: true });
  expect(updateImageDisplay).toHaveBeenCalledTimes(2);
});
