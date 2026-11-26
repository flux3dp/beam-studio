const mockUrlToImage = jest.fn();
const mockImageToUrl = jest.fn();

jest.mock('@core/helpers/jimp-helper', () => ({
  imageToUrl: (...args: any[]) => mockImageToUrl(...args),
  urlToImage: (...args: any[]) => mockUrlToImage(...args),
}));

const mockClaheRgba = jest.fn();

jest.mock('@core/helpers/image-edit-panel/clahe', () => ({
  claheRgba: (...args: any[]) => mockClaheRgba(...args),
  getTileGrid: jest.requireActual('@core/helpers/image-edit-panel/clahe').getTileGrid,
}));

import { applyLocalContrast, getLocalContrastTileGrid, LOCAL_CONTRAST_TILE_MM } from './local-contrast';

const createImage = (attrs: Record<string, string>): Element => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, value));

  return element;
};

describe('getLocalContrastTileGrid', () => {
  test('tile is 5 mm', () => {
    expect(LOCAL_CONTRAST_TILE_MM).toBe(5);
  });

  test('derives the grid from the size on the canvas (10 units per mm)', () => {
    // 100 mm x 50 mm
    expect(getLocalContrastTileGrid(createImage({ height: '500', width: '1000' }))).toEqual({ tilesX: 20, tilesY: 10 });
    // 35 mm x 52 mm -> 7 x 10.4
    expect(getLocalContrastTileGrid(createImage({ height: '520', width: '350' }))).toEqual({ tilesX: 7, tilesY: 10 });
  });

  test('rounds to the nearest tile count', () => {
    // 12.4 mm -> 2.48 -> 2; 12.6 mm -> 2.52 -> 3
    expect(getLocalContrastTileGrid(createImage({ height: '126', width: '124' }))).toEqual({ tilesX: 2, tilesY: 3 });
  });

  test('does not depend on the picture resolution, only on the element', () => {
    const element = createImage({ height: '300', width: '600' });
    const grid = getLocalContrastTileGrid(element);

    // The same element is used for the <= 600 px preview and the full-size image.
    expect(getLocalContrastTileGrid(element)).toEqual(grid);
    expect(grid).toEqual({ tilesX: 12, tilesY: 6 });
  });

  test('an image smaller than one tile uses a single tile', () => {
    expect(getLocalContrastTileGrid(createImage({ height: '10', width: '20' }))).toEqual({ tilesX: 1, tilesY: 1 });
  });

  test('a missing or invalid size falls back to one tile', () => {
    expect(getLocalContrastTileGrid(createImage({}))).toEqual({ tilesX: 1, tilesY: 1 });
    expect(getLocalContrastTileGrid(createImage({ height: '-100', width: 'abc' }))).toEqual({ tilesX: 1, tilesY: 1 });
  });

  test('accepts another tile size', () => {
    expect(getLocalContrastTileGrid(createImage({ height: '500', width: '1000' }), 10)).toEqual({
      tilesX: 10,
      tilesY: 5,
    });
  });
});

describe('applyLocalContrast', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('runs CLAHE on the decoded pixels and writes the result back', async () => {
    const data = new Uint8Array([10, 20, 30, 255, 40, 50, 60, 255]);
    const image = { bitmap: { data, height: 1, width: 2 } };

    mockUrlToImage.mockResolvedValue(image);
    mockClaheRgba.mockReturnValue(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]));
    mockImageToUrl.mockResolvedValue('blob:result');

    const result = await applyLocalContrast('blob:source', 2.5, { tilesX: 7, tilesY: 10 });

    expect(result).toBe('blob:result');
    expect(mockUrlToImage).toHaveBeenCalledWith('blob:source');
    expect(mockClaheRgba).toHaveBeenCalledTimes(1);
    expect(mockClaheRgba).toHaveBeenCalledWith(data, 2, 1, { clipLimit: 2.5, tilesX: 7, tilesY: 10 });
    expect(Array.from(data)).toEqual([1, 2, 3, 255, 4, 5, 6, 255]);
    expect(mockImageToUrl).toHaveBeenCalledWith(image);
  });

  test('the same grid is passed whatever the bitmap size', async () => {
    const grid = { tilesX: 12, tilesY: 6 };

    mockClaheRgba.mockImplementation((data: Uint8Array) => new Uint8ClampedArray(data.length));
    mockImageToUrl.mockResolvedValue('blob:result');

    mockUrlToImage.mockResolvedValueOnce({ bitmap: { data: new Uint8Array(600 * 300 * 4), height: 300, width: 600 } });
    await applyLocalContrast('blob:preview', 2, grid);
    mockUrlToImage.mockResolvedValueOnce({
      bitmap: { data: new Uint8Array(1200 * 600 * 4), height: 600, width: 1200 },
    });
    await applyLocalContrast('blob:full', 2, grid);

    expect(mockClaheRgba.mock.calls[0].slice(1)).toEqual([600, 300, { clipLimit: 2, ...grid }]);
    expect(mockClaheRgba.mock.calls[1].slice(1)).toEqual([1200, 600, { clipLimit: 2, ...grid }]);
  });
});
