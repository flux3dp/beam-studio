import NS from '@core/app/constants/namespaces';

const mockLoad = jest.fn();

jest.mock('@core/helpers/image/previewImage', () => ({ loadPreviewImage: (src: string) => mockLoad(src) }));
jest.mock('@core/helpers/image/embedImageBlobs', () => ({ embedImageBlobs: jest.fn() }));

import { frame, renderThumbnail } from './render';

const identity = { a: 1, b: 0, c: 0, d: 1 };

describe('thumbnail rendering', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.replaceChildren();
  });

  test('centers horizontal and vertical lines without dividing by their short side', () => {
    expect(frame({ height: 0, width: 30, x: -5, y: 20 }, identity, 10)).toEqual([2, 0, 0, 2, 20, 0]);
    expect(frame({ height: 60, width: 0, x: 5, y: -10 }, identity, 10)).toEqual([1, 0, 0, 1, 35, 20]);
    expect(frame({ height: 0, width: 0, x: 0, y: 0 }, identity, 10)).toBeNull();
  });

  test('keeps rotation, reflection and aspect ratio in an 80 px square', () => {
    const box = { height: 20, width: 40, x: 0, y: 0 };

    expect(frame(box, { a: 0, b: 1, c: -1, d: 0 }, 0)).toEqual([0, 2, -2, 0, 60, 0]);
    expect(frame(box, { ...identity, a: -1 }, 0)).toEqual([-2, 0, 0, 2, 80, 20]);
  });

  test('large imported assemblies fall back before a clone or bounds read', async () => {
    const group = document.createElementNS(NS.SVG, 'g');

    group.innerHTML = '<rect/>'.repeat(1600);
    await expect(renderThumbnail(group)).resolves.toBeNull();
  });

  test('uses the original local photo for bitmap instances and never fetches remote artwork', async () => {
    document.body.innerHTML =
      '<svg><defs><symbol id="photo" data-bitmap="1"><image href="blob:gray"/></symbol></defs>' +
      '<use href="#photo" data-bitmap="1"/></svg>';

    const source = document.querySelector('image')!;
    const element = document.querySelector('use')!;
    const bounds = { height: 20, width: 40, x: 0, y: 0 };

    Object.assign(element, { getBBox: () => bounds, transform: { baseVal: { numberOfItems: 0 } } });
    source.setAttribute('origImage', 'https://example.com/sample.jpg');
    expect(await renderThumbnail(element)).toBeNull();
    expect(mockLoad).not.toHaveBeenCalled();

    source.setAttribute('origImage', 'blob:original');
    mockLoad.mockResolvedValue(new Image());

    const before = element.outerHTML;
    const pixels = new ImageData(80, 80);

    pixels.data[3] = 255;
    jest.spyOn(CanvasRenderingContext2D.prototype, 'getImageData').mockReturnValue(pixels);

    expect(await renderThumbnail(element)).toEqual({ monochrome: false, src: expect.any(String) });
    expect(mockLoad).toHaveBeenCalledWith('blob:original');
    expect(element.outerHTML).toBe(before);
  });
});
