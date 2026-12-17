import setElementsColor from '@core/helpers/color/setElementsColor';
import updateImagesResolution from '@core/helpers/image/updateImagesResolution';
import imageData from '@core/helpers/image-data';
import type { IImageDataResult } from '@core/interfaces/IImage';

import { displaySizes } from './display';
import { href, setHref } from './model';
import { bitmapScene, jobBitmapDisplays } from './scene';

jest.mock('uuid', () => ({ v4: () => 'rendered' }));
jest.mock('@core/app/stores/globalPreferenceStore', () => ({ useGlobalPreferenceStore: { subscribe: jest.fn() } }));
jest.mock('@core/app/svgedit/canvases/scope', () => ({ pruneToCanvas: jest.fn() }));
jest.mock('@core/helpers/color/printingColorFilter', () => jest.fn());
jest.mock('@core/helpers/image-data', () => jest.fn());
jest.mock('@core/helpers/image/updateImageDisplay', () => jest.fn());
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (layer: Element, key: string) => (key === 'module' ? 1 : layer.getAttribute('data-dpi')),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  getAllLayers: () => Array.from(document.querySelectorAll('g.layer')),
}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({}));
jest.mock('@core/implementations/imageProcessor', () => ({}));

const mockImageData = jest.mocked(imageData);
const result = (pngBase64: string) => ({ pngBase64 }) as IImageDataResult;
const preview = 'data:image/png;base64,PREVIEW';
let layer: Element;
let source: Element;
let first: Element;
let second: Element;

const jobHref = (id: string) => {
  const scene = document.querySelector('svg')!.cloneNode(true) as SVGSVGElement;

  return href(bitmapScene(scene, undefined, true).querySelector('#' + id)!);
};

beforeEach(() => {
  jobBitmapDisplays.clear();
  mockImageData.mockReset().mockImplementation(async (_, { height, onComplete, width }) => {
    await onComplete!(result(width ? width + 'x' + height : 'FULL'));
  });
  document.body.innerHTML = [
    '<svg><defs><symbol id="photo" data-bitmap="1"><image id="pixels" /></symbol></defs>',
    '<g class="layer"><use id="a" data-bitmap="1" href="#photo" width="220" height="90" ',
    'data-shading="true" data-threshold="254"/></g></svg>',
  ].join('');
  source = document.querySelector('image')!;
  source.setAttribute('origImage', 'blob:photo');
  setHref(source, preview);
  layer = document.querySelector('g')!;
  first = document.querySelector('use')!;
  second = layer.appendChild(first.cloneNode(true)) as Element;
  second.id = 'b';
});

test('Duplicate repaints the copy only, retaining the original import display for a default DPI job', async () => {
  await setElementsColor([second], '#000');

  const restore = await updateImagesResolution();

  expect(jobHref('a')).toBe(preview);
  expect(jobHref('b')).toBe('220x90');
  expect(href(source)).toBe(preview);
  expect(displaySizes.has(first)).toBe(false);
  expect(mockImageData).toHaveBeenCalledTimes(1);
  restore();
  expect(jobBitmapDisplays.size).toBe(0);
});

test('repainting all members after array ungroup samples 100 placements once, including the original', async () => {
  for (let index = 2; index < 100; index++) {
    const use = first.cloneNode(true) as Element;

    use.id = 'copy-' + index;
    layer.appendChild(use);
  }

  layer.setAttribute('data-dpi', 'low');
  await setElementsColor(Array.from(layer.children), '#000');
  expect(mockImageData).not.toHaveBeenCalled();

  const restore = await updateImagesResolution();

  expect(jobBitmapDisplays.size).toBe(100);
  expect(jobHref('a')).toBe('220x90');
  expect(jobHref('copy-99')).toBe('220x90');
  expect(mockImageData).toHaveBeenCalledTimes(1);
  expect(mockImageData).toHaveBeenCalledWith(
    'blob:photo',
    expect.objectContaining({
      grayscale: { is_rgba: true, is_shading: true, is_svg: false, threshold: 254 },
      height: 90,
      isFullResolution: false,
      width: 220,
    }),
  );
  restore();
});

