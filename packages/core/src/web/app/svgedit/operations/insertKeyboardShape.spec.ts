import { MessageLevel } from '@core/app/actions/message-caller';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

const mockAddSvgElementFromJson = jest.fn();
const mockCleanupElement = jest.fn();
const mockCall = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) =>
    callback({
      Canvas: {
        addSvgElementFromJson: (...args) => mockAddSvgElementFromJson(...args),
        call: (...args) => mockCall(...args),
        cleanupElement: (...args) => mockCleanupElement(...args),
        getCurrentShape: () => ({ opacity: 1 }),
        getNextId: () => 'svg_9',
      },
    }),
}));

const mockGetCurrentLayer = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayer: () => mockGetCurrentLayer(),
}));

const mockResetView = jest.fn();
const mockWorkarea = {
  boundary: { maxX: 3000, maxY: 2100, minX: 0, minY: 0 },
  resetView: () => mockResetView(),
  zoomRatio: 1,
};

jest.mock('@core/app/svgedit/workarea', () => mockWorkarea);

const mockSelectOnly = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ selectOnly: (...args) => mockSelectOnly(...args) }));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args) => mockAddCommandToHistory(...args),
}));

jest.mock('@core/app/svgedit/history/history', () => ({
  InsertElementCommand: class {
    elem: Element;

    constructor(elem: Element) {
      this.elem = elem;
    }
  },
}));

const mockUpdateElementColor = jest.fn();

jest.mock(
  '@core/helpers/color/updateElementColor',
  () =>
    (...args) =>
      mockUpdateElementColor(...args),
);

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args) => mockOpenMessage(...args) },
  MessageLevel: jest.requireActual('@core/app/actions/message-caller').MessageLevel,
}));

const mockSetMouseMode = jest.fn();

jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({
  setMouseMode: (...args) => mockSetMouseMode(...args),
}));

const mockKeepFocusDuring = jest.fn((change: () => void) => change());

jest.mock('@core/app/stores/selectedElementStore', () => ({
  keepFocusDuring: (change: () => void) => mockKeepFocusDuring(change),
}));

import { getKeyboardShapePlacement, insertKeyboardShape, LAYER_UNAVAILABLE_MESSAGE_KEY } from './insertKeyboardShape';

const makeLayer = ({ locked = false, visible = true } = {}) => {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  if (locked) group.setAttribute('data-lock', 'true');

  return { getGroup: () => group, isVisible: () => visible };
};

/** a view of 1000 x 800 css px, scrolled so that the document point (x, y) is at its top left corner */
const setView = ({ x, y, zoom = 1 }: { x: number; y: number; zoom?: number }) => {
  mockWorkarea.zoomRatio = zoom;

  const workarea = document.getElementById('workarea')!;

  workarea.scrollLeft = 100 + x * zoom;
  workarea.scrollTop = 200 + y * zoom;
};

