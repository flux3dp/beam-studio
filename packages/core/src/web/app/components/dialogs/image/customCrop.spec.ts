import { centerCrop, customPixelSize, moveCrop, resizeCrop, setCropLocked, startCustomCrop } from './customCrop';

const bounds = { height: 540, width: 780, x: 22, y: 11 };
const pixelSize = { height: 1, width: 1 };
const original = startCustomCrop(bounds, bounds, pixelSize);

describe('custom crop geometry', () => {
  it('allows a uniform image and excludes transformed placements, shared uses and 3D projections', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    svg.innerHTML = '<g><image width="1560" height="1080"/></g>';

    const image = svg.querySelector('image')!;

    expect(customPixelSize(image, bounds)).toEqual({ height: 2, width: 2 });

    for (const transform of ['rotate(30)', 'scale(-1,1)', 'skewX(10)']) {
      image.parentElement!.setAttribute('transform', transform);
      expect(customPixelSize(image, bounds)).toBeNull();
    }

    image.parentElement!.removeAttribute('transform');
    image.setAttribute('transform', 'rotate(90)');
    expect(customPixelSize(image, bounds)).toBeNull();
    image.removeAttribute('transform');
    image.setAttribute('data-stl-photo', '1');
    expect(customPixelSize(image, bounds)).toBeNull();
    image.removeAttribute('data-stl-photo');
    image.setAttribute('height', '1100');
    expect(customPixelSize(image, bounds)).toBeNull();
    svg.innerHTML = '<use data-bitmap="1" width="1560" height="1080"/>';

    expect(customPixelSize(svg.firstElementChild as SVGImageElement, bounds)).toBeNull();
  });

  it('refits the original request to single pixels after unlocking the aspect ratio', () => {
    const crop = resizeCrop(resizeCrop(original, 'width', 150), 'height', 100);
    const locked = resizeCrop(setCropLocked(crop, true), 'width', 139);

    expect(locked.box.width).toBe(138);
    expect(setCropLocked({ ...locked, accepted: true }, false)).toMatchObject({
      accepted: false,
      box: { height: 93, width: 139 },
    });
  });

  it('keeps the mathematical center across even and odd widths at a staged offset', () => {
    let crop = original;

    for (let i = 0; i < 10; i++) {
      crop = resizeCrop(crop, 'width', 451);
      expect(crop.box.x).toBe(187);
      crop = resizeCrop(crop, 'width', 450);
      expect(crop.box.x).toBe(187);
      expect(crop.center).toEqual({ x: 412, y: 281 });
    }

    expect(moveCrop(crop, -500, 0).box.x).toBe(22);
    expect(moveCrop(crop, 500, 0).box.x).toBe(352);
  });

  it('uses the closest exact 3:2 multiple and keeps it when unlocked and dragged', () => {
    const crop = resizeCrop({ ...original, ratio: 1.5 }, 'width', 451);

    expect(crop.requested.height).toBeCloseTo(300.6667);
    expect(crop.box).toEqual({ height: 300, width: 450, x: 187, y: 131 });
    expect(crop.rounded).toBe(true);

    const moved = moveCrop({ ...crop, accepted: true, ratio: null }, 3, -8);

    expect(moved.accepted).toBe(true);
    expect(moved.box).toEqual({ height: 300, width: 450, x: 190, y: 123 });
    expect(centerCrop(moved).box).toEqual(crop.box);
  });

  it('lets an approved rounded frame reach the first and last pixel on both axes', () => {
    const crop = resizeCrop(resizeCrop(original, 'width', 600.1), 'height', 500.1);
    const accepted = { ...crop, accepted: true };

    expect(moveCrop(accepted, -1000, -1000).box).toEqual({ height: 500, width: 600, x: 22, y: 11 });
    expect(moveCrop(accepted, 1000, 1000).box).toEqual({ height: 500, width: 600, x: 202, y: 51 });
  });

  it('rejects fractional overflow even when integer rounding would conceal it', () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, 0.99, 780.01]) {
      const crop = resizeCrop(original, 'width', value);

      expect(crop.invalid).toBe(true);
      expect(crop.box).toEqual(bounds);
    }
  });
});

test('custom dimensions work on a normal editor layer with the scene mask', () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  svg.innerHTML = '<g class="layer" clip-path="url(#scene_mask)"><image width="780" height="540"/></g>';

  const image = svg.querySelector('image')!;

  expect(customPixelSize(image, bounds)).toEqual(pixelSize);
  image.parentElement!.setAttribute('clip-path', 'url(#crop)');
  expect(customPixelSize(image, bounds)).toBeNull();
});

test('custom physical dimensions exclude a photo scaled by CSS on an enclosing group', () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  svg.innerHTML = '<g style="transform:scale(3)"><image width="780" height="540"/></g>';
  expect(customPixelSize(svg.querySelector('image')!, bounds)).toBeNull();
});