test('geometry alone keeps the last repaint size and a later repaint changes only that instance', async () => {
  await setElementsColor([first, second], '#000');
  second.setAttribute('width', '330');

  const restore = await updateImagesResolution();

  expect(jobHref('b')).toBe('220x90');
  expect(mockImageData).toHaveBeenCalledTimes(1);
  restore();
  await setElementsColor([second], '#000');

  const restoreAgain = await updateImagesResolution();

  expect(jobHref('a')).toBe('220x90');
  expect(jobHref('b')).toBe('330x90');
  expect(mockImageData).toHaveBeenCalledTimes(3);
  expect(href(first)).toBe(href(second));
  restoreAgain();
});

test('distinct grayscale conditions do not share rendered pixels', async () => {
  second.setAttribute('data-shading', 'false');
  second.setAttribute('data-threshold', '90');
  await setElementsColor([first, second], '#000');

  const restore = await updateImagesResolution();

  expect(mockImageData).toHaveBeenCalledTimes(2);
  expect(mockImageData.mock.calls[1][1].grayscale).toMatchObject({ is_shading: false, threshold: 90 });
  restore();
});

test.each(['detailed', 'high', 'ultra'])('%s DPI renders the full source once for both geometries', async (dpi) => {
  layer.setAttribute('data-dpi', dpi);
  second.setAttribute('width', '330');
  await setElementsColor([second], '#000');

  const restore = await updateImagesResolution();

  expect(jobHref('a')).toBe('FULL');
  expect(jobHref('b')).toBe('FULL');
  expect(mockImageData).toHaveBeenCalledTimes(1);
  expect(mockImageData.mock.calls[0][1]).toMatchObject({ isFullResolution: true });
  expect(mockImageData.mock.calls[0][1].width).toBeUndefined();
  restore();
  expect(jobBitmapDisplays.size).toBe(0);
  expect(href(source)).toBe(preview);
});

test.each(['callback', 'rejection'])(
  'a failed %s does not publish a partial job or mutate other images',
  async (mode) => {
    layer.setAttribute('data-dpi', 'high');

    const plain = source.cloneNode(true) as Element;

    plain.id = 'standalone';
    layer.prepend(plain);
    mockImageData
      .mockImplementationOnce(async (_, opts) => opts.onComplete!(result('temporary')))
      .mockImplementationOnce(async (_, opts) => {
        const failure = new Error('decode');

        if (mode === 'callback') opts.onError!(failure);
        else throw failure;
      });
    await expect(updateImagesResolution()).rejects.toThrow('decode');
    expect(href(plain)).toBe(preview);
    expect(jobBitmapDisplays.size).toBe(0);
    expect(href(source)).toBe(preview);

    const restore = await updateImagesResolution();

    expect(jobHref('a')).toBe('FULL');
    restore();
    expect(jobBitmapDisplays.size).toBe(0);
  },
);

test('a broken grayscale URL reports a decode error before the export waits for completion', async () => {
  const decode = jest.requireActual<{ default: typeof imageData }>('@core/helpers/image-data').default;
  const image = document.createElement('img');
  const constructor = jest.spyOn(window, 'Image').mockImplementation(() => image);
  const onError = jest.fn();

  try {
    await decode('blob:missing', {
      grayscale: { is_rgba: true, is_shading: true, is_svg: false, threshold: 254 },
      onError,
    });
    image.dispatchEvent(new Event('error'));
    expect(onError).toHaveBeenCalledWith(new Error('Failed to decode bitmap'));
  } finally {
    constructor.mockRestore();
  }
});

test.each([false, true])(
  'a high DPI job restores the exact previous display immediately (SVG 2 %s)',
  async (modern) => {
    layer.setAttribute('data-dpi', 'high');

    const plain = source.cloneNode(true) as SVGImageElement;

    plain.id = 'photo-plain';

    if (modern) {
      plain.removeAttribute('xlink:href');
      plain.setAttribute('href', preview);
    }

    layer.prepend(plain);

    const before = plain.outerHTML;
    const restore = await updateImagesResolution();

    expect(plain.getAttribute(modern ? 'href' : 'xlink:href')).toBe('FULL');
    restore();
    expect(plain.outerHTML).toBe(before);
  },
);

test('cleanup cannot discard a newer edit made while a full-size display was in use', async () => {
  layer.setAttribute('data-dpi', 'high');

  const plain = source.cloneNode(true) as SVGImageElement;

  layer.prepend(plain);

  const restore = await updateImagesResolution();

  setHref(plain, 'replacement');
  restore();
  expect(href(plain)).toBe('replacement');
});
