jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));

const mockAddCommandToHistory = jest.fn();
const mockBeginUndoableChange = jest.fn();
const mockFinishUndoableChange = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
  beginUndoableChange: (...args: unknown[]) => mockBeginUndoableChange(...args),
  finishUndoableChange: (...args: unknown[]) => mockFinishUndoableChange(...args),
}));
jest.mock('@core/helpers/api/ai-image-process', () => ({
  estimateUpscaleMs: jest.fn(),
  processImageWithAi: jest.fn(),
}));

const mockJimpColorInvert = jest.fn();
const mockEditBitmap = jest.fn();

jest.mock('@core/helpers/swiftray-editor/client', () => ({ tryEditBitmap: mockEditBitmap }));

jest.mock('@core/helpers/jimp-helper', () => ({ colorInvert: (...args: unknown[]) => mockJimpColorInvert(...args) }));

const mockSelectOnly = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: jest.fn(),
  selectOnly: (...args: unknown[]) => mockSelectOnly(...args),
}));

const mockDeleteElements = jest.fn();

jest.mock('@core/app/svgedit/operations/delete', () => ({
  deleteElements: (...args: unknown[]) => mockDeleteElements(...args),
}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockOpenProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: unknown[]) => mockOpenProgress(...args),
  openSteppingProgress: jest.fn(),
  popById: (...args: unknown[]) => mockPopById(...args),
  update: jest.fn(),
}));

const mockImageData = jest.fn();

jest.mock(
  '@core/helpers/image-data',
  () =>
    (...args: unknown[]) =>
      mockImageData(...args),
);

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { INFO: 3 },
}));

const mockMaskWorker = jest.fn();
const mockSession = jest.fn();
const mockRead = jest.fn();
const mockCanUse = jest.fn();

jest.mock('@core/helpers/image-edit-workers', () => ({ createOutlineMaskWorker: () => mockMaskWorker() }));
jest.mock('@core/helpers/image/selectedBitmap', () => ({ canUseSelectedBitmap: () => mockCanUse() }));
jest.mock('@core/helpers/swiftray-trace', () => ({
  createTraceSession: (...args: unknown[]) => mockSession(...args),
}));
jest.mock('@core/helpers/swiftray-trace/bitmap', () => ({
  ...jest.requireActual('@core/helpers/swiftray-trace/bitmap'),
  readBitmap: (...args: unknown[]) => mockRead(...args),
}));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: () => {},
  getSVGCanvas: () => ({ call: jest.fn(), getNextId: () => 'traced' }),
}));

import alertCaller from '@core/app/actions/alert-caller';
import { makeUse } from '@core/app/svgedit/bitmapInstances/model';
import selectionManager from '@core/app/svgedit/selection';

import { processImageWithAi } from './api/ai-image-process';
import i18n from './i18n';
import imageEdit from './image-edit';
import { prepareAlphaOutline } from './swiftray-trace/oneClick';

const SVG_NS = 'http://www.w3.org/2000/svg';

