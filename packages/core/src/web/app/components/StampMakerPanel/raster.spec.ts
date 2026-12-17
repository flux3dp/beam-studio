import {
  assertRasterSize,
  compactSource,
  fitRaster,
  fitWithPadding,
  placement,
  renderStamp,
  type Size,
  type StampRaster,
} from './raster';
import type { StampOptions } from './store/types';

const settings: StampOptions = {
  bevelRadius: 0,
  binary: true,
  horizontalFlip: false,
  inverted: true,
  margin: 0,
  profile: 'linear',
  threshold: 128,
  widening: 0,
};

function source(width: number, height: number, mm: Size, dots: number[]) {
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);

  for (const dot of dots) rgba.fill(0, dot * 4, dot * 4 + 3);

  return { mm, pixels: { height, width }, rgba };
}

function draw(rows: string[], options: Partial<StampOptions> = {}, mm?: Size) {
  const width = rows[0].length;
  const height = rows.length;
  const dots = [...rows.join('')].flatMap((c, i) => (c === '#' ? [i] : []));

  return renderStamp(source(width, height, mm ?? { height: height / 10, width: width / 10 }, dots), {
    ...settings,
    ...options,
  });
}

function value(result: StampRaster, x: number, y: number, channel: 'contact' | 'gray' = 'gray') {
  return result[channel][(y + result.padding.y) * result.pixels.width + x + result.padding.x];
}

describe('stamp artwork', () => {
  it('adds physical padding on every edge without scaling or consuming existing whitespace', () => {
    const rows = ['...', '.#.', '...'];
    const mm = { height: 1.5, width: 0.75 };
    const clear = draw(rows, { paddingWidth: 0.5 }, mm);
    const raised = draw(rows, { paddingInk: true, paddingWidth: 0.5 }, mm);

    expect(clear.padding).toEqual({ x: 2, y: 1 });
    expect(clear.mm).toEqual({ height: 2.5, width: 1.75 });
    expect(clear.inkSize).toEqual({ height: 0.5, width: 0.25 });
    expect(raised.inkSize).toEqual(raised.mm);
    expect(raised.contact[0]).toBe(255);
    expect(clear.contact[0]).toBe(0);
    expect(value(raised, 0, 0, 'contact')).toBe(0);
    expect(value(raised, 1, 1, 'contact')).toBe(255);
    expect(draw(rows, { paddingInk: true })).toEqual(draw(rows));
  });

  it('keeps a one-pixel frame separate from widening and refuses a blank low-relief source', () => {
    const options = { paddingInk: true, paddingWidth: 0.1, widening: 0.1 };
    const result = draw(['.....', '.....', '..#..', '.....', '.....'], options);

    expect(value(result, -1, 0, 'contact')).toBe(255);
    expect(value(result, 0, 0, 'contact')).toBe(0);

    const low = source(3, 3, { height: 0.3, width: 0.3 }, []);

    low.rgba.fill(235, 16, 19);
    expect(renderStamp(low, { ...settings, ...options, binary: false }).blank).toBe(true);
  });

  it('adds the required shoulder and minimum clearance outside an inked frame', () => {
    const result = draw(['...', '.#.', '...'], { bevelRadius: 0.1, margin: 0.1, paddingInk: true, paddingWidth: 0.2 });

    expect(result.padding).toEqual({ x: 4, y: 4 });
    expect(value(result, -2, 1, 'contact')).toBe(255);
    expect(value(result, -3, 1)).toBeGreaterThan(0);
    expect(value(result, -3, 1, 'contact')).toBe(0);
    expect(value(result, -4, 1)).toBe(0);
    expect(draw(['...'], { paddingInk: true, paddingWidth: 0.2 }).blank).toBe(true);
    expect(() => draw(['.#.'], { paddingWidth: Infinity })).toThrow(RangeError);
  });

  it('measures ink after widening, ignoring slopes, margins and mirroring', () => {
    const rows = ['.#...', '.....', '..#..'];
    const mm = { height: 1.5, width: 1.25 };
    const result = draw(rows, { bevelRadius: 0.5, horizontalFlip: true, margin: 1 }, mm);

    expect(result.inkSize).toEqual({ height: 1.5, width: 0.5 });
    expect(draw(rows, { widening: 0.25 }, mm).inkSize).toEqual({ height: 1.5, width: 1 });
    expect(draw(['....']).inkSize).toBeUndefined();
  });

  it('composites over white, uses a strict threshold, then inverts and mirrors exactly once', () => {
    const input = source(4, 1, { height: 1, width: 4 }, []);

    input.rgba.set([0, 0, 0, 0, 179, 179, 179, 255, 180, 180, 180, 255, 0, 0, 0, 128]);

    const original = input.rgba.slice();
    const result = renderStamp(input, { ...settings, horizontalFlip: true, threshold: 180 });

    expect([...result.gray]).toEqual([255, 0, 255, 0]);
    expect(result.contact).toEqual(result.gray);
    expect(input.rgba).toEqual(original);
    expect([...renderStamp(input, { ...settings, inverted: false, threshold: 180 }).gray]).toEqual([255, 0, 255, 0]);
    expect([...renderStamp(input, { ...settings, threshold: 1 }).gray]).toEqual([0, 0, 0, 0]);
    expect([...renderStamp(input, { ...settings, threshold: 255 }).gray]).toEqual([0, 255, 255, 255]);
  });

  it('retains grayscale detail and varying contact intensity independently of threshold', () => {
    const input = source(4, 1, { height: 1, width: 4 }, []);

    input.rgba.set([0, 0, 0, 255, 80, 80, 80, 255, 0, 0, 0, 200, 186, 186, 186, 255]);

    const result = renderStamp(input, { ...settings, binary: false, threshold: 1 });

    expect([...result.gray]).toEqual([255, 175, 200, 69]);
    expect(result.contact[1]).toBeGreaterThan(0);
    expect(result.contact[1]).toBeLessThan(result.contact[2]);
    expect(result.contact[3]).toBe(0);
    expect(result.blank).toBe(false);
  });

  it('mirrors both channels exactly even for ties between different grayscale peaks', () => {
    const input = source(4, 1, { height: 0.1, width: 0.4 }, [0]);

    input.rgba.set([60, 60, 60, 255], 8);

    const options = { ...settings, bevelRadius: 0.2, binary: false, widening: 0.1 };
    const original = renderStamp(input, options);
    const mirrored = renderStamp(input, { ...options, horizontalFlip: true });

    for (const key of ['gray', 'contact'] as const) {
      const width = original.pixels.width;

      for (let start = 0; start < original[key].length; start += width) {
        expect(mirrored[key].slice(start, start + width)).toEqual(original[key].slice(start, start + width).reverse());
      }
    }
  });

  it('reports empty, uniform and erased art even when generated padding or thinning adds contrast', () => {
    expect(draw(['...'], { margin: 1 }).blank).toBe(true);
    expect(draw(['###'], { bevelRadius: 0.5 }).blank).toBe(true);
    expect(draw(['###', '###', '###'], { widening: -0.1 }).blank).toBe(true);
    expect(draw(['.#.'], { widening: -0.1 }).blank).toBe(true);
    expect(draw(['.#.'], { widening: 0.1 }).blank).toBe(true);
    expect(draw(['.#.']).blank).toBe(false);
  });
});

