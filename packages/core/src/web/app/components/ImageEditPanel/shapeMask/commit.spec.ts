import type { BatchCommand } from '@core/app/svgedit/history/history';

const mockHistory = jest.fn<void, [BatchCommand]>();
const mockWarning = jest.fn();
const mockEncode = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockWarning(...args) },
  MessageLevel: { WARNING: 'warning' },
}));
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (command: BatchCommand) => mockHistory(command),
  getRevision: () => 42,
}));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn(), selectOnly: jest.fn() }));
jest.mock('@core/app/svgedit/operations/releaseUseReferences', () => ({ releaseUseReferences: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () =>
    Array.from(document.querySelectorAll('g.layer'), (group) => ({
      getGroup: () => group,
      isVisible: () => group.getAttribute('display') !== 'none',
    })),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: () => {
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    document.querySelector('#svgcontent')!.append(layer);

    return { layer };
  },
  getObjectLayer: (element: SVGElement) => ({ elem: element.closest('g.layer'), title: 'Photo' }),
}));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({ writeDataLayer: jest.fn() }));
jest.mock('@core/helpers/image-edit', () => ({
  getImageAttributes: (element: SVGElement) => ({
    imgUrl: jest.requireActual('@core/app/svgedit/bitmapInstances/model').originalUrl(element),
    isFullColor: false,
    shading: true,
    threshold: 180,
  }),
}));
jest.mock('@core/helpers/image-edit-panel/encodeCanvas', () => ({
  encodeCanvas: (...args: unknown[]) => mockEncode(...args),
}));

jest.mock('@core/app/svgedit/text/outlineGlyphs', () => ({}));
jest.mock('@core/app/svgedit/prepareCutScene', () => ({}));
jest.mock('@core/helpers/svg-preprocessing/text', () => ({}));
jest.mock('@core/helpers/svg-preprocessing/client', () => ({}));
jest.mock('@core/helpers/svgPreprocessingPreference', () => ({}));

import { collectLayers } from '../../beambox/PathPreview/localVectors';
import { useImageEditPanelStore } from '../store';

import { applyShapeMask } from './commit';
import { captureMask, hasVisiblePixel, isMaskShape, maskPair } from './geometry';

let layer: SVGGElement;
let photo: SVGImageElement;
let path: SVGPathElement;
let canvas: HTMLCanvasElement;

