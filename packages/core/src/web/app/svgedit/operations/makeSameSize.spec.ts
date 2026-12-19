import { CanvasMode } from '@core/app/constants/canvasMode';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { SelectionManager } from '@core/app/svgedit/selection/SelectionManager';

jest.mock('@core/app/svgedit/selector', () => ({
  getSelectorManager: () => ({ releaseSelector: jest.fn(), requestSelector: jest.fn() }),
}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/layer/layer-helper', () => ({
  // the real one's shape: the layer element as well, which hides a hidden layer's members while selected
  getObjectLayer: (element: Element) => {
    const title = element.getAttribute('data-original-layer') || element.parentElement!.id;

    return { elem: document.getElementById(title), title };
  },
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerElement: () => document.getElementById('layer1'),
  getLayerElementByName: (name: string) => document.getElementById(name),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: jest.fn(),
  tempGroupSelectedElements: jest.fn(),
}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) => callback({ Canvas: { call: jest.fn() } }),
  getSVGEdit: () => window.svgedit,
}));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: { getState: () => ({ mode: CanvasMode.Draw }) },
}));
jest.mock('@core/app/svgedit/text/fitText', () => ({ setFitTextBBox: jest.fn() }));
jest.mock('@core/app/svgedit/text/textedit', () => ({ isFitText: () => false }));

// jsdom lacks native SVG transforms. Retain the exact operations supplied to the SVG DOM,
// recording the resulting transform in the real history command instead of normalizing its attributes.
let mockStart: null | string;

jest.mock('@core/app/svgedit/transform/recalculate', () => ({
  recalculateDimensions: (element) => new history.ChangeElementCommand(element, { transform: mockStart }),
  setStartTransform: (value) => {
    mockStart = value;
  },
}));

import { setFitTextBBox } from '../text/fitText';

import { makeSameSize } from './makeSameSize';

beforeEach(() => {
  jest.clearAllMocks();
  undoManager.resetUndoStack();
  document.body.innerHTML =
    '<svg id="svgcontent"><g id="layer1"><rect id="wide" width="80" height="10"/></g><g id="layer2"><rect id="locked" transform="rotate(90 20 30)" data-ratiofixed="true" width="20" height="60"/><g id="group"><rect width="40" height="20"/></g></g></svg>';

  const svg = document.querySelector('svg')!;

  Object.assign(svg, {
    createSVGTransform: () => ({
      setScale(x: number, y: number) {
        this.value = `scale(${x} ${y})`;
      },
      setTranslate(x: number, y: number) {
        this.value = `translate(${x} ${y})`;
      },
      value: '',
    }),
  });
  window.svgedit.transformlist = {
    getTransformList: (element: Element) => ({
      appendItem: ({ value }) =>
        element.setAttribute('transform', [element.getAttribute('transform'), value].filter(Boolean).join(' ')),
    }),
    removeElementFromListMap: jest.fn(),
  };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };

  const elements = ['wide', 'locked', 'group'].map(
    (id) => document.getElementById(id)! as unknown as SVGGraphicsElement,
  );

  for (const element of elements) {
    const shape = element.tagName === 'g' ? element.firstElementChild! : element;

    element.getBBox = () =>
      ({
        height: Number(shape.getAttribute('height')),
        width: Number(shape.getAttribute('width')),
        x: 10,
        y: 15,
      }) as DOMRect;
  }
  jest.mocked(selectionManager.getSelectedElements).mockReturnValue(elements);
});

