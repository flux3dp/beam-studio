import textEdit from '../text/textedit';

import imageContourDetection, { type ImageContour } from './imageContourDetection';
import autoAlign, { AutoAlignManager } from './index';

const mockGetSelectedElements = jest.fn();
const mockGetBBox = jest.fn();

jest.mock('../selection', () => ({ getSelectedElements: () => mockGetSelectedElements() }));
jest.mock('../utils/getBBox', () => ({ getBBox: (element: Element) => mockGetBBox(element) }));
jest.mock('../transform/rotation', () => ({ getRotationAngle: () => 0 }));
jest.mock('../text/textedit', () => ({ renderText: jest.fn() }));
jest.mock('../workarea', () => ({ zoomRatio: 1 }));
jest.mock('./imageContourDetection', () => ({ contours: [], isEnabled: () => true }));
jest.mock('../canvases/scope', () => ({ isLayerOnCanvas: (layer: Element) => !layer.hasAttribute('data-canvas-id') }));

describe('temporary alignment guides', () => {
  const target: ImageContour = {
    bbox: [0, 0, 80, 40],
    center: [40, 20],
    contour: [],
    id: 'target',
    rect: { angle: 0, center: [40, 20], height: 40, rectangularity: 1, width: 80 },
  };

  beforeEach(() => {
    document.body.innerHTML = '<svg id="svgcontent"><g class="layer"><path id="align_line_artwork"/></g></svg>';
    imageContourDetection.contours = [target];
  });

  test('clears lines, labels and object guides without searching the document for each history subcommand', () => {
    const manager = new AutoAlignManager();
    const content = document.getElementById('svgcontent')!;
    const original = content.innerHTML;

    manager.drawAlignLine(10, 10, { x: 20, y: 50 }, { x: 60, y: 20 });
    manager.drawObjectCenterGuides(target);
    expect(manager.getRotationSnap(1, { x: 40, y: 20 })).toBe(0);
    expect(content.querySelectorAll(':scope > path')).toHaveLength(5);
    expect(content.querySelectorAll(':scope > text')).toHaveLength(2);

    const scan = jest.spyOn(document, 'querySelectorAll');

    try {
      for (let i = 0; i < 100; i++) manager.clearAlignLines();

      expect(scan).not.toHaveBeenCalled();
      expect(content.innerHTML).toBe(original);
    } finally {
      scan.mockRestore();
    }
  });

  test('can clear a partially drawn guide and a new guide with the same id on the next gesture', () => {
    const manager = new AutoAlignManager();
    const draw = () => manager.drawAlignLine(10, 10, { x: 20, y: 50 }, null);

    jest.mocked(textEdit.renderText).mockImplementationOnce(() => {
      throw new Error('render interrupted');
    });
    expect(draw).toThrow('render interrupted');
    manager.clearAlignLines();
    expect(document.getElementById('align_text_x_0')).toBeNull();

    draw();
    expect(document.getElementById('align_line_x_0')).not.toBeNull();
    manager.clearAlignLines();
    expect(document.getElementById('align_line_x_0')).toBeNull();
  });
});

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

  test('hidden objects and layers cannot pull the pointer off the visible artwork', () => {
    document.getElementById('a')!.setAttribute('visibility', 'hidden');
    document.querySelector<SVGElement>('#b')!.style.display = 'none';
    manager.collectAlignPoints();
    expect(manager.findMatchedAlignPoints(20, 10).nearest.x).toBeNull();
    expect(manager.findMatchedAlignPoints(200, 10).nearest.x).toBeNull();

    document.getElementById('a')!.removeAttribute('visibility');
    document.querySelector<SVGElement>('g.layer')!.style.display = 'none';
    manager.collectAlignPoints();
    expect(manager.findMatchedAlignPoints(20, 10).nearest.x).toBeNull();
  });

  test.each([
    [
      { x: 50, y: 10 },
      { x: 51, y: 10 },
    ],
    [
      { x: 20, y: 50 },
      { x: 20, y: 51 },
    ],
  ])('Shift preserves the locked drag axis when aligning to %j', (anchor, expected) => {
    document.getElementById('b')!.remove();
    mockGetSelectedElements.mockReturnValue([document.getElementById('a')]);

    const enabled = jest.spyOn(autoAlign, 'isEnabled').mockReturnValue(true);

    try {
      autoAlign.captureSelection();
      autoAlign.collectAlignPoints();
      autoAlign.addAlignPoint(anchor.x + 1, anchor.y + 1);

      const start = { x: 20, y: 10 };
      const delta = autoAlign.getDragDelta(anchor, start, true);

      expect({ x: start.x + delta.x, y: start.y + delta.y }).toEqual(expected);
    } finally {
      enabled.mockRestore();
      autoAlign.clearAlignLines();
    }
  });

  test('snaps a dragged edge to x=0 and draws its guide', () => {
    document.getElementById('b')!.remove();
    mockGetSelectedElements.mockReturnValue([document.getElementById('a')]);

    const enabled = jest.spyOn(autoAlign, 'isEnabled').mockReturnValue(true);

    try {
      autoAlign.captureSelection();
      autoAlign.collectAlignPoints();
      autoAlign.addAlignPoint(0, 100);
      imageContourDetection.contours = [];

      expect(autoAlign.getDragDelta({ x: 2, y: 10 }, { x: 20, y: 10 }).x).toBe(-20);
      expect(document.querySelector('[id^="align_line_x_"]')).not.toBeNull();
    } finally {
      enabled.mockRestore();
      autoAlign.clearAlignLines();
    }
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
