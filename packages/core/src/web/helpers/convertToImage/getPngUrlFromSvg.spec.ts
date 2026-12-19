import { rasterSize } from './getPngUrlFromSvg';
import { waitForHrefTransformation } from './waitForHrefTransformation';

it('keeps tiny but positive artwork, bounds pixel allocations and rejects empty canvases', () => {
  expect(rasterSize(0.15, 1.5, 1)).toEqual({ height: 2, width: 1 });
  expect(rasterSize(280, 210, 2)).toEqual({ height: 420, width: 560 });
  expect(rasterSize(24000, 1, 3).width).toBe(16384);

  const { height, width } = rasterSize(40000, 30000, 2);

  expect(width * height).toBeLessThanOrEqual(4096 ** 2);
  expect(() => rasterSize(0, 10, 1)).toThrow(RangeError);
  expect(() => rasterSize(Infinity, 10, 1)).toThrow(RangeError);
});

it('releases the shared image deadline and rejects empty image URLs immediately', async () => {
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  Object.defineProperty(image, 'href', { get: () => ({ baseVal: image.getAttribute('href') }) });
  jest.useFakeTimers();
  try {
    image.setAttribute('href', 'blob:test');

    const ready = waitForHrefTransformation([image]);

    image.setAttribute('href', 'data:image/png;base64,AA==');
    await expect(ready).resolves.toBeUndefined();
    expect(jest.getTimerCount()).toBe(0);
    image.setAttribute('href', 'data:,');
    await expect(waitForHrefTransformation([image])).rejects.toThrow('Invalid empty image');
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});
