import langEn from '@core/app/lang/en';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { getDerivedData } from '@core/app/stores/selectedElementStore';
import { HistoryEventTypes } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { copyForBackgroundSave } from '@core/app/svgedit/selection/tempGroupFreeScene';

import { buildProjection } from './projection';
import { getStackSteps, moveStack } from './stack';
import { useObjectListStore } from './store';

jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/app/svgedit/autoAlign', () => ({
  batchSelectionChanges: (change: () => void) => change(),
  collectAlignPoints: jest.fn(),
}));
jest.mock('@core/app/svgedit/selector', () => ({
  getSelectorManager: () => ({ releaseSelector: jest.fn(), requestSelector: jest.fn() }),
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ height: 10, width: 10, x: 0, y: 0 }) }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (name: string) => document.getElementById(name),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (element: Element) => {
    const title = element.closest('g.layer')?.id ?? element.getAttribute('data-original-layer');

    return title ? { elem: document.getElementById(title), title } : null;
  },
}));

const el = (id: string) => document.getElementById(id) as unknown as SVGElement;
const select = (...ids: string[]) => selectionManager.multiSelect(ids.map(el));
const paintOrder = (root: Element = el('svgcontent')) => Array.from(root.querySelectorAll('#Cut > rect'), (e) => e.id);
const listOrder = () =>
  buildProjection([{ group: el('Cut') as SVGGElement, name: 'Cut' }], {
    currentLayerName: 'Cut',
    root: el('svgcontent'),
    tagNames: langEn.topbar.tag_names,
  }).layers[0].objects.map((entry) => entry.id);

beforeEach(() => {
  undoManager.resetUndoStack();
  document.body.innerHTML =
    '<svg id="svgcontent"><g class="layer" id="Cut"><title>Cut</title>' +
    '<rect id="a"/><rect id="b" transform="translate(9 10)"/><rect id="c"/><rect id="d"/></g>' +
    '<g class="layer" id="Mark"><title>Mark</title><rect id="e"/></g></svg>';
  type Init = Parameters<typeof selectionManager.init>;

  const canvas: Partial<Init[0]> = {
    addCommandToHistory: (command) => undoManager.addCommandToHistory(command),
    addSvgElementFromJson: <T>({ attr }: { attr: Record<string, unknown> }) => {
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      Object.entries(attr).forEach(([key, value]) => group.setAttribute(key, String(value)));

      return group as T;
    },
    call: jest.fn(),
    getNextId: () => 'selection',
    pushGroupProperties: jest.fn(),
  };

  selectionManager.init(canvas as Init[0], {} as Init[1]);
  undoManager.setHandler({
    // The canvas releases any live temporary selection before replaying a history step.
    handleHistoryEvent: (event) => {
      if (event === HistoryEventTypes.BEFORE_UNAPPLY || event === HistoryEventTypes.BEFORE_APPLY) {
        selectionManager.clearSelection();
      }
    },
    renderText: jest.fn(),
  });
});

afterEach(() => selectionManager.clearSelection());

test.each([
  ['forward', 'b', 'c', 'adbc', 'move_at_front'],
  ['forward', 'c', 'b', 'adbc', 'move_at_front'],
  ['backward', 'b', 'c', 'bcad', 'move_at_back'],
  ['backward', 'c', 'b', 'bcad', 'move_at_back'],
] as const)(
  '%s with %s then %s keeps the selection and one history step',
  (direction, first, second, after, reason) => {
    const b = el('b');

    select(first, second);
    expect(listOrder()).toEqual(['d', 'c', 'b', 'a']);
    moveStack(getStackSteps()![direction]);

    const [selection] = selectionManager.getSelectedElements();

    expect(getDerivedData(selection).nodeType).toBe('multi_select');
    expect(Array.from(selection.children)).toEqual([b, el('c')]);
    expect(listOrder()).toEqual([...after].reverse());
    expect(paintOrder(copyForBackgroundSave(el('svgcontent'), 'Cut'))).toEqual([...after]);
    expect(getStackSteps()![direction]).toBe(reason);
    moveStack(getStackSteps()![direction]);
    expect(undoManager.getUndoStackSize()).toBe(1);
    expect(undoManager.undo()).toBe(true);
    expect(paintOrder()).toEqual(['a', 'b', 'c', 'd']);
    expect(undoManager.redo()).toBe(true);
    expect(paintOrder()).toEqual([...after]);
    expect(el('b')).toBe(b);
    expect(b).toHaveAttribute('transform', 'translate(9 10)');
    expect(el('Cut').firstElementChild?.tagName).toBe('title');
    expect(document.querySelector('[data-tempgroup], [data-next-sibling]')).toBeNull();
  },
);

test('successive steps use the new neighbours, keeping three selected objects in paint order', () => {
  select('c', 'b', 'a');
  el('selection').insertAdjacentHTML('beforeend', '<rect data-imageborder="true"/>');
  moveStack(getStackSteps()!.forward);
  expect(listOrder()).toEqual(['c', 'b', 'a', 'd']);
  moveStack(getStackSteps()!.backward);
  selectionManager.clearSelection();
  expect(paintOrder()).toEqual(['a', 'b', 'c', 'd']);
  expect(undoManager.getUndoStackSize()).toBe(2);
  undoManager.undo();
  expect(paintOrder()).toEqual(['d', 'a', 'b', 'c']);
  undoManager.undo();
  expect(paintOrder()).toEqual(['a', 'b', 'c', 'd']);
});

test.each([
  ['a', 'c'],
  ['b', 'e'],
])('a gap or another layer (%s, %s) leaves the temporary group untouched', (a, b) => {
  select(a, b);

  const before = el('svgcontent').outerHTML;
  const steps = getStackSteps()!;

  expect(steps).toEqual({ backward: 'move_adjacent', forward: 'move_adjacent' });
  moveStack(steps.forward);
  moveStack(steps.backward);
  expect(el('svgcontent').outerHTML).toBe(before);
  expect(undoManager.getUndoStackSize()).toBe(0);
});

test('locks, hidden neighbours, changed selection and stale layers cannot commit a pending step', () => {
  select('b', 'c');

  const step = getStackSteps()!.forward;

  el('d').setAttribute('display', 'none');
  expect(getStackSteps()!.forward).toBe('move_protected');
  expect(getStackSteps()!.backward).toMatchObject({ neighbour: el('a') });
  moveStack(step);
  el('d').removeAttribute('display');
  el('a').setAttribute('data-lock', 'true');
  expect(getStackSteps()!.backward).toBe('move_protected');
  el('Cut').setAttribute('data-lock', 'true');
  expect(getStackSteps()!.forward).toBe('move_protected');
  moveStack(step);
  el('Cut').removeAttribute('data-lock');
  el('b').setAttribute('data-lock', 'true');
  expect(getStackSteps()!.forward).toBe('move_protected');
  el('b').removeAttribute('data-lock');
  select('a', 'b', 'c');
  moveStack(step);
  select('b', 'c');
  el('d').remove();
  moveStack(step);
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(selectionManager.isMultiSelecting).toBe(true);
});

test('a remembered search does not block the canvas after closing the object list', () => {
  select('b', 'c');
  useCanvasStore.setState({ drawerMode: 'object-list' });
  useObjectListStore.setState({ query: 'Cut' });
  expect(getStackSteps()!.backward).toBe('move_search');
  expect(getStackSteps()!.forward).toBe('move_search');
  useCanvasStore.setState({ drawerMode: 'none' });
  expect(getStackSteps()!.forward).toMatchObject({ neighbour: el('d') });
});