describe('one-click Swiftray tracing', () => {
  let img: SVGImageElement;
  const pixels = { data: new Uint8ClampedArray(400), height: 10, width: 10 };
  const result = { contours: 1, d: 'M0,0L8,0L8,2L3,9Z', segments: 3 };
  const trace = jest.fn();
  const dispose = jest.fn();
  const terminate = jest.fn();
  const post = jest.fn();
  const path = () => document.querySelector('#traced');

  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = `<svg id="svgcontent"><g class="layer">
      <image x="20" y="10" width="10" height="10" href="blob:img"/>
    </g></svg>`;
    img = document.querySelector('image')!;
    mockCanUse.mockReturnValue(true);
    mockRead.mockResolvedValue(pixels);
    mockSession.mockReturnValue({ dispose, trace });
    trace.mockResolvedValue(result);
    mockMaskWorker.mockImplementation(() => ({
      postMessage(this: Worker, data: unknown, transfer: unknown[]) {
        post(data, transfer);
        this.onmessage?.(new MessageEvent('message', { data: { image: pixels, thresholds: [42, 159] } }));
      },
      terminate,
    }));
    mockDeleteElements.mockReturnValue({ isEmpty: () => false });
  });

  test('the menu traces strictly below the current threshold and selects the new path after deletion', async () => {
    jest.mocked(selectionManager.getSelectedElements).mockReturnValue([img]);
    img.setAttribute('data-threshold', '80');
    await imageEdit.traceImage();

    expect(mockSession).toHaveBeenCalledWith(pixels, 'vector');
    expect(trace).toHaveBeenCalledWith({ cutoff: 0, optimize: 0.2, smoothing: 1, speckle: 10, threshold: 79 });
    expect(mockMaskWorker).not.toHaveBeenCalled();
    expect(path()?.getAttribute('d')).toBe(result.d);
    expect(mockDeleteElements).toHaveBeenCalledWith([img], true);
    expect(mockSelectOnly).toHaveBeenLastCalledWith([path()], true);
    expect(mockSelectOnly.mock.invocationCallOrder.at(-1)).toBeGreaterThan(
      mockDeleteElements.mock.invocationCallOrder[0],
    );
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['traceImage', 'matrix(-1 0 0 1 50 0)'],
    ['traceImage', 'rotate(-30 25 15) matrix(1 0 0 -1 0 30)'],
    ['potrace', 'matrix(1 0 0 -1 0 30)'],
    ['potrace', 'rotate(-30 25 15) matrix(-1 0 0 1 50 0)'],
  ] as const)('%s places a mirrored copy once with %s', async (action, transform) => {
    const symbol = document.createElementNS(SVG_NS, 'symbol');
    const copy = makeUse(img, 'photo');
    const sibling = makeUse(img, 'photo');

    symbol.id = 'photo';
    symbol.setAttribute('data-bitmap', '1');
    img.replaceWith(symbol, copy, sibling);
    symbol.appendChild(img);
    copy.setAttribute('transform', transform);
    copy.setAttribute('width', '20');
    await imageEdit[action](copy);

    expect(path()?.getAttribute('transform')).toBe(transform + ' matrix(2 0 0 1 20 10)');
    expect(copy.nextElementSibling).toBe(path());
    expect(sibling.hasAttribute('transform')).toBe(false);
    expect(img.getAttribute('href')).toBe('blob:img');
    expect(mockDeleteElements).toHaveBeenCalledTimes(action === 'traceImage' ? 1 : 0);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('an explicitly false background-removal flag still traces the original luminance', async () => {
    img.setAttribute('data-no-bg', 'false');
    await imageEdit.potrace(img);
    expect(post).toHaveBeenCalledWith({ image: pixels, noBackground: false }, [pixels.data.buffer]);
  });

  test('outline keeps the original, accepts gradient and tries the next mask only if empty', async () => {
    img.setAttribute('data-shading', 'true');
    img.setAttribute('data-no-bg', 'true');
    trace.mockResolvedValueOnce({ contours: 0, d: '', segments: 0 });
    await imageEdit.potrace(img);

    expect(post).toHaveBeenCalledWith({ image: pixels, noBackground: true }, [pixels.data.buffer]);
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(mockSession).toHaveBeenCalledWith(pixels, 'outline');
    expect(trace).toHaveBeenNthCalledWith(1, expect.objectContaining({ speckle: 10, threshold: 42 }));
    expect(trace).toHaveBeenNthCalledWith(2, expect.objectContaining({ threshold: 159 }));
    expect(img.nextElementSibling).toBe(path());
    expect(mockDeleteElements).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('prepares an explicit alpha mask without starting a trace or touching the source', async () => {
    const before = img.outerHTML;
    const preview = await prepareAlphaOutline(img, new AbortController().signal);

    expect(post).toHaveBeenCalledWith({ image: pixels, noBackground: 'alpha' }, [pixels.data.buffer]);
    expect(preview?.image).toBe(pixels);
    expect(preview?.target.element).toBe(img);
    expect(preview?.canvas).toBeInstanceOf(HTMLCanvasElement);
    expect(img.outerHTML).toBe(before);
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(mockSession).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test.each([{ thresholds: [] }, { thresholds: [42, 159] }])(
    'empty outlines preserve the source and explain the next step ($thresholds)',
    async ({ thresholds }) => {
      mockMaskWorker.mockImplementationOnce(() => ({
        postMessage(this: Worker) {
          this.onmessage?.(new MessageEvent('message', { data: { image: pixels, thresholds } }));
        },
        terminate,
      }));
      trace.mockResolvedValue({ contours: 0, d: '', segments: 0 });
      await imageEdit.potrace(img);

      expect(trace).toHaveBeenCalledTimes(thresholds.length);
      expect(mockOpenMessage).toHaveBeenCalledWith(
        expect.objectContaining({ content: i18n.lang.trace_preview.outline_empty }),
      );
      expect(path()).toBeNull();
      expect(mockDeleteElements).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    },
  );

  test('zero threshold and gradient do not start one-click Vectorize', async () => {
    img.setAttribute('data-threshold', '0');
    await imageEdit.traceImage(img);
    img.setAttribute('data-shading', 'true');
    await imageEdit.traceImage(img);
    expect(alertCaller.popUp).toHaveBeenCalledTimes(1);
    expect(mockRead).not.toHaveBeenCalled();
  });

  test.each(['empty', 'cancel', 'source', 'placement', 'selection', 'failure'])(
    '%s leaves the original intact with no edit or pending progress',
    async (reason) => {
      trace.mockImplementationOnce(async () => {
        if (reason === 'failure') throw new Error('complexity');

        if (reason === 'cancel') mockOpenProgress.mock.calls[0][0].onCancel();

        if (reason === 'source') img.setAttribute('origImage', 'blob:new');

        if (reason === 'placement') img.setAttribute('x', '121');

        if (reason === 'selection') mockCanUse.mockReturnValue(false);

        return reason === 'empty' ? { d: '' } : result;
      });
      await imageEdit.traceImage(img);
      expect(dispose).toHaveBeenCalled();
      expect(alertCaller.popUpError).toHaveBeenCalledTimes(reason === 'failure' ? 1 : 0);
      expect(path()).toBeNull();
      expect(mockDeleteElements).not.toHaveBeenCalled();
      expect(mockSelectOnly).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();

      if (reason === 'empty') {
        expect(mockOpenMessage).toHaveBeenCalledWith(
          expect.objectContaining({ content: i18n.lang.trace_preview.empty }),
        );
      }

      if (reason === 'cancel') expect(mockPopById).not.toHaveBeenCalled();
      else expect(mockPopById).toHaveBeenCalledWith('vectorize-image');
    },
  );

  test('a cancelled decode cannot close a new progress dialog for the same command', async () => {
    let completeFirst!: () => void;
    let completeSecond!: () => void;

    mockRead.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          completeFirst = () => resolve(pixels);
        }),
    );
    mockRead.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          completeSecond = () => resolve(pixels);
        }),
    );

    const first = imageEdit.traceImage(img);

    await imageEdit.traceImage(img);
    expect(mockRead).toHaveBeenCalledTimes(1);
    mockOpenProgress.mock.calls[0][0].onCancel();

    const second = imageEdit.traceImage(img);

    completeFirst();
    await first;
    expect(mockPopById).not.toHaveBeenCalled();
    expect(mockSession).not.toHaveBeenCalled();
    completeSecond();
    await second;
    expect(mockSession).toHaveBeenCalledTimes(1);
    expect(mockPopById).toHaveBeenCalledTimes(1);
  });

  test('cancel during outline preparation terminates that worker and never enters WASM', async () => {
    mockMaskWorker.mockReturnValueOnce({ postMessage: () => mockOpenProgress.mock.calls[0][0].onCancel(), terminate });
    await imageEdit.potrace(img);
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(mockSession).not.toHaveBeenCalled();
    expect(mockPopById).not.toHaveBeenCalled();
    expect(alertCaller.popUpError).not.toHaveBeenCalled();
    expect(path()).toBeNull();
  });
});

