import { filterPreview } from './filterPreview';

describe('filterPreview', () => {
  const createURL = global.URL.createObjectURL;

  afterEach(() => {
    global.URL.createObjectURL = createURL;
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it.each([
    [3000, 4000, 450, 600],
    [4000, 3000, 600, 450],
    [600, 120, 600, 120],
    [100, 300, 100, 300],
    [30000, 2, 600, 1],
  ])('creates a bounded preview for a %i × %i original', async (originalWidth, originalHeight, width, height) => {
    const image = document.createElement('img');

    Object.defineProperties(image, {
      decode: { value: jest.fn().mockResolvedValue(undefined) },
      naturalHeight: { value: originalHeight },
      naturalWidth: { value: originalWidth },
    });
    jest.spyOn(window, 'Image').mockImplementation(() => image);

    const encode = jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      callback(new Blob(['preview']));
    });

    global.URL.createObjectURL = jest.fn(() => 'blob:preview');

    const preview = await filterPreview('blob:source');
    const resized = originalWidth !== width || originalHeight !== height;

    expect(preview).toEqual({
      blobUrl: resized ? 'blob:preview' : 'blob:source',
      height,
      originalHeight,
      originalWidth,
      width,
    });
    expect(encode).toHaveBeenCalledTimes(resized ? 1 : 0);

    if (resized) {
      const canvas = encode.mock.contexts[0] as unknown as HTMLCanvasElement;

      expect([canvas.width, canvas.height]).toEqual([width, height]);
      expect(canvas.getContext('2d')?.drawImage).toHaveBeenCalledWith(image, 0, 0, width, height);
    }
  });
});
