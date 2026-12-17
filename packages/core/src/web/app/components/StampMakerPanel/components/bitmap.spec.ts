import { bitmapModel, paintBitmap, paintProof, physicalSize } from './bitmap';
import { sampleContact } from './contact';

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

const artwork = () => ({
  canvas: document.createElement('canvas'),
  contact: new Uint8ClampedArray([180, 255, 0, 0, 0, 0, 0, 120]),
  mm: { height: 10, width: 20 },
  pixels: { height: 2, width: 4 },
});

describe('processed bitmap surface', () => {
  it('uses the padded physical rectangle and reads the final height image without a second reflection', () => {
    const stamp = artwork();
    const model = bitmapModel(stamp);
    const ctx = model.surface.getContext('2d')!;

    expect(model.outline.map((p) => p.toArray())).toEqual([
      [-10, -5, 0],
      [10, -5, 0],
      [10, 5, 0],
      [-10, 5, 0],
    ]);
    expect(ctx.drawImage).toHaveBeenCalledWith(stamp.canvas, 0, 0, 4, 2);
    expect(ctx.scale).not.toHaveBeenCalled();
    expect(ctx.getImageData).toHaveBeenCalledTimes(1);
    expect(model.drawRelief).toBeDefined();
  });

  it('limits the height grid independently of the physical aspect ratio', () => {
    const model = bitmapModel({ ...artwork(), pixels: { height: 2400, width: 3200 } });

    expect(model.surface).toMatchObject({ height: 960, width: 1280 });
    expect(model).toMatchObject({ height: 10, width: 20 });
  });

  it('reads only contact coverage for the impression and reverses the die exactly once', () => {
    const stamp = artwork();
    const ink = document.createElement('canvas');
    const ctx = ink.getContext('2d')!;

    paintBitmap(ink, stamp);
    expect(stamp.canvas.getContext('2d')!.getImageData).not.toHaveBeenCalled();
    expect(ink).toMatchObject({ height: 640, width: 1280 });

    const image = jest.mocked(ctx.putImageData).mock.calls[0][0];
    const alpha = (x: number, y: number) => image.data[4 * (y * image.width + x) + 3];

    expect([0, 320, 640, 960].map((x) => alpha(x, 0))).toEqual([0, 0, 255, 180]);
    expect([0, 320, 640, 960].map((x) => alpha(x, 639))).toEqual([120, 0, 0, 0]);
  });
});

it('prints the full contact mask on white once, without resampling, tint or grain', () => {
  const canvas = document.createElement('canvas');
  const stamp = { ...artwork(), mm: { height: 10, width: 10 } };

  paintProof(canvas, stamp);
  expect(canvas).toMatchObject(stamp.pixels);

  const image = jest.mocked(canvas.getContext('2d')!.putImageData).mock.calls[0][0];

  expect(Array.from(image.data)).toEqual(
    [255, 255, 0, 75, 135, 255, 255, 255].flatMap((gray) => [gray, gray, gray, 255]),
  );
  expect(stamp.canvas.getContext('2d')!.getImageData).not.toHaveBeenCalled();
});

describe('contact previews', () => {
  it.each([false, true])('preserves alternating single-pixel strokes (inverted: %s)', (inverted) => {
    const pixels = { height: 200, width: 10240 };
    const contact = new Uint8ClampedArray(pixels.width * pixels.height);

    for (let x = inverted ? 1 : 0; x < contact.length; x += 2) contact[x] = 255;

    const stamp = { ...artwork(), contact, mm: { height: 2, width: 102.4 }, pixels };
    const ink = document.createElement('canvas');

    paintBitmap(ink, stamp);
    expect(ink).toMatchObject({ height: 25, width: 1280 });

    const image = jest.mocked(ink.getContext('2d')!.putImageData).mock.calls[0][0];

    expect(image.data.every((value, i) => i % 4 !== 3 || value === 128)).toBe(true);

    const thumbnail = sampleContact(stamp, 336, 7);

    expect(thumbnail.every((value) => value >= 123 && value <= 132)).toBe(true);
  });

  it('splits boundary pixels by area on both axes before rounding', () => {
    const contact = new Uint8ClampedArray([255, 0, 0, 0, 255, 0, 0, 0, 0]);
    const pixels = { height: 3, width: 3 };

    expect(Array.from(sampleContact({ contact, pixels }, 2, 2))).toEqual([142, 28, 28, 28]);
  });

  it('averages the shrinking axis and repeats nearest neighbours on the expanding axis', () => {
    const contact = new Uint8ClampedArray([10, 20, 30, 120, 150, 180]);

    expect(Array.from(sampleContact({ contact, pixels: { height: 2, width: 3 } }, 1, 5))).toEqual([
      20, 20, 150, 150, 150,
    ]);
    expect(Array.from(sampleContact({ contact, pixels: { height: 3, width: 2 } }, 5, 1))).toEqual([
      63, 63, 107, 107, 107,
    ]);
  });
});