test.each([
  ['width', 'wide', 'locked', 'scale(4 4)', 'scale(2 1)'],
  ['height', 'locked', 'wide', 'scale(1 6)', 'scale(1 3)'],
] as const)(
  '%s uses each local top-left and one reversible batch across layers',
  (axis, reference, resized, scale, groupScale) => {
    const before = document.body.innerHTML;
    const ref = document.getElementById(reference)!;
    const previous = ref.getAttribute('transform');

    makeSameSize(axis);
    expect(ref.getAttribute('transform')).toBe(previous);
    expect(document.getElementById(resized)!.getAttribute('transform')).toContain(
      `translate(10 15) ${scale} translate(-10 -15)`,
    );
    expect(document.getElementById('group')!.getAttribute('transform')).toContain(groupScale);
    expect(document.getElementById('locked')!.getAttribute('transform')).toMatch(/^rotate\(90/);
    expect(document.getElementById('group')!.parentElement!.id).toBe('layer2');
    expect(selectionManager.tempGroupSelectedElements).toHaveBeenCalled();

    const after = document.body.innerHTML;

    expect(undoManager.getUndoStackSize()).toBe(1);
    expect(undoManager.undo()).toBe(true);
    expect(document.body.innerHTML).toBe(before);
    expect(undoManager.redo()).toBe(true);
    expect(document.body.innerHTML).toBe(after);
  },
);

test('a temporary multi-selection restores both layers and sibling order through resize, undo and redo', () => {
  const manager = new SelectionManager();
  const svg = document.querySelector('svg')!;
  const objects = selectionManager.getSelectedElements();
  const ids = () => objects.map((element) => [element.id, element.parentElement!.id, element.nextElementSibling?.id]);
  const layers = ids();

  type Canvas = Parameters<SelectionManager['init']>[0];

  const canvas: Partial<Canvas> = {
    addCommandToHistory: (command) => undoManager.addCommandToHistory(command),
    addSvgElementFromJson: <T>({ attr }: { attr: Record<string, unknown> }) => {
      const group = document.createElementNS(svg.namespaceURI!, 'g') as SVGGElement;

      Object.entries(attr).forEach(([key, value]) => group.setAttribute(key, String(value)));
      group.getBBox = () => ({ height: 60, width: 80, x: 10, y: 15 }) as DOMRect;

      return group as T;
    },
    call: jest.fn(),
    getNextId: () => 'selection',
    pushGroupProperties: jest.fn(),
  };

  manager.init(canvas as Canvas, {} as Parameters<SelectionManager['init']>[1]);
  manager.multiSelect(objects);
  jest
    .mocked(selectionManager.getSelectedElements)
    .mockImplementation((ungroup) => manager.getSelectedElements(ungroup));
  jest.mocked(selectionManager.tempGroupSelectedElements).mockImplementation(manager.tempGroupSelectedElements);
  makeSameSize('width');
  expect(manager.isMultiSelecting).toBe(true);
  expect(document.querySelector('[data-tempgroup]')?.children).toHaveLength(3);
  manager.clearSelection();
  expect(ids()).toEqual(layers);
  expect(undoManager.getUndoStackSize()).toBe(1);
  expect(undoManager.undo()).toBe(true);
  expect(document.getElementById('locked')).toHaveAttribute('transform', 'rotate(90 20 30)');
  expect(ids()).toEqual(layers);
  expect(undoManager.redo()).toBe(true);
  expect(document.getElementById('locked')!.getAttribute('transform')).toContain('scale(4 4)');
  expect(ids()).toEqual(layers);
});

test('same height scales the constraint of a wrapping text box with the text', () => {
  const [small, large] = selectionManager.getSelectedElements();

  small.setAttribute('data-fit-text', '1');
  jest.mocked(selectionManager.getSelectedElements).mockReturnValue([small, large]);
  makeSameSize('height');
  expect(setFitTextBBox).toHaveBeenCalledWith(
    small,
    { height: 60, width: 480 },
    expect.objectContaining({ addToHistory: false }),
  );
});

test('treats a cross-layer group as a single reference width and keeps its members in place', () => {
  const [first, last, other] = selectionManager.getSelectedElements() as SVGGraphicsElement[];

  document.querySelectorAll('#layer1, #layer2').forEach((layer) => layer.classList.add('layer'));
  first.setAttribute('data-group-ids', 'a');
  last.setAttribute('data-group-ids', 'a');
  last.getBBox = () => ({ height: 20, width: 30, x: 100, y: 15 }) as DOMRect;

  const before = document.body.innerHTML;

  makeSameSize('width');
  expect(first).not.toHaveAttribute('transform');
  expect(last).toHaveAttribute('transform', 'rotate(90 20 30)');
  expect(other.getAttribute('transform')).toContain('scale(3 1)');
  expect(undoManager.undo()).toBe(true);
  expect(document.body.innerHTML).toBe(before);
  expect(undoManager.redo()).toBe(true);
  expect(other.getAttribute('transform')).toContain('scale(3 1)');
});

test('scales a smaller group and the spacing between its members about one common origin', () => {
  const [, first, last] = selectionManager.getSelectedElements();

  document.querySelectorAll('#layer1, #layer2').forEach((layer) => layer.classList.add('layer'));
  first.setAttribute('data-group-ids', 'a');
  last.setAttribute('data-group-ids', 'a');

  const before = document.body.innerHTML;

  makeSameSize('width');
  expect(first).toHaveAttribute('transform', 'matrix(2 0 0 1 -10 0) rotate(90 20 30)');
  expect(last).toHaveAttribute('transform', 'matrix(2 0 0 1 -10 0)');
  expect(undoManager.undo()).toBe(true);
  expect(document.body.innerHTML).toBe(before);
});