describe('physical reach and contact', () => {
  it.each([1, 2])('matches the mm width on all four edges at %d× resolution', (scale) => {
    const w = 480 * scale;
    const h = 300 * scale;
    const input = source(w, h, { height: 30, width: 48 }, [0, w * h - 1]);
    const result = renderStamp(input, { ...settings, bevelRadius: 0.5 });

    expect(result.mm).toEqual({ height: 31, width: 49 });
    expect(result.pixels).toEqual({ height: 310 * scale, width: 490 * scale });
    expect(result.padding).toEqual({ x: 5 * scale, y: 5 * scale });
    expect(result.blank).toBe(false);

    for (const [x, y, dx, dy] of [
      [0, 0, -1, 0],
      [0, 0, 0, -1],
      [w - 1, h - 1, 1, 0],
      [w - 1, h - 1, 0, 1],
    ]) {
      expect(value(result, x, y, 'contact')).toBe(255);
      expect(value(result, x + dx, y + dy, 'contact')).toBe(0);
      expect(value(result, x + dx * scale * 5, y + dy * scale * 5)).toBeGreaterThan(0);
    }
  });

  it('counts existing clear space, symmetric expansion, and a completely flat outer margin', () => {
    const rows = ['.....', '.....', '.#...', '.....', '.....'];

    expect(draw(rows).padding).toEqual({ x: 0, y: 0 });
    expect(draw(rows, { bevelRadius: 0.1 }).padding).toEqual({ x: 0, y: 0 });

    const result = draw(rows, { bevelRadius: 0.1, margin: 0.1 });

    expect(result.padding).toEqual({ x: 1, y: 0 });
    expect(value(result, 0, 2)).toBeGreaterThan(0);
    expect(value(result, -1, 2)).toBe(0);
    expect(value(result, 5, 2)).toBe(0);
    expect(draw(rows, { margin: 0.2 }).padding).toEqual(result.padding);
  });

  it('keeps low gray relief inside a flat margin without treating it as an inked stroke', () => {
    const input = source(7, 7, { height: 0.7, width: 0.7 }, [24]);

    for (let y = 0; y < 7; y++) {
      for (const x of [0, 1, 5, 6]) {
        const i = (7 * y + x) * 4;

        input.rgba.fill(x === 0 || x === 6 ? 140 : 210, i, i + 3);
      }
    }

    const result = renderStamp(input, { ...settings, bevelRadius: 0.1, binary: false, margin: 0.2 });

    expect(result.padding).toEqual({ x: 2, y: 2 });
    expect(Array.from({ length: 11 }, (_, i) => value(result, i - 2, 3))).toEqual([
      0, 0, 115, 45, 128, 255, 128, 45, 115, 0, 0,
    ]);
    expect(result.contact.filter(Boolean)).toHaveLength(1);
  });

  it('gives subpixel widths partial coverage without changing the print', () => {
    const result = draw(['#..'], { bevelRadius: 0.02, margin: 0.01 });

    expect(result.padding).toEqual({ x: 2, y: 2 });
    expect(value(result, -2, 0)).toBe(0);
    expect(value(result, -1, 0)).toBeGreaterThan(0);
    expect(value(result, -1, 0)).toBeLessThan(128);
    expect(value(result, -1, 0, 'contact')).toBe(0);
  });

  it('widens before applying the slope and leaves the proof independent of profile', () => {
    const render = (profile: StampOptions['profile']) =>
      draw(['#....'], { bevelRadius: 0.3, margin: 0.1, profile, widening: 0.1 });
    const linear = render('linear');
    const broad = render('broad');
    const steep = render('steep');

    expect(linear.padding).toEqual({ x: 5, y: 5 });
    expect(linear.contact).toEqual(broad.contact);
    expect(linear.contact).toEqual(steep.contact);
    expect(value(linear, -1, 0, 'contact')).toBe(255);
    expect(value(linear, -2, 0, 'contact')).toBe(0);
    expect(value(linear, -1, 0)).toBe(255);
    expect(value(linear, -2, 0)).toBeGreaterThan(value(linear, -3, 0));
    expect(value(linear, -3, 0)).toBeGreaterThan(value(linear, -4, 0));
    expect(value(linear, -5, 0)).toBe(0);
    expect(value(broad, -3, 0)).toBeGreaterThan(value(linear, -3, 0));
    expect(value(steep, -3, 0)).toBeLessThan(value(linear, -3, 0));
  });

  it('erodes against both a counter and the outer crop before calculating clearance', () => {
    const result = draw(['#####', '#####', '##.##', '#####', '#####'], { bevelRadius: 0.1, widening: -0.1 });

    expect(result.padding).toEqual({ x: 0, y: 0 });
    expect([...result.contact].flatMap((tone, i) => (tone ? [i] : []))).toEqual([6, 8, 16, 18]);
    expect(value(result, 2, 1)).toBeGreaterThan(0);
    expect(result.blank).toBe(false);
  });

  it('matches a brute-force Euclidean dilation for disjoint features at unequal pitches', () => {
    const dots = [4, 18, 22, 55];
    const input = source(9, 7, { height: 1.4, width: 0.9 }, dots);
    const result = renderStamp(input, { ...settings, widening: 0.36 });

    expect(result.padding).toEqual({ x: 3, y: 1 });

    for (let y = -1; y < 8; y++) {
      for (let x = -3; x < 12; x++) {
        const inside = dots.some((i) => Math.hypot((x - (i % 9)) * 0.1, (y - Math.floor(i / 9)) * 0.2) <= 0.36);

        expect(value(result, x, y, 'contact')).toBe(inside ? 255 : 0);
      }
    }
  });
});

