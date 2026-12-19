jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ image_downsampling: true }) },
}));

const mockRead = jest.fn();

jest.mock('@core/implementations/imageProcessor', () => ({ read: mockRead }));
jest.mock('exifr', () => ({ parse: jest.fn() }));

import { displaySize } from './image/displaySize';
import imageData from './image-data';

describe('grayscale image orientation', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps native full-color previews unfiltered for browser-only formats', async () => {
    const image = document.createElement('img');
    const onComplete = jest.fn();

    Object.defineProperties(image, { naturalHeight: { value: 24 }, naturalWidth: { value: 34 } });
    jest.spyOn(window, 'Image').mockImplementation(() => image);
    await imageData('blob:webp', { onComplete, useBrowserDecoder: true });
    image.dispatchEvent(new Event('load'));

    const { canvas, naturalSize } = onComplete.mock.calls[0][0];

    expect(naturalSize).toEqual({ height: 24, width: 34 });
    expect(canvas.getContext('2d').putImageData).not.toHaveBeenCalled();
  });

  it.each([
    [30, 40],
    [40, 30],
  ])('draws the decoded %i × %i frame once without a second EXIF transform', async (width, height) => {
    const image = document.createElement('img');
    const onComplete = jest.fn();

    Object.defineProperties(image, {
      naturalHeight: { value: height },
      naturalWidth: { value: width },
    });
    jest.spyOn(window, 'Image').mockImplementation(() => image);
    await imageData('blob:oriented', {
      grayscale: { is_rgba: true, is_shading: true, is_svg: false, threshold: 254 },
      onComplete,
    });
    image.dispatchEvent(new Event('load'));
    expect(onComplete).toHaveBeenCalledTimes(1);

    const { canvas, size } = onComplete.mock.calls[0][0];
    const context = canvas.getContext('2d');

    expect(size).toEqual({ height, width });
    expect(onComplete.mock.calls[0][0].naturalSize).toEqual({ height, width });
    expect([canvas.width, canvas.height]).toEqual([width, height]);
    expect(context.drawImage).toHaveBeenCalledWith(image, 0, 0, width, height);
    expect(context.rotate).not.toHaveBeenCalled();
    expect(context.scale).not.toHaveBeenCalled();
  });
});

describe('long, thin display images', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it.each([true, false])('keeps the short side at least one pixel when grayscale = %s', async (gray) => {
    const image = document.createElement('img');
    const onComplete = jest.fn();
    const width = 30000;
    const height = 2;

    jest.spyOn(window, 'Image').mockImplementation(() => image);
    global.fetch = jest.fn().mockResolvedValue({ arrayBuffer: async () => new ArrayBuffer(2) });
    mockRead.mockResolvedValue({ bitmap: { data: new Uint8Array(width * height * 4), height, width } });

    await imageData('blob:thin', {
      grayscale: gray ? { is_rgba: true, is_shading: true, is_svg: false, threshold: 254 } : undefined,
      height,
      onComplete,
      width,
    });

    if (gray) image.dispatchEvent(new Event('load'));

    const { canvas } = onComplete.mock.calls[0][0];

    expect(canvas.width).toBe(Math.round(1.5 * window.innerWidth));
    expect(canvas.height).toBe(1);

    if (!gray) expect(onComplete.mock.calls[0][0].naturalSize).toEqual({ height, width });
  });
});

it('preserves narrow artwork below a pixel when display downsampling is disabled', () => {
  expect(displaySize(20, 0.4, false)).toEqual({ height: 1, width: 20 });
});
