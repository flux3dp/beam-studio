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

  test.each([
    ['1', '1', true],
    ['1', '0', false],
    ['0', '1', false],
  ])(
    'only preserves native pixels for calibrated PWM images (marker %s, PWM %s)',
    async (calibrated, pwm, fullSize) => {
      image.setAttribute('data-shading', 'true');
      image.setAttribute('data-pwm', String(pwm));
      image.setAttribute('data-gradient-calibration', String(calibrated));
      image.setAttribute('width', '1280');
      mockImageData.mockImplementationOnce(async (_, options) => options.onComplete({ pngBase64: 'rendered' }));
      await updateImageDisplay(image, { rejectOnError: true });

      const options = mockImageData.mock.calls[0][1];

      expect(Boolean(options.isFullResolution)).toBe(fullSize);
      expect(options.width).toBe(fullSize ? undefined : 1280);
    },
  );

  test('a slow earlier repaint cannot overwrite the latest threshold', async () => {
    let complete!: () => void;

    mockImageData.mockImplementationOnce(async (_, options) => {
      complete = () => options.onComplete({ pngBase64: 'old' });
    });

    const original = updateImageDisplay(image, { useNativeSize: true });

    image.setAttribute('data-threshold', '33');
    mockImageData.mockImplementationOnce(async (_, options) => options.onComplete({ pngBase64: 'latest' }));
    await updateImageDisplay(image, { useNativeSize: true });
    complete();
    await original;
    expect(image.getAttribute('xlink:href')).toBe('latest');
  });

  test('updates the browser-visible SVG 2 display when changing the layer color mode', async () => {
    image.setAttribute('href', 'old');
    image.setAttribute('data-fullcolor', '1');
    mockImageData.mockImplementationOnce(async (_, options) => options.onComplete({ pngBase64: 'color' }));
    await updateImageDisplay(image);
    expect(image.getAttribute('href')).toBe('color');
    expect(image.getAttribute('xlink:href')).toBe('color');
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

it('finishes a normal layer repaint on decode failure without losing the previous pixels', async () => {
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  image.setAttribute('origImage', 'blob:lost');
  image.setAttribute('href', 'preview');
  mockImageData.mockImplementationOnce(async (_, { onError }) => onError?.(new Error('decode failed')));

  const result = await Promise.race([
    updateImageDisplay(image).then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(false), 20)),
  ]);

  expect(result).toBe(true);
  expect(image.getAttribute('href')).toBe('preview');
});