// The browser test covers actual rotations. JSDOM provides partial identity transforms.
beforeAll(() => {
  Object.assign(DOMMatrix.prototype, {
    inverse() {
      return this;
    },
    multiply() {
      return this;
    },
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  useImageEditPanelStore.getState().resetState();
  window.svgedit.transformlist = { getTransformList: () => null, removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
  document.body.innerHTML = `<svg id="svgcontent">
    <g class="layer"><title>Photo</title>
      <path id="frame" d="M0 0h80v60h-80Z m20 20h20v20h-20z"/>
      <image id="photo" width="80" height="60" transform="rotate(12 25 30)" href="blob:display"/>
    </g>
    <g class="layer" data-shape-mask-layer="1" display="none" data-strength="0"><title>Guide</title></g>
  </svg>`;
  layer = document.querySelector('g.layer')!;
  path = document.querySelector('path')!;
  photo = document.querySelector('image')!;
  photo.setAttribute('origImage', 'blob:photo');
  canvas = document.createElement('canvas');
  canvas.height = 65;
  canvas.width = 1;
  mockEncode.mockResolvedValue({ display: 'blob:masked', original: 'data:image/png;base64,YQ==' });
});

function withPixels() {
  const ctx = canvas.getContext('2d')!;
  const opaque = new ImageData(new Uint8ClampedArray([0, 0, 0, 128]), 1, 1);

  jest.spyOn(ctx, 'getImageData').mockReturnValueOnce(ctx.createImageData(1, 64)).mockReturnValueOnce(opaque);

  return canvas;
}

test('allows exactly a photo and a closed shape in either order, excluding the temporary image border', () => {
  layer.setAttribute('data-tempgroup', 'true');
  layer.insertAdjacentHTML('beforeend', '<rect data-imageborder="true" width="80" height="60"/>');
  expect(maskPair(layer)).toEqual({ image: photo, shape: path });
  layer.append(path);
  expect(maskPair(layer)).toEqual({ image: photo, shape: path });
  layer.insertAdjacentHTML('beforeend', '<circle r="15"/>');
  expect(maskPair(layer)).toBeNull();
  layer.lastElementChild!.remove();
  path.setAttribute('d', 'M0 0L10 10 M20 20h10v10Z');
  expect(maskPair(layer)).toBeNull();
});

test('a compound mask respects holes and explicit winding and rejects protected artwork', () => {
  expect(captureMask(photo, path)?.rule).toBe('evenodd');
  path.setAttribute('fill-rule', 'nonzero');
  expect(captureMask(photo, path)?.rule).toBe('nonzero');
  for (const [attribute, value] of [
    ['display', 'none'],
    ['data-lock', 'true'],
    ['data-np', '1'],
  ]) {
    path.setAttribute(attribute, value);
    expect(isMaskShape(path)).toBe(false);
    path.removeAttribute(attribute);
  }
});

test('a shape, a corner change and selecting image bounds have independent undo and redo', () => {
  const state = useImageEditPanelStore.getState;
  const selected = captureMask(photo, path)!;

  state().setShapeMask(selected);
  state().setCornerRadius(25);
  state().setShapeMask(null);
  expect(state().shapeMask).toBeNull();
  state().undo();
  expect(state().shapeMask).toBe(selected);
  expect(state().cornerRadius).toBe(25);
  state().undo();
  expect(state().cornerRadius).toBe(0);
  state().undo();
  expect(state().shapeMask).toBeNull();
  state().redo();
  expect(state().shapeMask).toBe(selected);
});

test('rejects empty pixels and leaves the image and shape in place', async () => {
  expect(await applyShapeMask(captureMask(photo, path)!, () => true, canvas)).toBe(false);
  expect(mockWarning).toHaveBeenCalledWith(expect.objectContaining({ level: 'warning' }));
  expect(mockEncode).not.toHaveBeenCalled();
  expect(mockHistory).not.toHaveBeenCalled();
  expect(path.parentNode).toBe(layer);
  expect(photo).toHaveAttribute('origImage', 'blob:photo');
});

test('the hidden source layer survives reopening while unlisted attributes are stripped', () => {
  const guide = document.querySelector('[data-shape-mask-layer]')!;

  guide.append(path);
  guide.setAttribute('data-unlisted', '1');

  const xml = new XMLSerializer().serializeToString(guide);
  const copy = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;

  window.svgedit.getReverseNS = () => ({});
  window.svgedit.browser = { isGecko: () => false };
  window.svgedit.utilities.getHref = () => null;
  window.svgedit.utilities.getUrlFromAttr = () => null;
  require('../../../../../../public/js/lib/svgeditor/sanitize.js');
  window.svgedit.sanitize.sanitizeSvg(copy);
  expect(copy.getAttribute('data-shape-mask-layer')).toBe('1');
  expect(copy.getAttribute('display')).toBe('none');
  expect(copy.getAttribute('data-strength')).toBe('0');
  expect(copy.hasAttribute('data-unlisted')).toBe(false);
  expect(copy.querySelector('path')?.getAttribute('d')).toBe(path.getAttribute('d'));
});

test.each(['cancel', 'resize', 'source', 'path'])('discards a pending edit after %s', async (reason) => {
  let active = true;
  const pending = applyShapeMask(captureMask(photo, path)!, () => active, withPixels());

  if (reason === 'cancel') active = false;

  if (reason === 'resize') photo.setAttribute('width', '90');

  if (reason === 'source') photo.setAttribute('origImage', 'blob:replacement');

  if (reason === 'path') path.setAttribute('d', 'M0 0h30v30Z');

  expect(await pending).toBe(false);
  expect(mockEncode).toHaveBeenCalledTimes(1);
  expect(mockHistory).not.toHaveBeenCalled();
  expect(path.parentNode).toBe(layer);
  expect(photo).toHaveAttribute('href', 'blob:display');
});

test('one undo restores the source pixels, original stacking and rotation, and redo reuses the same guide layer', async () => {
  const previous = layer.innerHTML;

  expect(await applyShapeMask(captureMask(photo, path)!, () => true, withPixels())).toBe(true);
  expect(mockEncode).toHaveBeenCalledWith(canvas, true, 180, false);
  expect(photo).toHaveAttribute('href', 'blob:masked');
  expect(path.parentElement).toHaveAttribute('data-shape-mask-layer', '1');
  expect(mockHistory).toHaveBeenCalledTimes(1);

  const batch = mockHistory.mock.calls[0][0];

  batch.unapply();
  expect(layer.innerHTML).toBe(previous);
  batch.apply();
  expect(photo).toHaveAttribute('href', 'blob:masked');
  expect(photo).toHaveAttribute('transform', 'rotate(12 25 30)');
  expect(path.parentElement).toHaveAttribute('display', 'none');
});

test('a shared photo placement detaches for editing and undo restores the original reference', async () => {
  photo.remove();
  layer.insertAdjacentHTML(
    'beforeend',
    `<use id="copy" data-bitmap="1" href="#shared" width="80" height="60"/>
    <use id="other" data-bitmap="1" href="#shared" width="80" height="60"/>`,
  );
  layer.insertAdjacentHTML('beforebegin', '<defs><symbol id="shared" data-bitmap="1"/></defs>');
  document.querySelector('symbol')!.append(photo);

  const copy = document.querySelector<SVGUseElement>('#copy')!;

  expect(await applyShapeMask(captureMask(copy, path)!, () => true, withPixels())).toBe(true);
  expect(document.querySelector('image#copy')).toHaveAttribute('origImage', 'data:image/png;base64,YQ==');
  expect(document.querySelector('use#other')).toHaveAttribute('href', '#shared');
  expect(photo).toHaveAttribute('origImage', 'blob:photo');
  mockHistory.mock.calls[0][0].unapply();
  expect(document.querySelector('#copy')).toBe(copy);
});

test('the local job receives only the processed photo, without a vector cut for the editable source', async () => {
  const processed = 'data:image/png;base64,Yg==';

  mockEncode.mockResolvedValueOnce({ display: processed, original: 'data:image/png;base64,YQ==' });
  expect(await applyShapeMask(captureMask(photo, path)!, () => true, withPixels())).toBe(true);

  const layers = await collectLayers(document.querySelector('#svgcontent')!, new AbortController().signal);

  expect(layers).toHaveLength(1);

  const xml = new TextDecoder().decode(layers[0].xml);

  expect(xml).toContain(processed);
  expect(xml).not.toContain('<path');
});

test('inline SVG visibility on the outline or layer excludes hidden mask candidates', () => {
  path.style.visibility = 'hidden';
  expect(isMaskShape(path)).toBe(false);
  path.style.visibility = 'visible';
  expect(isMaskShape(path)).toBe(true);
  layer.style.display = 'none';
  expect(captureMask(photo, path)).toBeNull();
});

test('an outline cropped by its parent cannot be used as an uncropped mask', () => {
  layer.setAttribute('clip-path', 'url(#crop)');
  expect(isMaskShape(path)).toBe(false);
  layer.setAttribute('clip-path', 'none');
  expect(isMaskShape(path)).toBe(true);
});

test('a compound path inherits its layer winding rule unless overridden locally', () => {
  layer.style.fillRule = 'nonzero';
  expect(captureMask(photo, path)?.rule).toBe('nonzero');
  path.setAttribute('fill-rule', 'evenodd');
  expect(captureMask(photo, path)?.rule).toBe('evenodd');
});

test('a mask with pixels only outside the sliced photo viewport is empty', async () => {
  photo.setAttribute('preserveAspectRatio', 'xMidYMid slice');

  const ctx = canvas.getContext('2d')!;

  jest.spyOn(ctx, 'getImageData').mockImplementation((_x, y, w, h) => {
    const pixels = ctx.createImageData(w, h);

    if (y + h === canvas.height) pixels.data[pixels.data.length - 1] = 255;

    return pixels;
  });

  expect(await applyShapeMask(captureMask(photo, path)!, () => true, canvas)).toBe(false);
  expect(mockWarning).toHaveBeenCalled();
  expect(mockEncode).not.toHaveBeenCalled();
});

test('the original outline stays out of a locked guide layer', async () => {
  const locked = document.querySelector('[data-shape-mask-layer]')!;

  locked.classList.add('lock');
  expect(await applyShapeMask(captureMask(photo, path)!, () => true, withPixels())).toBe(true);
  expect(locked.contains(path)).toBe(false);
  expect(path.parentElement?.getAttribute('data-shape-mask-layer')).toBe('1');
});

test('the ordinary editor scene mask does not block a shape on its layer', () => {
  layer.setAttribute('clip-path', 'url(#scene_mask)');
  expect(captureMask(photo, path)).not.toBeNull();
});

it.each([' none slice ', 'none meet', ' none '])('respects the full photo for SVG stretch mode %s', (aspect) => {
  photo.setAttribute('preserveAspectRatio', aspect);
  expect(hasVisiblePixel(withPixels(), photo)).toBe(true);
});

test('uses the chosen pair’s rendered mapping for a translated mask', () => {
  const imageMap = { e: 50 };
  const shapeMap = { e: 200 };
  const fromMatrix = DOMMatrix.fromMatrix;
  const relative = { a: 1, b: 0, c: 0, d: 1, e: 150, f: 0 };
  const multiply = jest.fn(() => relative);
  const transform = jest.fn(() => ({ inverse: () => ({ multiply }) }));

  Object.defineProperty(photo, 'getCTM', { value: () => imageMap });
  Object.defineProperty(path, 'getCTM', { value: () => shapeMap });
  path.style.transform = 'translateX(150px)';

  try {
    DOMMatrix.fromMatrix = transform as unknown as typeof DOMMatrix.fromMatrix;
    expect(captureMask(photo, path)?.matrix).toEqual(relative);
    expect(transform).toHaveBeenCalledWith(imageMap);
    expect(multiply).toHaveBeenCalledWith(shapeMap);
  } finally {
    DOMMatrix.fromMatrix = fromMatrix;
  }
});

test('does not offer collapsed artwork or a shape hidden by a stylesheet', () => {
  path.setAttribute('visibility', 'collapse');
  expect(isMaskShape(path)).toBe(false);
  path.removeAttribute('visibility');

  const style = document.createElement('style');

  style.textContent = '.invisible-mask { display: none; }';
  document.head.append(style);
  try {
    path.classList.add('invisible-mask');
    expect(isMaskShape(path)).toBe(false);
  } finally {
    style.remove();
  }
});

test('the mask placement reflects the image dimensions used by CSS', () => {
  photo.setAttribute('style', 'width:40px');
  Object.defineProperty(photo, 'getBBox', { value: () => ({ height: 60, width: 40, x: 5, y: 10 }) });
  expect(captureMask(photo, path)?.placement.trim()).toBe('5 10 40 60');
});
