import { MAX_IMAGE_BYTES } from '@core/app/svgedit/fileNotes/storage';

import { fitImage, importImage } from './image';

describe('file note images', () => {
  it.each([
    [1920, 1080, 640, 360],
    [1080, 1920, 360, 640],
    [1024, 1024, 360, 360],
    [800, 600, 480, 360],
    [80, 32, 80, 32],
    [24, 80000, 1, 640],
  ])('fits %i by %i without enlargement', (width, height, w, h) => {
    expect(fitImage(width, height)).toEqual([w, h]);
  });

  it.each([
    [255, 'image/jpeg'],
    [64, 'image/png'],
  ] as const)('chooses the output format from the decoded alpha channel (%i)', async (alpha, format) => {
    const createURL = URL.createObjectURL;
    const revokeURL = URL.revokeObjectURL;

    URL.createObjectURL = jest.fn(() => 'blob:photo');
    URL.revokeObjectURL = jest.fn();

    const image = document.createElement('img');
    const context = document.createElement('canvas').getContext('2d')!;

    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => context);
    jest.spyOn(context, 'drawImage').mockImplementation(() => {});
    jest
      .spyOn(context, 'getImageData')
      .mockReturnValue({ data: Uint8ClampedArray.from([10, 20, 30, alpha]) } as ImageData);

    const encoded = jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(`data:${format};base64,AAAA`);

    if (format === 'image/png') {
      encoded.mockReturnValueOnce('data:image/png;base64,' + 'A'.repeat(Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4));
    }

    Object.defineProperties(image, {
      decode: { value: async () => {} },
      naturalHeight: { value: 1080 },
      naturalWidth: { value: 1920 },
    });
    jest.spyOn(window, 'Image').mockImplementation(() => image);

    try {
      await expect(importImage(new File(['photo'], 'photo.png', { type: 'image/png' }))).resolves.toContain(format);
      expect(encoded).toHaveBeenCalledWith(format, 0.82);
      expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 640, 360);

      if (format === 'image/png') expect(context.drawImage).toHaveBeenCalledWith(image, 0, 0, 512, 288);

      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo');
    } finally {
      URL.createObjectURL = createURL;
      URL.revokeObjectURL = revokeURL;
      jest.restoreAllMocks();
    }
  });

  it('rejects invalid dimensions and unsupported formats', async () => {
    expect(() => fitImage(0, 120)).toThrow();
    await expect(importImage(new File(['text'], 'test.svg', { type: 'image/svg+xml' }))).rejects.toThrow();
  });
});
