const mockAddSubCommand = jest.fn();
const mockBatchCommand = jest.fn();
const mockInsertElementCommand = jest.fn();

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    addSubCommand = mockAddSubCommand;

    constructor(...args: any[]) {
      mockBatchCommand(...args);
    }
  },
  ChangeElementCommand: jest.fn(),
  InsertElementCommand: class {
    constructor(...args: any[]) {
      mockInsertElementCommand(...args);
    }
  },
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

const mockGetCurrentLayerElement = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerElement: () => mockGetCurrentLayerElement(),
}));

const mockPlaceNewContent = jest.fn();

jest.mock(
  '@core/app/svgedit/operations/placeNewContent',
  () =>
    (...args: any[]) =>
      mockPlaceNewContent(...args),
);

const mockSelectOnly = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ selectOnly: (...args: any[]) => mockSelectOnly(...args) }));
jest.mock('@core/app/svgedit/workarea', () => ({ height: 2100, width: 3000 }));

const mockUpdateElementColor = jest.fn();

jest.mock(
  '@core/helpers/color/updateElementColor',
  () =>
    (...args: any[]) =>
      mockUpdateElementColor(...args),
);

let mockNextId = 0;

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: any) => callback({ Canvas: { getNextId: () => `svg_${(mockNextId += 1)}` } }),
}));

import { canInsertIntoCurrentLayer, insertArtwork, isLargerThanWorkarea } from './insertArtwork';
import type { ArtworkRecord } from './types';

const SVG = 'http://www.w3.org/2000/svg';

const seal: ArtworkRecord = {
  bounds: { height: 180, width: 350, x: 100, y: 200 },
  createdAt: 1,
  id: 'artwork-1',
  markup: `<g xmlns="${SVG}"><path d="M0 0H350V180H0Z M100 50V130H250V50Z" fill-rule="evenodd" transform="rotate(15 175 90)"/><line x1="0" y1="0" x2="350" y2="0"/></g>`,
  name: 'Shop seal',
  nameKey: 'shop seal',
  version: 1,
};

describe('insertArtwork', () => {
  let layer: SVGGElement;

  beforeEach(() => {
    jest.clearAllMocks();
    mockNextId = 0;
    document.body.innerHTML = `<svg xmlns="${SVG}"><g class="layer" id="layer"><title>Layer 1</title></g></svg>`;
    layer = document.getElementById('layer') as unknown as SVGGElement;
    mockGetCurrentLayerElement.mockReturnValue(layer);
  });

  test('resolves a group stroke before recolouring, including explicit opt-outs', () => {
    const markup = `<g xmlns="${SVG}" stroke="red"><g><path d="M0 0H1"/><path d="M1 1H2" stroke="none"/></g></g>`;
    const copy = insertArtwork({ ...seal, markup })!;

    expect(Array.from(copy.querySelectorAll('path'), (elem) => elem.getAttribute('stroke'))).toEqual(['red', 'none']);
  });

  test('places an independent copy with fresh ids on the current layer as one undo step, selected', () => {
    const placement = { coveredBy: null };
    const copy = insertArtwork(seal, placement)!;

    expect(copy.parentElement).toBe(layer);
    expect(copy.id).toBe('svg_1');
    expect(Array.from(copy.querySelectorAll('*'), (elem) => elem.id)).toEqual(['svg_2', 'svg_3']);
    // the saved geometry is untouched: no scaling to the icon size, transforms and holes kept
    expect(copy.querySelector('path')!.getAttribute('transform')).toBe('rotate(15 175 90)');
    expect(copy.querySelector('path')!.getAttribute('fill-rule')).toBe('evenodd');
    // the destination layer colours it
    expect(mockUpdateElementColor).toHaveBeenCalledWith(copy, { preserveFillOpacity: true, preserveStrokeWidth: true });
    expect(mockInsertElementCommand).toHaveBeenCalledWith(copy);
    expect(mockPlaceNewContent).toHaveBeenCalledWith([copy], expect.anything(), placement);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenCalledWith([copy]);
  });

  test('compensates for the destination scale in the same undo step', () => {
    layer.setAttribute('transform', 'scale(2)');

    const inverse = () => ({ a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0 });
    const frame = { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0, inverse };

    Object.assign(layer.parentElement!, { getScreenCTM: () => ({ inverse: () => ({ multiply: () => frame }) }) });
    Object.assign(layer, { getScreenCTM: () => frame });
    mockPlaceNewContent.mockImplementationOnce(([copy]) => copy.setAttribute('transform', 'translate(50 60)'));

    const copy = insertArtwork(seal)!;

    expect(copy).toHaveAttribute('transform', 'matrix(0.5 0 0 0.5 0 0) translate(50 60)');
    expect(mockAddSubCommand).toHaveBeenCalledTimes(2);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('two inserts are two separate copies', () => {
    const first = insertArtwork(seal)!;
    const second = insertArtwork(seal)!;

    expect(first).not.toBe(second);
    expect(first.id).not.toBe(second.id);
    expect(layer.querySelectorAll(':scope > g')).toHaveLength(2);
  });

  test.each([
    ['hidden', 'display', 'none'],
    ['locked', 'data-lock', 'true'],
    ['a printing layer', 'data-module', '5'],
  ])('refuses a %s target layer before adding anything', (_, attribute, value) => {
    layer.setAttribute(attribute, value);

    expect(canInsertIntoCurrentLayer()).toBe(false);
    expect(() => insertArtwork(seal)).toThrow();
    expect(layer.children).toHaveLength(1);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('a stored fragment that does not read back inserts nothing', () => {
    expect(insertArtwork({ ...seal, markup: '<script>alert(1)</script>' })).toBeNull();
    expect(layer.children).toHaveLength(1);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('a failure part-way takes the copy out again', () => {
    mockPlaceNewContent.mockImplementationOnce(() => {
      throw new Error('placement');
    });

    expect(() => insertArtwork(seal)).toThrow('placement');
    expect(layer.children).toHaveLength(1);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockSelectOnly).not.toHaveBeenCalled();
  });

  test('tells artwork larger than the work area, which keeps its size instead of being scaled', () => {
    expect(isLargerThanWorkarea({ height: 180, width: 350, x: 0, y: 0 })).toBe(false);
    expect(isLargerThanWorkarea({ height: 180, width: 3010, x: 0, y: 0 })).toBe(true);
    expect(isLargerThanWorkarea({ height: 2200, width: 10, x: 0, y: 0 })).toBe(true);
  });
});