describe('colorInvert', () => {
  const fetchOriginal = global.fetch;
  const sourceBlob = new Blob(['source']);
  const result = {
    display: new Blob(['png'], { type: 'image/png' }),
    hasMixedAlpha: false,
    isBlank: false,
    original: new Blob(['inverted']),
  };
  const MIXED = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255]);
  const OPAQUE = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255]);
  const BLANK = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 0]);
  let img: SVGImageElement;

  /** the source decodes to `source`, the rendered inverted image to `result` */
  const setup = (source: Uint8ClampedArray, result: Uint8ClampedArray) => {
    mockImageData.mockImplementation(async (url: string, { onComplete }: { onComplete: (r: unknown) => void }) =>
      onComplete(
        url === 'blob:inverted'
          ? { imageBinary: result, pngBase64: 'data:new' }
          : { imageBinary: source, pngBase64: '' },
      ),
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
    img = document.createElementNS(SVG_NS, 'image') as SVGImageElement;
    img.setAttribute('origImage', 'blob:source');
    document.body.append(img);
    global.fetch = jest.fn().mockResolvedValue({ blob: async () => sourceBlob, ok: true });
    global.URL.createObjectURL = jest.fn(() => 'blob:worker');
    global.URL.revokeObjectURL = jest.fn();
    mockEditBitmap.mockResolvedValue(null);
    mockJimpColorInvert.mockResolvedValue('blob:inverted');
    mockFinishUndoableChange.mockReturnValue({ isEmpty: () => true });
  });

  afterEach(() => {
    global.fetch = fetchOriginal;
    img.remove();
  });

  test.each([true, false])(
    'worker inverts RGB at the original geometry and keeps the gradient rule (%s)',
    async (shading) => {
      img.setAttribute('width', '127.5');
      img.setAttribute('height', '200');
      img.setAttribute('transform', 'rotate(15)');
      img.setAttribute('data-shading', String(shading));
      img.setAttribute('data-threshold', '76');
      mockEditBitmap.mockResolvedValueOnce(result);
      await imageEdit.colorInvert(img);
      expect(mockEditBitmap).toHaveBeenCalledWith(sourceBlob, 'invert', { shading, threshold: shading ? 76 : 180 });
      expect(img.getAttribute('origImage')).toBe('blob:worker');
      expect(img.getAttribute('xlink:href')).toBe('data:image/png;base64,cG5n');
      expect(img.getAttribute('width')).toBe('127.5');
      expect(img.getAttribute('height')).toBe('200');
      expect(img.getAttribute('transform')).toBe('rotate(15)');
      expect(img.getAttribute('data-threshold')).toBe(shading ? '76' : '180');
      expect(mockJimpColorInvert).not.toHaveBeenCalled();
      expect(mockImageData).not.toHaveBeenCalled();
    },
  );

  test.each([false, true])('updates the rendered SVG href on invert, with xlink present = %s', async (legacy) => {
    img.setAttribute('href', 'blob:display');

    if (legacy) img.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', 'blob:display');

    mockEditBitmap.mockResolvedValueOnce(result);
    await imageEdit.colorInvert(img);
    expect(img.getAttribute('href')).toBe('data:image/png;base64,cG5n');
    expect(img.getAttribute('xlink:href')).toBe(legacy ? img.getAttribute('href') : null);
    expect(mockBeginUndoableChange).toHaveBeenCalledWith('href', [img]);
  });

  test.each(['removeBackground', 'upscaleImage'] as const)(
    '%s discards a stale result after replacement',
    async (operation) => {
      jest.mocked(processImageWithAi).mockImplementationOnce(async () => {
        img.setAttribute('origImage', 'blob:replacement');

        return new Blob(['output']);
      });
      mockImageData.mockImplementation(async (_, options) => options.onComplete({ pngBase64: 'stale' }));

      if (operation === 'removeBackground') await imageEdit.removeBackground(img);
      else await imageEdit.upscaleImage(img, 2, { height: 4, width: 4 });

      expect(img.getAttribute('origImage')).toBe('blob:replacement');
      expect(mockBeginUndoableChange).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledTimes(1);
    },
  );

  test('inversion does not write to a layer locked while the worker was busy', async () => {
    mockEditBitmap.mockImplementationOnce(async () => {
      img.setAttribute('data-lock', 'true');

      return result;
    });
    await imageEdit.colorInvert(img);
    expect(img.getAttribute('origImage')).toBe('blob:source');
    expect(mockBeginUndoableChange).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:worker');
  });

  test('a mixed-alpha blank display uses the worker flags without decoding twice', async () => {
    mockEditBitmap.mockResolvedValueOnce({ ...result, hasMixedAlpha: true, isBlank: true });
    await imageEdit.colorInvert(img);
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockImageData).not.toHaveBeenCalled();
  });

  test('a replacement while processing keeps the newer pixels and releases the unused URL', async () => {
    mockEditBitmap.mockImplementationOnce(async () => {
      img.setAttribute('origImage', 'blob:new');

      return result;
    });
    await imageEdit.colorInvert(img);
    expect(img.getAttribute('origImage')).toBe('blob:new');
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:worker');
    expect(mockBeginUndoableChange).not.toHaveBeenCalled();
    expect(mockPopById).toHaveBeenCalledTimes(1);
  });

  test('a blank result from a partly transparent source shows one hint', async () => {
    setup(MIXED, BLANK);
    await imageEdit.colorInvert(img);

    expect(img.getAttribute('xlink:href')).toBe('data:new');
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledWith({
      content: 'Colors inverted. The image appears blank with the current settings. Use Undo to restore it.',
      duration: 6,
      key: 'invert-blank-hint',
      level: 3,
    });
    // after the progress is closed
    expect(mockOpenMessage.mock.invocationCallOrder[0]).toBeGreaterThan(mockPopById.mock.invocationCallOrder[0]);
  });

  test.each([
    ['an opaque source', OPAQUE, BLANK, false],
    ['a fully transparent source', BLANK, BLANK, false],
    ['a result with visible pixels', MIXED, MIXED, false],
    ['a full-colour image', MIXED, BLANK, true],
  ])('no hint for %s', async (_, source, result, fullColor) => {
    if (fullColor) img.setAttribute('data-fullcolor', '1');

    setup(source, result);
    await imageEdit.colorInvert(img);
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('no hint when inverting fails', async () => {
    mockJimpColorInvert.mockResolvedValue('');
    setup(MIXED, BLANK);
    await imageEdit.colorInvert(img);
    expect(mockOpenMessage).not.toHaveBeenCalled();
    expect(mockPopById).toHaveBeenCalledWith('photo-edit-processing');
  });
});

test.each([
  [12, 1, 0],
  [1, 12, 3],
])('trapezoid keeps a finite scanline and matching control points for a %i by %i image', (width, height, dir) => {
  const image = document.createElement('canvas');

  image.width = width;
  image.height = height;

  const output = imageEdit.trapezoid(image, { dir, returnType: 'canvas' }) as HTMLCanvasElement;
  const args = jest.mocked(output.getContext('2d')!.drawImage).mock.calls[0].slice(1);

  expect(args.every(Number.isFinite)).toBe(true);
  expect(
    imageEdit
      .calculateTrapezoidPoints([[0, 0]], width, height, { dir })
      .flat()
      .every(Number.isFinite),
  ).toBe(true);
});
