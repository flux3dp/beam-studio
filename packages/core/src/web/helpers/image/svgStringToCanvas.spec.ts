import svgStringToCanvas from './svgStringToCanvas';

describe('svgStringToCanvas', () => {
  let image: HTMLImageElement;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    image = document.createElement('img');
    jest.spyOn(window, 'Image').mockImplementation(() => image);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('resolves a render at the requested size', async () => {
    const render = svgStringToCanvas('<svg/>', 32, 16);

    image.dispatchEvent(new Event('load'));

    const canvas = await render;

    expect(canvas.width).toBe(32);
    expect(canvas.height).toBe(16);
    expect(canvas.getContext('2d')?.drawImage).toHaveBeenCalledWith(image, 0, 0, 32, 16);
  });

  test('rejects a failed SVG decode instead of leaving the export pending', async () => {
    const rejected = jest.fn();

    void svgStringToCanvas('<svg>', 32, 16).catch(rejected);
    image.dispatchEvent(new Event('error'));
    await jest.advanceTimersByTimeAsync(0);
    expect(rejected).toHaveBeenCalledWith(expect.any(Error));
  });

  test('rejects an unavailable rendering context instead of returning a blank image', async () => {
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValueOnce(null);

    const render = svgStringToCanvas('<svg/>', 32, 16);

    image.dispatchEvent(new Event('load'));
    await expect(render).rejects.toThrow('2D');
  });

  test('propagates an exception from the asynchronous draw callback', async () => {
    const error = new Error('draw failed');
    const context = document.createElement('canvas').getContext('2d')!;

    jest.spyOn(context, 'drawImage').mockImplementationOnce(() => {
      throw error;
    });
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValueOnce(context);

    const rejected = jest.fn();

    void svgStringToCanvas('<svg/>', 32, 16).catch(rejected);
    image.dispatchEvent(new Event('load'));
    await jest.advanceTimersByTimeAsync(0);
    expect(rejected).toHaveBeenCalledWith(error);
  });
});
