import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';

import { clearBackgroundImage, getBackgroundUrl, setBackgroundImage, setMaskImage } from './canvasBackground';

jest.mock('@core/helpers/image/svgStringToCanvas', () => jest.fn());

describe('camera background', () => {
  const mask = document.createElement('canvas');
  const drawImage = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '<svg id="previewSvg"><defs id="previewDefs"/></svg>';
    URL.createObjectURL = jest.fn(() => 'blob:merged');
    URL.revokeObjectURL = jest.fn();
    jest.mocked(fetch).mockImplementation(async () => ({ blob: async () => new Blob(['dark']), ok: true }) as Response);

    const context = document.createElement('canvas').getContext('2d')!;

    jest.spyOn(context, 'drawImage').mockImplementation(drawImage);
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['merged'])));
    jest.mocked(svgStringToCanvas).mockResolvedValue(mask);
    setBackgroundImage('blob:light');
    setMaskImage('blob:dark', 'fbm2Camera');
  });

  afterEach(() => {
    clearBackgroundImage();
    document.body.replaceChildren();
    jest.restoreAllMocks();
  });

  test('draws light then the masked exposure at the requested size and caches until cleared', async () => {
    await expect(getBackgroundUrl(80, 50)).resolves.toBe('blob:merged');

    const [svg, width, height] = jest.mocked(svgStringToCanvas).mock.calls[0];

    expect([width, height]).toEqual([80, 50]);
    expect(svg).toContain('mask="url(#fbm2Camera)"');
    expect(svg).toContain('id="fbm2CameraFilter"');
    expect(svg).toContain('data:image/jpeg;base64,');
    expect(drawImage.mock.calls).toEqual([
      [document.getElementById('backgroundImage'), 0, 0, 80, 50],
      [mask, 0, 0, 80, 50],
    ]);
    await expect(getBackgroundUrl(80, 50)).resolves.toBe('blob:merged');
    expect(svgStringToCanvas).toHaveBeenCalledTimes(1);

    clearBackgroundImage();
    await expect(getBackgroundUrl(80, 50)).resolves.toBe('');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:merged');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:dark');
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:light');
  });

  test('releases a replaced mask and never reuses a differently sized render', async () => {
    setMaskImage('blob:dark2', 'fbm2Camera');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:dark');

    await getBackgroundUrl(80, 50);
    await getBackgroundUrl(40, 25);
    expect(svgStringToCanvas).toHaveBeenCalledTimes(2);
    expect(svgStringToCanvas).toHaveBeenLastCalledWith(expect.any(String), 40, 25);
  });

  test('an uncached merge survives clearing and a plain background is borrowed', async () => {
    await expect(getBackgroundUrl(80, 50, { useCache: false })).resolves.toBe('blob:merged');
    clearBackgroundImage();
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:merged');
    setBackgroundImage('blob:plain');
    await expect(getBackgroundUrl(80, 50)).resolves.toBe('blob:plain');
    expect(svgStringToCanvas).toHaveBeenCalledTimes(1);
  });

  test('a late encode cannot populate the cache after the photo changes', async () => {
    jest.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementationOnce((callback) => {
      clearBackgroundImage();
      setBackgroundImage('blob:new');
      callback(new Blob(['old']));
    });

    await expect(getBackgroundUrl(80, 50)).rejects.toThrow();
    await expect(getBackgroundUrl(80, 50)).resolves.toBe('blob:new');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  test.each(['abort', 'error'])(
    'settles on a FileReader %s and permits retry',
    async (event) => {
      jest.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementationOnce(function (this: FileReader) {
        this.dispatchEvent(new Event(event));
      });

      await expect(getBackgroundUrl(80, 50)).rejects.toThrow();
      expect(svgStringToCanvas).not.toHaveBeenCalled();
      await expect(getBackgroundUrl(80, 50)).resolves.toBe('blob:merged');
    },
    1200,
  );

  test('a failed fetch, rejected render or null blob cannot replace the background', async () => {
    jest.mocked(fetch).mockResolvedValueOnce(new Response('failure', { status: 404 }));
    await expect(getBackgroundUrl(80, 50)).rejects.toThrow();
    jest.mocked(svgStringToCanvas).mockRejectedValueOnce(new Error('bad mask'));
    await expect(getBackgroundUrl(80, 50)).rejects.toThrow('bad mask');
    jest.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementationOnce((callback) => callback(null));
    await expect(getBackgroundUrl(80, 50)).rejects.toThrow();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    await expect(getBackgroundUrl(80, 50)).resolves.toBe('blob:merged');
  });
});
