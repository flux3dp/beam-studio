import { AutoAlignManager } from './index';

const mockGetSelectedElements = jest.fn();
const mockGetBBox = jest.fn();

jest.mock('../selection', () => ({ getSelectedElements: () => mockGetSelectedElements() }));
jest.mock('../utils/getBBox', () => ({ getBBox: (element: Element) => mockGetBBox(element) }));
jest.mock('../transform/rotation', () => ({ getRotationAngle: () => 0 }));
jest.mock('../text/textedit', () => ({}));
jest.mock('../workarea', () => ({ zoomRatio: 1 }));
jest.mock('./imageContourDetection', () => ({}));
jest.mock('../canvases/scope', () => ({ isLayerOnCanvas: (layer: Element) => !layer.hasAttribute('data-canvas-id') }));

describe('snap targets during object list selection', () => {
  let manager: AutoAlignManager;

  beforeEach(() => {
    jest.clearAllMocks();
    manager = new AutoAlignManager();
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer"><title>Map</title><path id="a"/><path id="b"/></g>
        <g class="layer" display="none"><path id="hidden"/></g>
        <g class="layer" data-canvas-id="c1"><path id="other"/></g>
      </svg>`;
    mockGetBBox.mockImplementation(({ id }: Element) => ({
      height: 20,
      width: 20,
      x: id === 'a' ? 20 : 200,
      y: 10,
    }));
    mockGetSelectedElements.mockReturnValue([]);
  });

  test('a nested replacement measures only final unselected artwork once before returning', () => {
    manager.batchSelectionChanges(() => {
      manager.collectAlignPoints();
      manager.batchSelectionChanges(() => {
        mockGetSelectedElements.mockReturnValue([document.getElementById('a')]);
        manager.collectAlignPoints();
      });
      expect(mockGetBBox).not.toHaveBeenCalled();
    });

    expect(mockGetBBox).toHaveBeenCalledTimes(1);
    expect(mockGetBBox).toHaveBeenCalledWith(document.getElementById('b'));
    expect(manager.findMatchedAlignPoints(20, 10).nearest.x).toBeNull();
    expect(manager.findMatchedAlignPoints(200, 10).nearest.x).toMatchObject({ x: 200, y: 10 });
  });

  test('does no work on a no-op, flushes on failure and keeps normal collection synchronous', () => {
    manager.batchSelectionChanges(() => {});
    expect(mockGetBBox).not.toHaveBeenCalled();
    expect(() =>
      manager.batchSelectionChanges(() => {
        manager.collectAlignPoints();
        throw new Error('interrupted');
      }),
    ).toThrow('interrupted');
    expect(mockGetBBox).toHaveBeenCalledTimes(2);
    manager.collectAlignPoints();
    expect(mockGetBBox).toHaveBeenCalledTimes(4);
  });
});
