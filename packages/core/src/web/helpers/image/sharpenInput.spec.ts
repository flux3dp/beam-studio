const mockOrientation = jest.fn();

jest.mock('exifr', () => ({ orientation: mockOrientation }));

import { sharpenInput } from './sharpenInput';

describe('sharpenInput', () => {
  const original = global.createImageBitmap;
  const source = new Blob(['jpeg']);

  afterEach(() => {
    global.createImageBitmap = original;
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it.each([1, undefined])('preserves unrotated image bytes with orientation %s', async (orientation) => {
    mockOrientation.mockResolvedValueOnce(orientation);
    global.createImageBitmap = jest.fn();

    expect(await sharpenInput(source)).toBe(source);
    expect(global.createImageBitmap).not.toHaveBeenCalled();
  });

  it.each([
    [6, 3000, 4000],
    [6, 280, 400],
    [2, 400, 280],
  ])('sends the browser-decoded frame at full size for EXIF %i (%i × %i)', async (orientation, width, height) => {
    const image = Object.assign(new Image(width, height), { close: jest.fn() });
    const output = new Blob(['upright'], { type: 'image/png' });
    const encode = jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(output));

    mockOrientation.mockResolvedValueOnce(orientation);
    global.createImageBitmap = jest.fn().mockResolvedValue(image);

    expect(await sharpenInput(source)).toBe(output);
    expect(global.createImageBitmap).toHaveBeenCalledWith(source, { imageOrientation: 'from-image' });
    expect(image.close).toHaveBeenCalledTimes(1);

    const canvas = encode.mock.contexts[0] as unknown as HTMLCanvasElement;

    expect([canvas.width, canvas.height]).toEqual([width, height]);
    expect(canvas.getContext('2d')?.drawImage).toHaveBeenCalledWith(image, 0, 0);
  });

  it('rejects a failed encoding rather than uploading the wrong frame', async () => {
    const image = Object.assign(new Image(120, 240), { close: jest.fn() });

    mockOrientation.mockResolvedValueOnce(8);
    global.createImageBitmap = jest.fn().mockResolvedValue(image);
    jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementationOnce((done) => done(null));

    await expect(sharpenInput(source)).rejects.toThrow('encode');
    expect(image.close).toHaveBeenCalledTimes(1);
  });
});