describe('insertKeyboardShape', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '<div id="workarea"></div><svg><svg id="svgcontent" x="100" y="200"></svg></svg>';

    const workarea = document.getElementById('workarea')!;

    Object.defineProperty(workarea, 'clientWidth', { value: 1000 });
    Object.defineProperty(workarea, 'clientHeight', { value: 800 });
    useGlobalPreferenceStore.setState({ show_rulers: false });
    mockWorkarea.boundary = { maxX: 3000, maxY: 2100, minX: 0, minY: 0 };
    mockGetCurrentLayer.mockReturnValue(makeLayer());
    mockAddSvgElementFromJson.mockImplementation(({ element }) =>
      document.createElementNS('http://www.w3.org/2000/svg', element),
    );
  });

  test('adds a 20 x 20 mm rectangle in the middle of the visible work area as one undo step', () => {
    setView({ x: 1000, y: 500 });

    expect(insertKeyboardShape('rect')).toBe(true);
    expect(mockAddSvgElementFromJson).toHaveBeenCalledWith({
      attr: {
        fill: 'none',
        'fill-opacity': 0,
        height: 200,
        id: 'svg_9',
        opacity: 1,
        stroke: '#000',
        width: 200,
        x: 1400,
        y: 800,
      },
      curStyles: false,
      element: 'rect',
    });

    const [element] = mockAddSvgElementFromJson.mock.results.map(({ value }) => value);

    expect(mockUpdateElementColor).toHaveBeenCalledWith(element);
    expect(element.getAttribute('style')).toBe('pointer-events:inherit');
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory.mock.calls[0][0].elem).toBe(element);
    // selected, back in Select, without taking focus off the canvas
    expect(mockKeepFocusDuring).toHaveBeenCalledTimes(1);
    expect(mockSetMouseMode).toHaveBeenCalledWith('select');
    expect(mockSelectOnly).toHaveBeenCalledWith([element], true);
    expect(mockResetView).not.toHaveBeenCalled();
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('adds an oval of 10 mm radii; the size does not depend on the zoom', () => {
    setView({ x: 0, y: 0, zoom: 0.5 });
    insertKeyboardShape('ellipse');
    expect(mockAddSvgElementFromJson).toHaveBeenCalledWith(
      expect.objectContaining({
        attr: expect.objectContaining({ cx: 1000, cy: 800, rx: 100, ry: 100 }),
        element: 'ellipse',
      }),
    );
  });

  test('uses only the part of the view that shows the work area, and leaves the rulers out', () => {
    useGlobalPreferenceStore.setState({ show_rulers: true });
    // the view spans x 2600..3600 and y 1900..2700; the work area ends at 3000 x 2100
    setView({ x: 2600, y: 1900 });

    expect(getKeyboardShapePlacement()).toEqual({ cx: 2807.5, cy: 2000, size: 200 });
  });

  test('keeps the whole shape inside the work area', () => {
    setView({ x: 2950, y: 2050 });

    expect(getKeyboardShapePlacement()).toEqual({ cx: 2900, cy: 2000, size: 200 });
  });

  test('respects a work area that starts above zero', () => {
    mockWorkarea.boundary = { maxX: 3000, maxY: 2000, minX: 0, minY: -500 };
    // the view spans y -600..200
    setView({ x: 0, y: -600 });

    expect(getKeyboardShapePlacement()).toEqual({ cx: 500, cy: -150, size: 200 });
  });

  test('fits the work area to the window first when none of it is in view', () => {
    setView({ x: 5000, y: 5000 });

    expect(getKeyboardShapePlacement()).toEqual({ cx: 1500, cy: 1050, size: 200 });
    expect(mockResetView).toHaveBeenCalledTimes(1);
  });

  test('shrinks the shape to a work area smaller than 20 mm', () => {
    mockWorkarea.boundary = { maxX: 150, maxY: 400, minX: 0, minY: 0 };
    setView({ x: 0, y: 0 });

    expect(getKeyboardShapePlacement()).toEqual({ cx: 75, cy: 200, size: 150 });
  });

  test.each([
    ['locked', { locked: true }],
    ['hidden', { visible: false }],
  ])('adds nothing on a %s layer and says why', (_, layer) => {
    mockGetCurrentLayer.mockReturnValue(makeLayer(layer));
    setView({ x: 0, y: 0 });

    expect(insertKeyboardShape('rect')).toBe(false);
    expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockSelectOnly).not.toHaveBeenCalled();
    expect(mockSetMouseMode).not.toHaveBeenCalled();
    expect(mockResetView).not.toHaveBeenCalled();
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage.mock.calls[0][0]).toMatchObject({
      key: LAYER_UNAVAILABLE_MESSAGE_KEY,
      level: MessageLevel.WARNING,
    });
    expect(mockOpenMessage.mock.calls[0][0].content.props).toEqual({
      children: 'Select a visible, unlocked layer to add a shape.',
      role: 'alert',
    });
  });

  test('adds nothing without a current layer', () => {
    mockGetCurrentLayer.mockReturnValue(null);

    expect(insertKeyboardShape('ellipse')).toBe(false);
    expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
  });
});
