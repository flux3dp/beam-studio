const mockImageData = jest.fn();

jest.mock(
  '@core/helpers/image-data',
  () =>
    (...args: unknown[]) =>
      mockImageData(...args),
);
jest.mock('@core/helpers/layer/layer-helper', () => ({ getObjectLayer: () => null }));

import updateImageDisplay from './updateImageDisplay';

describe('project source decoding', () => {
  let image: SVGImageElement;

  beforeEach(() => {
    jest.clearAllMocks();
    image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    image.setAttribute('origImage', 'blob:source');
    image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', 'data:image/png;base64,preview');
  });

  test('propagates a failed grayscale load even with a saved preview', async () => {
    mockImageData.mockImplementationOnce(async (_url, { onError }) => onError(new Error('grayscale decode failed')));
    await expect(updateImageDisplay(image, { rejectOnError: true })).rejects.toThrow('grayscale decode failed');
  });

  test('propagates a full-color decoder rejection', async () => {
    image.setAttribute('data-fullcolor', '1');
    mockImageData.mockRejectedValueOnce(new Error('full-color decode failed'));
    await expect(updateImageDisplay(image, { rejectOnError: true })).rejects.toThrow('full-color decode failed');
  });
});
