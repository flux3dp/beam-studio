import { bitmapModel, materialMask, paintBitmap, physicalSize } from './bitmap';

describe('image stamp size', () => {
  const image = () => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'image');

    element.setAttribute('width', '321.5');
    element.setAttribute('height', '143');

    return element;
  };

  it('uses the selected image edges after a crop and rejects invalid dimensions', () => {
    const cropped = image();

    expect(physicalSize(cropped)).toEqual({ height: 14.3, width: 32.15 });
    cropped.setAttribute('width', '0');
    expect(physicalSize(cropped)).toBeNull();
    cropped.removeAttribute('width');
    expect(physicalSize(cropped)).toBeNull();
  });

  it('measures scaled local axes without including rotation, placement or document zoom', () => {
    const selected = image();
    const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const transform = { a: 0, b: 8, c: -2, d: 0, e: 120, f: 350 };
    const multiply = jest.fn(() => ({ a: 0, b: 2, c: -0.5, d: 0, e: 30, f: 87.5 }));

    root.id = 'svgcontent';
    root.appendChild(selected);
    Object.assign(root, { getCTM: () => ({ inverse: () => ({ multiply }) }) });
    Object.assign(selected, { getCTM: () => transform });

    expect(physicalSize(selected)).toEqual({ height: 7.15, width: 64.3 });
    expect(multiply).toHaveBeenCalledWith(transform);
  });
});

const artwork = (flipHorizontal: boolean) => ({
  face: { flipHorizontal, read: jest.fn(() => document.createElement('canvas')) },
  mm: { height: 10, width: 20 },
  pixels: { height: 81, width: 121 },
});

describe('filtered bitmap surface', () => {
  it('retains the white material, bevel grays and white backing beneath transparent pixels', () => {
    const pixels = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 87, 87, 87, 255, 0, 0, 0, 0, 0, 0, 0, 128]);

    materialMask(pixels);

    expect(Array.from(pixels.filter((_, i) => i % 4 === 3))).toEqual([0, 255, 87, 255, 127]);
  });

  it.each([true, false])('matches the export crop and reflects the impression once with flip %s', (flip) => {
    const stamp = artwork(flip);
    const die = bitmapModel(stamp);
    const ink = document.createElement('canvas');

    paintBitmap(ink, stamp, 'paper');
    expect(stamp.face.read).toHaveBeenCalledTimes(2);
    expect(die.outline.map((p) => p.toArray())).toEqual([
      [-10, -5, 0],
      [10, -5, 0],
      [10, 5, 0],
      [-10, 5, 0],
    ]);

    for (const [canvas, mirrored] of [
      [die.surface, flip],
      [ink, !flip],
    ] as const) {
      const context = canvas.getContext('2d')!;

      expect(canvas.width).toBe(1024);
      expect(canvas.height).toBe(512);
      expect(context.drawImage).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), 0, 0, 121, 81, 0, 0, 1024, 512);

      if (mirrored) {
        expect(context.translate).toHaveBeenCalledWith(1024, 0);
        expect(context.scale).toHaveBeenCalledWith(-1, 1);
      } else {
        expect(context.scale).not.toHaveBeenCalled();
      }
    }
  });
});
