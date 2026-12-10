jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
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
jest.mock('@core/app/svgedit/transform/rotation', () => ({ setRotationAngle: jest.fn() }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  popById: (...args: unknown[]) => mockPopById(...args),
}));
jest.mock(
  '@core/helpers/image-data',
  () =>
    (_url: string, { onComplete }: { onComplete: (r: unknown) => void }) =>
      onComplete({ data: 'gray' }),
);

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
        setSvgElemSize: jest.fn(),
      },
      Edit: { utilities: { getRotationAngle: () => 0 } },
    }),
}));

class MockWorker {
  onerror: ((e: unknown) => void) | null = null;

  onmessage: ((e: { data: unknown }) => void) | null = null;

  postMessage = () => setTimeout(() => this.onmessage?.({ data: { svg: '<svg />' } }), 0);

  terminate = jest.fn();
}

jest.mock('@core/helpers/image-edit-workers', () => ({
  createImageTracerWorker: () => new MockWorker(),
  createPotraceWorker: () => new MockWorker(),
}));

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
