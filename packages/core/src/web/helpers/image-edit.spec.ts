jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));

const mockBeginUndoableChange = jest.fn();
const mockFinishUndoableChange = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: jest.fn(),
  beginUndoableChange: (...args: unknown[]) => mockBeginUndoableChange(...args),
  finishUndoableChange: (...args: unknown[]) => mockFinishUndoableChange(...args),
}));
jest.mock('@core/app/svgedit/operations/pathActions', () => ({ simplifyPath: jest.fn() }));
jest.mock('@core/helpers/api/ai-image-process', () => ({
  estimateUpscaleMs: jest.fn(),
  processImageWithAi: jest.fn(),
}));

const mockJimpColorInvert = jest.fn();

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
jest.mock('@core/app/svgedit/operations/move', () => ({ moveElements: jest.fn() }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  popById: (...args: unknown[]) => mockPopById(...args),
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

const mockAppendSVGString = jest.fn();

jest.mock('imagetracerjs', () => ({ appendSVGString: (...args: unknown[]) => mockAppendSVGString(...args) }));

const mockAddCommandToHistory = jest.fn();
const mockAddSvgElementFromJson = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (args: unknown) => void) =>
    callback({
      Canvas: {
        addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
        addSvgElementFromJson: (...args: unknown[]) => mockAddSvgElementFromJson(...args),
        getNextId: () => 'svg_9',
        getRoot: () => ({ createSVGTransform: () => ({ setScale: jest.fn() }) }),
        pathActions: { convertPath: (path: Element) => path.getAttribute('d'), fixEnd: jest.fn() },
        pushGroupProperties: jest.fn(),
        setSvgElemSize: jest.fn(),
      },
      Edit: { transformlist: { getTransformList: () => ({ insertItemBefore: jest.fn() }) } },
    }),
}));

class MockWorker {
  onerror: ((e: unknown) => void) | null = null;

  onmessage: ((e: { data: unknown }) => void) | null = null;

  postMessage = () =>
    setTimeout(() => this.onmessage?.({ data: { svg: '<svg><path d="M0 0H8V2H3V9Z"/></svg>', sx: 1, sy: 1 } }), 0);

  terminate = jest.fn();
}

jest.mock('@core/helpers/image-edit-workers', () => ({
  createImageTracerWorker: () => new MockWorker(),
  createPotraceWorker: () => new MockWorker(),
}));

import { makeUse } from '@core/app/svgedit/bitmapInstances/model';
import { moveElements } from '@core/app/svgedit/operations/move';

import imageEdit from './image-edit';

const SVG_NS = 'http://www.w3.org/2000/svg';

describe('traceImage', () => {
  let img: SVGImageElement;
  let tracedPath: SVGPathElement;

  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';

    const svg = document.createElementNS(SVG_NS, 'svg');

    img = document.createElementNS(SVG_NS, 'image') as SVGImageElement;
    img.setAttribute('xlink:href', 'blob:img');
    img.getBBox = () => ({ height: 10, width: 10, x: 0, y: 0 }) as DOMRect;
    svg.appendChild(img);
    document.body.appendChild(svg);

    tracedPath = document.createElementNS(SVG_NS, 'path');
    mockAddSvgElementFromJson.mockImplementation(({ element }: { element: string }) => {
      if (element === 'path') return tracedPath;

      // the group the tracer fills: one visible path
      const g = document.createElementNS(SVG_NS, 'g') as SVGGElement;
      const child = document.createElementNS(SVG_NS, 'path');

      child.setAttribute('d', 'M0 0 L1 1');
      g.appendChild(child);
      g.getBBox = () => ({ height: 10, width: 10, x: 0, y: 0 }) as DOMRect;
      svg.appendChild(g);

      return g;
    });
    mockDeleteElements.mockReturnValue({ isEmpty: () => false });
    mockImageData.mockImplementation((_url: string, { onComplete }: { onComplete: (r: unknown) => void }) =>
      onComplete({ data: 'gray' }),
    );
  });

  test('the new path stays selected after the image is deleted', async () => {
    await imageEdit.traceImage(img);

    expect(mockDeleteElements).toHaveBeenCalledWith([img], true);
    expect(mockSelectOnly).toHaveBeenLastCalledWith([tracedPath], true);
    expect(mockSelectOnly.mock.invocationCallOrder.at(-1)).toBeGreaterThan(
      mockDeleteElements.mock.invocationCallOrder[0],
    );
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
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
    copy.getBBox = () => ({ height: 10, width: 10, x: 20, y: 10 }) as DOMRect;

    await imageEdit[action](copy);

    expect(moveElements).toHaveBeenCalledWith([20], [10], [tracedPath], false);
    expect(tracedPath.getAttribute('transform')).toBe(transform);
    expect(sibling.hasAttribute('transform')).toBe(false);
    expect(img.getAttribute('xlink:href')).toBe('blob:img');
    expect(mockDeleteElements).toHaveBeenCalledTimes(action === 'traceImage' ? 1 : 0);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('an empty result keeps the image and selects it', async () => {
    mockAddSvgElementFromJson.mockImplementation(() => {
      const g = document.createElementNS(SVG_NS, 'g') as SVGGElement;

      g.getBBox = () => ({ height: 10, width: 10, x: 0, y: 0 }) as DOMRect;

      return g;
    });

    await imageEdit.traceImage(img);

    expect(mockDeleteElements).not.toHaveBeenCalled();
    expect(mockSelectOnly).toHaveBeenLastCalledWith([img]);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });
});

describe('colorInvert', () => {
  const MIXED = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255]);
  const OPAQUE = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255]);
  const BLANK = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 0]);
  let img: SVGImageElement;

  /** the source decodes to `source`, the rendered inverted image to `result` */
  const setup = (source: Uint8ClampedArray, result: Uint8ClampedArray) => {
    mockImageData.mockImplementation((url: string, { onComplete }: { onComplete: (r: unknown) => void }) =>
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
    mockJimpColorInvert.mockResolvedValue('blob:inverted');
    mockFinishUndoableChange.mockReturnValue({ isEmpty: () => true });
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
