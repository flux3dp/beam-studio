import paper from 'paper';

import { buildStack, defaults } from './build';
import type { Raster } from './contours';
import { cutPlanes } from './tones';

const artwork = (tone: (x: number, y: number) => number): Raster => {
  const width = 120;
  const height = 80;
  const pixels = Uint8Array.from({ length: width * height }, (_, i) => tone(i % width, Math.floor(i / width)));

  return { adaptive: true, height, pixels, width };
};

function stack(raster: Raster, invert = false, smoothing = 1) {
  const result = buildStack(raster, { ...defaults, invert, smoothing }, 'Sheet');

  if (typeof result === 'string') throw new Error(result);

  return result;
}

describe('Adaptive tone separation', () => {
  beforeAll(() => paper.setup(document.createElement('canvas')));

  test('spends a spare sheet on a substantial anchored foreground instead of a thin tonal fringe', () => {
    const image = artwork((x, y) => {
      if (y >= 65 || (x > 94 && y > 12 && y < 50)) return 0;

      if (y === 63 || y === 64) return 42;

      if (y > 38) return 124;

      return y > 20 ? 202 : 255;
    });
    const planes = Array.from(cutPlanes(image, 5, false, 0, 0, true));
    const tower = 30 * image.width + 104;
    const wave = 70 * image.width + 104;

    expect(planes).toHaveLength(4);
    expect(planes.slice(-2).map(({ pixels }) => [pixels[tower], pixels[wave]])).toEqual([
      [1, 0],
      [0, 1],
    ]);
    expect(stack(image).bridges).toBe(0);
    expect(Array.from(cutPlanes(image, 5, false, 0, 0)).at(-1)?.pixels[tower]).toBe(1);
  });

  test('does not split a connected subject or turn isolated accents into sheets', () => {
    const image = artwork((x, y) => {
      if (y > 60 || (x > 100 && y > 40) || (x > 32 && x < 45 && y > 22 && y < 32)) return 0;

      return y > 20 ? 125 : 255;
    });

    expect(Array.from(cutPlanes(image, 6, false, 0, 0, true))).toHaveLength(2);
    expect(buildStack(image, { ...defaults, detail: -1 }, '')).toBe('size');
  });

  test('recovers narrow-range poster colours without altering authored samples', () => {
    const image = artwork((x) => 96 + Math.floor(x / 24) * 10);
    const result = stack(image);

    expect(result.pages).toHaveLength(5);
    expect(result.bridges).toBe(0);
    expect(result.heightMm).toBeCloseTo(104);
    expect(result.parts.map(({ position }) => position[2])).toEqual([1.5, 4.5, 7.5, 10.5, 13.5]);
    expect(stack({ ...image, adaptive: false }).pages).toHaveLength(2);

    for (const [i, page] of result.pages.slice(1).entries()) {
      const aperture = new paper.Path({ insert: false, pathData: result.cut[page[0]] });

      expect(aperture.closed).toBe(true);
      expect(aperture.bounds.left).toBeCloseTo(80 + (4 - i) * 264, -1);
      expect(aperture.bounds.right).toBe(1400);
      expect(aperture.bounds.top).toBe(80);
      expect(aperture.bounds.bottom).toBe(960);
    }
  });

  test.each([0, 1, 2])('does not assign sheets to a blurred two-colour edge at detail level %i', (smoothing) => {
    const binary = artwork((x) => (x < 60 ? 0 : 255));
    const antialiased = artwork((x, y) => {
      const delta = x - 60 + Math.sin(y / 14) * 32;

      return Math.round(Math.max(0, Math.min(255, 128 + 110 * delta)));
    });

    expect(stack(binary, false, smoothing).pages).toHaveLength(2);
    expect(stack(antialiased, true, smoothing).pages).toHaveLength(2);
  });

  test('rejects flat art with compression noise or a lone bright pixel', () => {
    const image = artwork((x, y) => (x === 40 && y === 30 ? 255 : 111 + ((x + y) % 5)));

    expect(buildStack(image, defaults, '')).toBe('flat');
  });

  test('recovers a small isolated subject when the background dominates the histogram', () => {
    const image = artwork((x, y) => (x >= 50 && x < 56 && y >= 45 && y < 51 ? 0 : 255));
    const result = stack(image);

    expect(result.pages).toHaveLength(2);
    expect(result.bridges).toBe(1);
  });

  test('reverses the tone order, respects adjustments and preserves the source pixels', () => {
    const image = artwork((x) => 60 + x);
    const inverse = artwork((x) => 195 - x);
    const original = image.pixels.slice();
    const areas = (shift: number) =>
      Array.from(cutPlanes(image, 5, false, shift, 2), ({ pixels }) => pixels.reduce((sum, p) => sum + p, 0));

    expect(stack(image, true)).toEqual(stack(inverse));
    expect(areas(-40)).toHaveLength(4);

    const middle = areas(0);
    const high = areas(40);

    areas(-40).forEach((area, i) => {
      expect(area).toBeLessThan(middle[i]);
      expect(middle[i]).toBeLessThan(high[i]);

      if (i) expect(high[i]).toBeLessThan(high[i - 1]);
    });
    expect(image.pixels).toEqual(original);
  });

  test('keeps interpolated arcs and a repaired island closed and simple', () => {
    const image = artwork((x, y) => Math.min(255, Math.round(Math.hypot(x - 60, y - 40) * 8)));
    const result = stack(image);

    expect(result.bridges).toBeGreaterThan(0);

    for (const page of result.pages.slice(1)) {
      for (const k of page.slice(0, -3)) {
        const path = new paper.Path({ insert: false, pathData: result.cut[k] });

        expect(path.closed).toBe(true);
        expect(path.getIntersections(path)).toHaveLength(0);
      }
    }
  });

  test('reduces radial error on a circular aperture without moving the border', () => {
    const radius = 29.44;
    const image = artwork((x, y) =>
      Math.round(Math.max(0, Math.min(255, 128 + (radius - Math.hypot(x - 60, y - 40)) * 114))),
    );
    const error = (adaptive: boolean) => {
      const result = buildStack({ ...image, adaptive }, { ...defaults, layers: 2, pin: 0 }, 'Sheet');

      if (typeof result === 'string') throw new Error(result);

      const curve = new paper.Path({ insert: false, pathData: result.cut[1] });
      const unit = (1480 - 2 * 80) / image.width;
      let sum = 0;

      for (let i = 0; i < 360; i++) {
        const p = curve.getPointAt((curve.length * i) / 360);
        const r = Math.hypot((p.x - 80) / unit - 60.5, (p.y - 80) / unit - 40.5);

        sum += (r - radius) ** 2;
      }

      return Math.sqrt(sum / 360);
    };

    expect(error(true)).toBeLessThan(error(false));
    expect(error(true)).toBeLessThan(0.09);
  });
});
