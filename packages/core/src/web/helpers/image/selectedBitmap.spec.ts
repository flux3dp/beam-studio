import { makeUse, setHref } from '@core/app/svgedit/bitmapInstances/model';

import { trackBitmapProcessing } from './bitmapProcessing';
import { canUseSelectedBitmap, replaceImageToFit, saveProcessedPng } from './selectedBitmap';

const mockMatrix = jest.fn();

jest.mock('@core/app/svgedit/text/curve/model', () => ({ matrixToCanvas: () => mockMatrix() }));

const mockSelection = jest.fn();
const mockCommand = jest.fn();
const mockSave = jest.fn();
const mockMessage = jest.fn();
const mockPop = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ getSelectedElements: () => mockSelection() }));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockMessage(...args) },
  MessageLevel: { ERROR: 2, INFO: 3 },
}));
jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  popById: () => mockPop(),
}));
jest.mock('@core/implementations/dialog', () => ({
  writeFileDialog: (...args: unknown[]) => mockSave(...args),
}));
jest.mock('@core/helpers/image-edit', () => ({
  addBatchCommand: (...args: unknown[]) => mockCommand(...args),
  getImageAttributes: () => ({ isFullColor: false, shading: false, threshold: 128 }),
}));

const display = 'data:image/png;base64,processed';
const replacement = 'data:image/png;base64,padded';
const mockBitmap = { close: jest.fn(), height: 400, width: 400 };
const mockDecode = jest.fn();
const drawImage = jest.fn();
const putImageData = jest.fn();
const png = new Blob(['png'], { type: 'image/png' });
const pick = async () => png;
const saved = jest.fn();
let image: SVGImageElement;
let canvas: HTMLCanvasElement;
const originalDecode = global.createImageBitmap;
const originalObjectUrl = URL.createObjectURL;

beforeEach(() => {
  jest.clearAllMocks();
  mockMatrix.mockReturnValue({ a: 0, b: 1, c: -1, d: 0 });
  global.createImageBitmap = mockDecode.mockResolvedValue(mockBitmap);
  URL.createObjectURL = jest.fn(() => 'blob:padded');
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    canvas = this;

    return {
      drawImage,
      getImageData: () => ({ data: new Uint8ClampedArray([20, 20, 20, 255, 200, 200, 200, 255]) }),
      putImageData,
    } as unknown as CanvasRenderingContext2D;
  });
  jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(png));
  jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(replacement);
  jest.spyOn(global, 'fetch').mockResolvedValue({ blob: pick, ok: true } as Response);
  mockSave.mockImplementation(async (getContent) => saved(await getContent()));
  document.body.innerHTML = `<svg id="svgcontent"><defs/><g class="layer" clip-path="url(#scene_mask)">
    <image width="600" height="400" x="90" y="30" transform="rotate(90)" filter="url(#filter#333333)" />
    <circle r="30" />
  </g></svg>`;
  image = document.querySelector('image')!;
  image.setAttribute('origImage', 'blob:original');
  setHref(image, display);
  mockSelection.mockReturnValue([image]);
});

afterEach(() => {
  jest.restoreAllMocks();
  global.createImageBitmap = originalDecode;
  URL.createObjectURL = originalObjectUrl;
});

const sharedPlacement = () => {
  const use = makeUse(image, 'shared');
  const symbol = document.createElementNS('http://www.w3.org/2000/svg', 'symbol');

  symbol.id = 'shared';
  symbol.setAttribute('data-bitmap', '1');
  image.replaceWith(use);
  symbol.append(image);
  document.querySelector('defs')!.append(symbol);
  mockSelection.mockReturnValue([use]);

  return use;
};

test('resolves SVG frame lengths without stretching an inline-sized image', async () => {
  image.setAttribute('width', '300px');
  image.setAttribute('height', '200px');
  Object.assign(image, { height: { baseVal: { value: 200 } }, width: { baseVal: { value: 300 } } });
  await replaceImageToFit(image, pick);
  expect([canvas.width, canvas.height]).toEqual([600, 400]);
});

test('uses the visible frame when the inline CSS overrides the SVG attributes', async () => {
  image.style.width = '100px';
  Object.assign(image, { getBBox: () => ({ height: 200, width: 100 }) });
  await replaceImageToFit(image, pick);
  expect([canvas.width, canvas.height]).toEqual([400, 800]);
});

test('preserves the aspect of a tiny replacement without blurring individual pixels', async () => {
  mockDecode.mockResolvedValueOnce({ ...mockBitmap, height: 3, width: 3 });
  await replaceImageToFit(image, pick);
  expect([canvas.width, canvas.height]).toEqual([18, 12]);
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 3, 0, 12, 12);
});

test('fit centres the oriented pixels on a transparent surface and commits both sources in a single command', async () => {
  const use = sharedPlacement();

  await replaceImageToFit(use, pick);
  expect(mockDecode).toHaveBeenCalledWith(png, { imageOrientation: 'from-image' });
  expect([canvas.width, canvas.height]).toEqual([600, 400]);
  expect(drawImage).toHaveBeenCalledWith(mockBitmap, 100, 0);
  expect(putImageData.mock.calls[0][0].data).toEqual(new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 0]));
  expect(mockCommand).toHaveBeenCalledTimes(1);
  expect(mockCommand).toHaveBeenCalledWith('Replace Image to Fit', use, {
    origImage: 'blob:padded',
    'xlink:href': replacement,
  });
  expect(use.getAttribute('transform')).toBe('rotate(90)');
  expect(image.getAttribute('origImage')).toBe('blob:original');
  expect(mockBitmap.close).toHaveBeenCalledTimes(1);
  expect(mockPop).toHaveBeenCalledTimes(1);
});