describe('placement and limits', () => {
  it('grows in local coordinates, retaining the center for an image with scale and rotation', () => {
    const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    const transform = 'rotate(37 110 120) matrix(2 0 0 0.5 0 0)';

    image.setAttribute('transform', transform);
    image.setAttribute('width', '20');
    image.setAttribute('height', '40');
    image.setAttribute('x', '100');
    image.setAttribute('y', '100');

    const input = source(8, 8, { height: 2, width: 4 }, [0]);

    expect(placement(image, renderStamp(input, settings))).toEqual({});

    const raster = renderStamp(input, { ...settings, bevelRadius: 1 });

    expect(raster.padding).toEqual({ x: 2, y: 4 });
    expect(placement(image, raster)).toEqual({ height: 80, width: 30, x: 95, y: 80 });
    expect(image.getAttribute('transform')).toBe(transform);
    expect(image.getAttribute('width')).toBe('20');
    image.removeAttribute('width');
    expect(() => placement(image, raster)).toThrow(RangeError);
  });

  it('reuses only luminance across worker edits and leaves the source unmodified', () => {
    const input = source(20, 10, { height: 1, width: 2 }, [4, 5, 6]);
    const compact = compactSource(input);
    const first = renderStamp(compact, settings);

    expect(compact.gray.byteLength).toBe(input.rgba.byteLength / 4);
    expect(first).toEqual(renderStamp(input, settings));
    renderStamp(compact, { ...settings, inverted: false, widening: 0.1 });
    expect(renderStamp(compact, settings)).toEqual(first);
  });

  it('fits both pixel budgets with one scale factor and leaves small images unchanged', () => {
    expect(fitRaster({ height: 300, width: 480 })).toEqual({ height: 300, width: 480 });
    expect(fitRaster({ height: 400, width: 32768 })).toEqual({ height: 200, width: 16384 });

    const fitted = fitRaster({ height: 4000, width: 6000 });

    expect(fitted.width / fitted.height).toBeCloseTo(1.5, 3);
    expect(fitted.width * fitted.height).toBeLessThanOrEqual(16777216);
    expect(() => fitRaster({ height: 0, width: 400 })).toThrow(RangeError);
  });

  it('reserves whole pixels for an inked border, shoulder and margin on both axes', () => {
    const input = { mm: { height: 20, width: 30 }, pixels: { height: 3200, width: 4800 } };
    const options = { ...settings, bevelRadius: 0.35, margin: 1.2, paddingInk: true, paddingWidth: 2 };
    const { height, width } = fitWithPadding(input, options);
    const size = (n: number, mm: number) =>
      n + 2 * [0.35, 1.2, 2].reduce((sum, value) => sum + Math.ceil((n * value) / mm), 0);

    expect(width / height).toBeCloseTo(1.5, 3);
    expect(size(height, 20) * size(width, 30)).toBeLessThanOrEqual(16777216);
    expect(fitWithPadding(input, settings)).toBe(input.pixels);
  });

  it('resamples the source before adding padding without changing the physical scale or centre', () => {
    const input = source(16000, 10, { height: 0.1, width: 160 }, [8000, 8001, 8002]);
    const raster = renderStamp(input, { ...settings, paddingWidth: 3 });
    const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

    image.setAttribute('width', '1600');
    image.setAttribute('height', '1');

    const bounds = placement(image, raster);

    expect(raster.blank).toBe(false);
    expect(raster.pixels.width).toBeLessThanOrEqual(16384);
    expect(raster.mm.width).toBeCloseTo(166, 1);
    expect(raster.mm.height).toBeCloseTo(6.1, 1);
    expect(bounds.x + bounds.width / 2).toBeCloseTo(800);
    expect(bounds.y + bounds.height / 2).toBeCloseTo(0.5);
  });

  it('rejects impossible input and excessive growth before allocating the result', () => {
    assertRasterSize({ height: 4096, width: 4096 });
    expect(() => assertRasterSize({ height: 1, width: 16385 })).toThrow(RangeError);
    expect(() => assertRasterSize({ height: 4097, width: 4096 })).toThrow(RangeError);
    expect(() => assertRasterSize({ height: 2, width: 1.5 })).toThrow(RangeError);
    expect(() => draw(['.#'], {}, { height: 1, width: 0 })).toThrow(RangeError);
    expect(() => draw(['.#'], { bevelRadius: 10 }, { height: 1, width: 0.00001 })).toThrow(RangeError);
    expect(() => draw(['.#'], { widening: Number.NaN })).toThrow(RangeError);
  });
});