test('replaces the original filename in the same undo step as the fitted image', async () => {
  image.setAttribute('data-original-path', '/old/image.png');
  await replaceImageToFit(image, async () => new File([png], 'new.png'));
  expect(mockCommand.mock.calls[0][2]).toHaveProperty('data-original-path', 'new.png');
});

test('a landscape replacement in a portrait frame leaves equal top and bottom padding', async () => {
  image.setAttribute('width', '200');
  mockDecode.mockResolvedValueOnce({ ...mockBitmap, height: 100 });

  await replaceImageToFit(image, pick);
  expect([canvas.width, canvas.height]).toEqual([400, 800]);
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 350);
});

test('cancel, changed selection, a failed decode or an oversized surface never create history', async () => {
  await replaceImageToFit(image, async () => null);
  expect(mockMessage).not.toHaveBeenCalled();
  await replaceImageToFit(image, async () => {
    mockSelection.mockReturnValue([]);

    return png;
  });
  expect(mockDecode).not.toHaveBeenCalled();
  mockSelection.mockReturnValue([image]);
  mockDecode.mockRejectedValueOnce(new Error('decode'));
  await replaceImageToFit(image, pick);
  image.setAttribute('width', '2000000');
  await replaceImageToFit(image, pick);
  expect(mockCommand).not.toHaveBeenCalled();
  expect(mockPop).toHaveBeenCalledTimes(2);
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

test('PNG export resolves only the shared processed pixels and ignores frame geometry, rotation and other artwork', async () => {
  const use = sharedPlacement();
  const before = document.body.innerHTML;

  mockDecode.mockResolvedValueOnce({ ...mockBitmap, width: 800 });
  await saveProcessedPng(use);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch).toHaveBeenCalledWith(display);
  expect([canvas.width, canvas.height]).toEqual([800, 400]);
  expect(drawImage).toHaveBeenCalledTimes(1);
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0);
  expect(mockSave).toHaveBeenCalledWith(expect.any(Function), 'Export PNG', 'image.png', [
    { extensions: ['png'], name: 'PNG' },
  ]);
  expect(saved).toHaveBeenCalledWith(png);
  expect(document.body.innerHTML).toBe(before);
  expect(mockCommand).not.toHaveBeenCalled();
});

test.each(['data-lock', 'data-np', 'mask', 'clip-path', 'filter'])(
  'rejects unsupported %s on either the placement or source',
  async (attr) => {
    image.setAttribute(attr, attr === 'data-np' ? '1' : 'true');
    await saveProcessedPng(image);
    expect(canUseSelectedBitmap(sharedPlacement())).toBe(false);
    expect(mockSave).not.toHaveBeenCalled();
  },
);

test('refuses multiple, grouped, remote, in-progress and missing images even when an original is available', async () => {
  mockSelection.mockReturnValue([image, document.querySelector('circle')]);
  await saveProcessedPng(image);
  mockSelection.mockReturnValue([image]);
  image.parentElement!.setAttribute('data-np', '1');
  await saveProcessedPng(image);
  image.parentElement!.removeAttribute('data-np');

  const task = trackBitmapProcessing(image, Promise.resolve('new'));

  await saveProcessedPng(image);
  await task;
  setHref(image, 'https://example.invalid/picture.png');
  await saveProcessedPng(image);
  setHref(image, '');
  await saveProcessedPng(image);
  expect(mockSave).not.toHaveBeenCalled();
  expect(global.fetch).not.toHaveBeenCalled();
});

test('the save callback refuses a changed source, a failed decode and an encode failure', async () => {
  mockSave.mockImplementationOnce(async (getContent) => {
    setHref(image, replacement);
    saved(await getContent());
  });
  await saveProcessedPng(image);
  mockDecode.mockRejectedValueOnce(new Error('decode'));
  await saveProcessedPng(image);
  jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementationOnce((callback) => callback(null));
  await saveProcessedPng(image);
  expect(mockMessage).toHaveBeenCalledTimes(3);
  expect(saved).not.toHaveBeenCalled();
  expect(mockCommand).not.toHaveBeenCalled();
});

test('PNG export reads the image rendered by SVG 2 when a legacy reference coexists', async () => {
  image.setAttribute('href', 'blob:visible');
  await saveProcessedPng(image);
  expect(global.fetch).toHaveBeenCalledWith('blob:visible');
  expect(saved).toHaveBeenCalledWith(png);
});

test('fitting new pixels clears the cutout flag used by Outline on the previous photo', async () => {
  image.setAttribute('data-no-bg', 'true');
  await replaceImageToFit(image, pick);
  expect(mockCommand.mock.calls[0][2]).toHaveProperty('data-no-bg', undefined);
});

test('a fitted circle stays round after the image frame is scaled on one axis', async () => {
  image.setAttribute('transform', 'rotate(90) scale(2 1)');
  image.setAttribute('preserveAspectRatio', 'none');
  mockMatrix.mockReturnValue({ a: 0, b: 2, c: -1, d: 0 });
  await replaceImageToFit(image, pick);
  expect([canvas.width, canvas.height]).toEqual([1200, 400]);
  expect(drawImage).toHaveBeenCalledWith(mockBitmap, 400, 0);
});

test('odd padding leaves source pixels aligned instead of blending adjacent lines', async () => {
  image.setAttribute('width', '601');
  await replaceImageToFit(image, pick);
  expect(canvas.width).toBe(601);
  expect(Number.isInteger(drawImage.mock.calls[0][1])).toBe(true);
  expect(Math.abs(drawImage.mock.calls[0][1] - 100.5)).toBeLessThanOrEqual(0.5);
});
