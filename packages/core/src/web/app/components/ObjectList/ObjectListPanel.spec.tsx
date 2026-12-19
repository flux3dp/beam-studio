import React from 'react';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';

const mockLeaveScope = jest.fn();
const mockEnterScope = jest.fn(() => mockLeaveScope);

jest.mock('@core/helpers/shortcuts', () => ({ enterScope: () => mockEnterScope() }));

const mockGetSelectedElements = jest.fn((): SVGElement[] => []);
const mockSelectOnly = jest.fn();
const mockMultiSelect = jest.fn();
const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/autoAlign', () => ({
  batchSelectionChanges: (change: () => void) => change(),
}));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: (...args: unknown[]) => mockClearSelection(...args),
  getSelectedElements: () => mockGetSelectedElements(),
  multiSelect: (...args: unknown[]) => mockMultiSelect(...args),
  selectOnly: (...args: unknown[]) => mockSelectOnly(...args),
}));

const mockSetSelectedLayers = jest.fn();
const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () =>
    Array.from(document.querySelectorAll('#svgcontent > g.layer')).map((group) => ({
      getGroup: () => group,
      getName: () => group.querySelector('title')!.textContent,
    })),
  getCurrentLayerElement: () =>
    Array.from(document.querySelectorAll('#svgcontent > g.layer')).find(
      (group) => group.querySelector('title')!.textContent === useLayerStore.getState().currentLayerName,
    ) ?? null,
  setSelectedLayers: (...args: unknown[]) => mockSetSelectedLayers(...args),
}));

let mockConfirmAnswer = true;
const mockConfirmPrintingBoundary = jest.fn((_sources: SVGGElement[], _dest: string, onConfirm: () => void) => {
  if (mockConfirmAnswer) onConfirm();
});

jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

// the existing move-to-layer batch: append to the layer, one move command
jest.mock('@core/helpers/layer/moveToLayer', () => (layerName: string, elements: SVGElement[]) => {
  const { BatchCommand, MoveElementCommand } = jest.requireActual('@core/app/svgedit/history/history');
  const layer = Array.from(document.querySelectorAll('g.layer')).find(
    (group) => group.querySelector('title')!.textContent === layerName,
  )!;
  const batch = new BatchCommand('Move Elements to Layer');

  elements.forEach((element) => {
    const oldNextSibling = element.nextSibling;
    const oldParent = element.parentNode!;

    layer.appendChild(element);
    batch.addSubCommand(new MoveElementCommand(element, oldNextSibling, oldParent));
  });

  return batch;
});

jest.mock('@core/helpers/layer/layer-helper', () => ({
  confirmPrintingBoundary: (...args: [SVGGElement[], string, () => void]) => mockConfirmPrintingBoundary(...args),
  getObjectLayer: (element: Element) => {
    const layer = element.closest('g.layer');

    return layer ? { elem: layer, title: layer.querySelector('title')!.textContent } : null;
  },
}));

let mockMouseMode = 'select';
const mockClickSelect = jest.fn((..._args: unknown[]) => {
  mockMouseMode = 'select';
});

jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ getMouseMode: () => mockMouseMode }));
jest.mock('@core/app/actions/canvas/clickSelect', () => ({
  clickSelect: (...args: unknown[]) => mockClickSelect(...args),
}));
jest.mock('@core/helpers/system-helper', () => ({ isMac: () => false }));
jest.mock('@core/app/widgets/dockable/utils', () => ({
  getDrawerContainer: () => document.getElementById('drawer-container'),
}));

// jsdom has no PointerEvent: a MouseEvent that carries a pointer id is enough for the grip
class MockPointerEvent extends MouseEvent {
  pointerId: number;

  constructor(type: string, init: ConstructorParameters<typeof MouseEvent>[1] & { pointerId?: number } = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
  }
}

window.PointerEvent ??= MockPointerEvent as unknown as typeof PointerEvent;

import ObjectListPanel from './ObjectListPanel';
import { useObjectListStore } from './store';

const fixture = `
  <svg id="svgcontent" xmlns="http://www.w3.org/2000/svg">
    <g class="layer" data-color="#ff0000"><title>Cut</title><rect id="rect" /><ellipse id="oval" /></g>
    <g class="layer" data-color="#0000ff"><title>Mark</title>
      <text id="label"><tspan>Front plate</tspan></text><image id="photo" />
    </g>
  </svg>
  <div id="drawer-container"></div>
  <button id="left-ObjectList" type="button">Object List</button>`;

const element = (id: string) => document.getElementById(id) as unknown as SVGElement;
const row = (name: RegExp | string) => screen.getByRole('treeitem', { name });
const tree = () => screen.getByRole('tree');

/** What the editor reports after a selection change: the store update the panel follows */
const reportSelection = (elements: SVGElement[]) => {
  mockGetSelectedElements.mockReturnValue(elements);
  act(() => useSelectedElementStore.getState().setSelectedElement(elements[0] ?? null, elements));
};

const renderPanel = (currentLayerName = 'Mark') => {
  useLayerStore.setState({ currentLayerName, layers: [{} as never, {} as never] });
  useCanvasStore.setState({ drawerMode: 'object-list' });

  return render(<ObjectListPanel />);
};

describe('ObjectListPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = fixture;
    mockMouseMode = 'select';
    mockConfirmAnswer = true;
    mockGetSelectedElements.mockReturnValue([]);
    useObjectListStore.setState({
      anchorKey: null,
      expanded: new Set(),
      focusKey: null,
      isInitialized: false,
      query: '',
      savedScrollTop: null,
      scope: null,
      searchCollapsed: new Set(),
    });
  });

  test('reveals a selected row moved to another layer from outside the list', async () => {
    renderPanel();
    reportSelection([element('photo')]);
    expect(row('Cut, 2 objects')).toHaveAttribute('aria-expanded', 'false');
    element('rect').parentElement!.appendChild(element('photo'));
    expect(await screen.findByRole('treeitem', { name: 'Image, Cut' })).toHaveAttribute('aria-selected', 'true');
  });

  test('refreshes the row type after converting a text label to a text box in place', async () => {
    renderPanel();
    expect(row('Front plate, Text, Mark')).toBeInTheDocument();
    element('label').setAttribute('data-fit-text', '1');
    expect(await screen.findByRole('treeitem', { name: 'Front plate, Text Box, Mark' })).toBeInTheDocument();
  });

  test('opens beside the toolbar with layers frontmost first and the current layer open', () => {
    renderPanel();

    const panel = screen.getByRole('region', { name: 'Object List' });

    expect(document.getElementById('drawer-container')).toContainElement(panel);
    expect(within(panel).getByRole('note')).toHaveTextContent('4');
    expect(screen.getAllByRole('treeitem').map((item) => item.getAttribute('aria-label'))).toEqual([
      'Mark, 2 objects',
      'Image, Mark',
      'Front plate, Text, Mark',
      'Cut, 2 objects',
    ]);
    expect(row('Mark, 2 objects')).toHaveAttribute('aria-expanded', 'true');
    expect(row('Cut, 2 objects')).toHaveAttribute('aria-expanded', 'false');
  });

  test('switching canvas clears the old search and expands the new current layer', () => {
    renderPanel();
    act(() => useObjectListStore.getState().setQuery('plate'));

    act(() => {
      document.getElementById('svgcontent')!.innerHTML = '<g class="layer"><title>Back@@c-back</title><rect/></g>';
      useCanvasesStore.setState({ activeCanvasId: 'c-back' });
      useLayerStore.setState({ currentLayerName: 'Back@@c-back', layers: [{} as never] });
    });
    reportSelection([]);
    expect(useObjectListStore.getState().query).toBe('');
    expect(row('Back, 1 object')).toHaveAttribute('aria-expanded', 'true');
  });

  test('stays closed outside Draw and when another drawer owns the slot', () => {
    useCanvasStore.setState({ drawerMode: 'ai-generate' });

    const { container } = render(<ObjectListPanel />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('region')).toBeNull();
  });

  test('selects a covered label on click and makes its layer current, without closing', () => {
    renderPanel('Cut');
    fireEvent.click(row('Mark, 2 objects'));
    fireEvent.click(row('Front plate, Text, Mark'));

    expect(mockSelectOnly).toHaveBeenCalledWith([element('label')], true);
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Mark']);
    expect(useCanvasStore.getState().drawerMode).toBe('object-list');

    reportSelection([element('label')]);
    expect(row('Front plate, Text, Mark')).toHaveAttribute('aria-selected', 'true');
  });

  test('a single group member uses the selection that expands cross-layer groups', () => {
    element('photo').setAttribute('data-group-ids', 'pair');
    element('oval').setAttribute('data-group-ids', 'pair');
    renderPanel();
    fireEvent.click(row('Image, Mark'));

    expect(mockMultiSelect).toHaveBeenCalledWith([element('photo')]);
    expect(mockSelectOnly).not.toHaveBeenCalled();
  });

  test('a drawing tool hands over to Select before the list selects', () => {
    mockMouseMode = 'rect';
    renderPanel();
    fireEvent.click(row('Image, Mark'));

    expect(mockClickSelect).toHaveBeenCalledWith(false);
    expect(mockSelectOnly).toHaveBeenCalledWith([element('photo')], true);
  });

  test('a tutorial that keeps the drawing tool keeps the selection too', () => {
    mockMouseMode = 'rect';
    mockClickSelect.mockImplementationOnce(() => {});
    renderPanel();
    fireEvent.click(row('Image, Mark'));

    expect(mockSelectOnly).not.toHaveBeenCalled();
  });

  test('Shift selects the range in list order across layers, Ctrl toggles, and the last toggle clears', () => {
    renderPanel();
    fireEvent.click(row('Cut, 2 objects'));
    fireEvent.click(row('Image, Mark'));
    reportSelection([element('photo')]);

    fireEvent.click(row('Oval, Cut'), { shiftKey: true });
    expect(mockMultiSelect).toHaveBeenLastCalledWith([element('photo'), element('label'), element('oval')]);

    reportSelection([element('photo'), element('label'), element('oval')]);
    fireEvent.click(row('Front plate, Text, Mark'), { ctrlKey: true });
    expect(mockMultiSelect).toHaveBeenLastCalledWith([element('photo'), element('oval')]);

    reportSelection([element('oval')]);
    fireEvent.click(row('Oval, Cut'), { ctrlKey: true });
    expect(mockClearSelection).toHaveBeenCalled();
  });

  test('a new drawing selection replaces the old range anchor in the list', () => {
    renderPanel();
    fireEvent.click(row('Cut, 2 objects'));
    fireEvent.click(row('Front plate, Text, Mark'));
    reportSelection([element('label')]);
    reportSelection([element('photo')]);

    fireEvent.click(row('Oval, Cut'), { shiftKey: true });
    expect(mockMultiSelect).toHaveBeenLastCalledWith([element('photo'), element('label'), element('oval')]);
    reportSelection([element('photo'), element('label'), element('oval')]);
    fireEvent.click(row('Front plate, Text, Mark'), { shiftKey: true });
    expect(mockMultiSelect).toHaveBeenLastCalledWith([element('photo'), element('label')]);
    reportSelection([]);
    expect(useObjectListStore.getState().anchorKey).toBeNull();
  });

  test('Shift+Down keeps extending from where the range started', () => {
    renderPanel();
    act(() => tree().focus());
    fireEvent.click(row('Cut, 2 objects'));
    fireEvent.keyDown(tree(), { key: 'Home' });
    fireEvent.keyDown(tree(), { key: 'ArrowDown' });
    fireEvent.keyDown(tree(), { key: 'ArrowDown', shiftKey: true });
    fireEvent.keyDown(tree(), { key: 'ArrowDown', shiftKey: true });
    fireEvent.keyDown(tree(), { key: 'ArrowDown', shiftKey: true });

    // Image, Front plate, (the Cut heading), Oval
    expect(mockMultiSelect).toHaveBeenLastCalledWith([element('photo'), element('label'), element('oval')]);
  });

  test('a canvas selection opens its layer and highlights its row', () => {
    renderPanel();
    expect(screen.queryByRole('treeitem', { name: 'Oval, Cut' })).toBeNull();

    reportSelection([element('oval')]);

    expect(row('Cut, 2 objects')).toHaveAttribute('aria-expanded', 'true');
    expect(row('Oval, Cut')).toHaveAttribute('aria-selected', 'true');

    reportSelection([]);
    expect(row('Oval, Cut')).toHaveAttribute('aria-selected', 'false');
  });

  test('protected objects stay discoverable but cannot be selected', () => {
    document.querySelector('g.layer')!.setAttribute('data-lock', 'true');
    renderPanel();
    fireEvent.click(row('Cut, 2 objects, Layer locked'));

    const locked = row('Oval, Cut, Layer locked');

    expect(locked).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(locked);
    expect(mockSelectOnly).not.toHaveBeenCalled();
  });

  test.each(['ArrowDown', 'Enter'])('search handles %s before it can reach canvas shortcuts', (key) => {
    renderPanel();

    const search = screen.getByRole('textbox', { name: 'Search objects' });
    const shortcut = jest.fn();

    document.addEventListener('keydown', shortcut);
    fireEvent.change(search, { target: { value: 'plate' } });
    fireEvent.keyDown(search, { key });
    document.removeEventListener('keydown', shortcut);
    expect(tree()).toHaveFocus();
    expect(shortcut).not.toHaveBeenCalled();
  });

  test('search keeps headings for matches, says when nothing matches, and Clear search restores the list', () => {
    renderPanel();

    const search = screen.getByRole('textbox', { name: 'Search objects' });

    fireEvent.change(search, { target: { value: 'plate' } });
    expect(screen.getAllByRole('treeitem').map((item) => item.getAttribute('aria-label'))).toEqual([
      'Mark, 1 object',
      'Front plate, Text, Mark',
    ]);
    expect(screen.getByText('Matches: 1 of 4')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'nothing here' } });
    expect(screen.getByText('No matching objects')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

    expect(search).toHaveValue('');
    expect(screen.getAllByRole('treeitem')).toHaveLength(4);
  });

  test('a changed query reveals matches even in a layer collapsed during the last search', () => {
    renderPanel('Cut');

    const search = screen.getByRole('textbox', { name: 'Search objects' });

    fireEvent.change(search, { target: { value: 'Mark' } });
    fireEvent.click(row('Mark, 2 objects'));
    expect(row('Mark, 2 objects')).toHaveAttribute('aria-expanded', 'false');
    fireEvent.change(search, { target: { value: 'plate' } });
    expect(row('Front plate, Text, Mark')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: '' } });
    expect(row('Mark, 2 objects')).toHaveAttribute('aria-expanded', 'false');
  });

  test('a search that hides part of the selection says so', () => {
    renderPanel();
    reportSelection([element('photo')]);
    fireEvent.change(screen.getByRole('textbox', { name: 'Search objects' }), { target: { value: 'plate' } });

    expect(screen.getByText(/Selected but not in the results: 1/)).toBeInTheDocument();
  });

  test('a deep selection stays virtual and clearing a zero-result search restores the scroll position', () => {
    const layer = element('photo').closest('g.layer')!;

    layer.insertAdjacentHTML(
      'beforeend',
      Array.from({ length: 3000 }, (_, index) => `<path id="trace_${index}" />`).join(''),
    );
    renderPanel();
    reportSelection([element('trace_0')]);

    const offset = tree().scrollTop;
    const search = screen.getByRole('textbox', { name: 'Search objects' });

    expect(offset).toBeGreaterThan(90000);
    expect(screen.getAllByRole('treeitem').length).toBeLessThanOrEqual(50);
    expect(row(/#trace_0,/)).toHaveAttribute('aria-selected', 'true');
    fireEvent.change(search, { target: { value: 'no such path' } });
    expect(screen.queryByRole('tree')).toBeNull();
    fireEvent.change(search, { target: { value: '' } });
    expect(tree().scrollTop).toBe(offset);
    expect(row(/#trace_0,/)).toHaveAttribute('aria-selected', 'true');
  });

  test('the keyboard moves focus without selecting, Enter selects, arrows never reach the canvas', () => {
    const onWindowKey = jest.fn();

    window.addEventListener('keydown', onWindowKey);
    renderPanel();
    act(() => tree().focus());
    expect(tree()).toHaveAttribute('aria-activedescendant', row('Mark, 2 objects').id);

    fireEvent.keyDown(tree(), { key: 'ArrowDown' });
    fireEvent.keyDown(tree(), { key: 'ArrowDown' });
    expect(tree()).toHaveAttribute('aria-activedescendant', row('Front plate, Text, Mark').id);
    expect(mockSelectOnly).not.toHaveBeenCalled();
    expect(onWindowKey).not.toHaveBeenCalled();

    fireEvent.keyDown(tree(), { key: 'Enter' });
    expect(mockSelectOnly).toHaveBeenCalledWith([element('label')], true);

    // Left goes to the layer, Left again closes it
    fireEvent.keyDown(tree(), { key: 'ArrowLeft' });
    fireEvent.keyDown(tree(), { key: 'ArrowLeft' });
    expect(row('Mark, 2 objects')).toHaveAttribute('aria-expanded', 'false');
    fireEvent.keyDown(tree(), { key: 'ArrowRight' });
    expect(row('Mark, 2 objects')).toHaveAttribute('aria-expanded', 'true');
    window.removeEventListener('keydown', onWindowKey);
  });

  test('Escape closes the panel and hands focus back to its toolbar button', () => {
    renderPanel();
    act(() => tree().focus());
    fireEvent.keyDown(tree(), { key: 'Escape' });

    expect(useCanvasStore.getState().drawerMode).toBe('none');
    expect(document.activeElement).toBe(document.getElementById('left-ObjectList'));
  });

  test('the close button closes the panel', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Close object list' }));

    expect(useCanvasStore.getState().drawerMode).toBe('none');
  });

  describe('rename', () => {
    const nameField = () => screen.getByRole('textbox', { name: 'Object name' });

    test('double-clicking a name edits it in place; Enter saves one undo step and the row and search follow', async () => {
      renderPanel();
      fireEvent.doubleClick(within(row('Image, Mark')).getByText('Image'));

      const field = nameField() as HTMLInputElement;

      expect(field).toHaveValue('Image');
      expect(document.activeElement).toBe(field);
      expect([field.selectionStart, field.selectionEnd]).toEqual([0, 5]);

      fireEvent.change(field, { target: { value: '  Front artwork ' } });
      fireEvent.keyDown(field, { key: 'Enter' });

      expect(element('photo').getAttribute('data-object-name')).toBe('Front artwork');
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('textbox', { name: 'Object name' })).toBeNull();
      expect(document.activeElement).toBe(tree());
      await waitFor(() => expect(row('Front artwork, Image, Mark')).toBeInTheDocument());

      fireEvent.change(screen.getByRole('textbox', { name: 'Search objects' }), { target: { value: 'artwork' } });
      expect(row('Front artwork, Image, Mark')).toBeInTheDocument();
    });

    test('Escape, leaving the field or an untouched fallback label change nothing', () => {
      renderPanel();
      fireEvent.doubleClick(within(row('Image, Mark')).getByText('Image'));
      fireEvent.keyDown(nameField(), { key: 'Escape' });
      // the Escape stayed in the field: the panel is still open
      expect(useCanvasStore.getState().drawerMode).toBe('object-list');

      fireEvent.doubleClick(within(row('Image, Mark')).getByText('Image'));
      fireEvent.change(nameField(), { target: { value: 'Typed but left' } });
      fireEvent.blur(nameField());

      fireEvent.doubleClick(within(row('Image, Mark')).getByText('Image'));
      fireEvent.keyDown(nameField(), { key: 'Enter' });

      expect(element('photo').hasAttribute('data-object-name')).toBe(false);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('a name over 128 characters is explained and not saved; a blank one clears the name', async () => {
      element('label').setAttribute('data-object-name', 'Plate');
      renderPanel();
      fireEvent.doubleClick(within(row('Plate, Text, Mark')).getByText('Plate'));
      expect(nameField()).toHaveValue('Plate');

      fireEvent.change(nameField(), { target: { value: 'x'.repeat(129) } });
      fireEvent.keyDown(nameField(), { key: 'Enter' });
      expect(nameField()).toHaveAttribute('aria-invalid', 'true');
      expect(await screen.findByText('Names can be up to 128 characters')).toBeInTheDocument();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();

      fireEvent.change(nameField(), { target: { value: '   ' } });
      fireEvent.keyDown(nameField(), { key: 'Enter' });
      expect(element('label').hasAttribute('data-object-name')).toBe(false);
      await waitFor(() => expect(row('Front plate, Text, Mark')).toBeInTheDocument());
    });

    test('Shift+F10 opens the row menu, whose Rename edits the focused row', async () => {
      renderPanel();
      act(() => tree().focus());
      fireEvent.keyDown(tree(), { key: 'ArrowDown' });
      fireEvent.keyDown(tree(), { key: 'F10', shiftKey: true });

      const rename = await screen.findByRole('menuitem', { name: 'Rename' });

      expect(mockEnterScope).toHaveBeenCalledTimes(1);
      fireEvent.click(rename);
      expect(mockLeaveScope).toHaveBeenCalledTimes(1);
      expect(nameField()).toHaveValue('Image');
    });

    test('protected rows offer no rename', () => {
      document.querySelectorAll('g.layer')[1].setAttribute('display', 'none');
      renderPanel();
      fireEvent.doubleClick(within(row('Image, Mark, Layer hidden')).getByText('Image'));

      expect(screen.queryByRole('textbox', { name: 'Object name' })).toBeNull();
      expect(within(row('Image, Mark, Layer hidden')).queryByRole('button')).toBeNull();
    });
  });

  describe('reorder within a layer', () => {
    const markOrder = () => Array.from(document.querySelectorAll('g.layer')[1].children).map((child) => child.id);

    test('Alt+Up brings the focused object forward one step as one undo step; at the front it does nothing', () => {
      renderPanel();
      act(() => tree().focus());
      fireEvent.keyDown(tree(), { key: 'ArrowDown' });
      fireEvent.keyDown(tree(), { key: 'ArrowDown' });
      expect(tree()).toHaveAttribute('aria-activedescendant', row('Front plate, Text, Mark').id);

      fireEvent.keyDown(tree(), { altKey: true, key: 'ArrowUp' });
      expect(markOrder()).toEqual(['', 'photo', 'label']);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);

      // focus stays with the object, now at the front
      fireEvent.keyDown(tree(), { altKey: true, key: 'ArrowUp' });
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });

    test('the row menu offers Bring Forward and Send Backward where there is room', async () => {
      renderPanel();
      fireEvent.contextMenu(row('Image, Mark'));

      expect(await screen.findByRole('menuitem', { name: /Bring Forward/ })).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(screen.getByRole('menuitem', { name: /Send Backward/ }));
      expect(markOrder()).toEqual(['', 'photo', 'label']);
    });

    test('a selected row moves the whole run and keeps the keyboard focus, with no multi-row drag', async () => {
      element('photo').insertAdjacentHTML('afterend', '<rect id="front"/>');
      renderPanel();
      reportSelection([element('photo'), element('label')]);

      const photo = row('Image, Mark');

      expect(photo.querySelector('[class*="grip"]')).toBeNull();
      fireEvent.click(within(photo).getByRole('button'));
      expect(await screen.findByRole('menuitem', { name: /Send Backward/ })).toHaveTextContent('Already at the back');
      expect(screen.getByRole('menuitem', { name: /Move to Layer/ })).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(screen.getByRole('menuitem', { name: /Bring Forward/ }));
      expect(markOrder()).toEqual(['', 'front', 'label', 'photo']);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(tree());
      await waitFor(() => expect(photo).toHaveAttribute('aria-posinset', '1'));
      fireEvent.keyDown(tree(), { altKey: true, key: 'ArrowDown' });
      expect(markOrder()).toEqual(['', 'label', 'photo', 'front']);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(2);
    });

    test('an unselected row, a search and a cross-layer selection explain why a pair cannot move', async () => {
      element('photo').insertAdjacentHTML('afterend', '<rect id="front"/>');
      renderPanel();
      reportSelection([element('label'), element('front')]);
      fireEvent.contextMenu(row('Image, Mark'));

      const forward = () => screen.findByRole('menuitem', { name: /Bring Forward/ });

      expect(await forward()).toHaveTextContent('Open the menu on a selected object');
      reportSelection([element('photo'), element('rect')]);
      expect(await forward()).toHaveTextContent('Select adjacent objects in the same layer');
      reportSelection([element('label'), element('photo')]);
      fireEvent.change(screen.getByRole('textbox', { name: 'Search objects' }), { target: { value: 'Image' } });
      expect(await forward()).toHaveTextContent('Clear the search to reorder objects');
      expect(await forward()).toHaveAttribute('aria-disabled', 'true');
      fireEvent.keyDown(tree(), { altKey: true, key: 'ArrowUp' });
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('an adjacent object replaced since the menu opened is not moved', async () => {
      element('photo').insertAdjacentHTML('afterend', '<rect id="front"/>');
      renderPanel();
      reportSelection([element('photo'), element('label')]);
      fireEvent.contextMenu(row('Image, Mark'));

      const forward = await screen.findByRole('menuitem', { name: /Bring Forward/ });

      element('front').replaceWith(element('front').cloneNode());
      fireEvent.click(forward);
      expect(markOrder()).toEqual(['', 'label', 'photo', 'front']);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('dragging a grip below another row restacks behind it and selects the dragged object', () => {
      renderPanel();

      const grip = row('Image, Mark').querySelector('[class*="grip"]')!;

      // rows are 32 px tall below a 4 px inset: Mark 4–36, Image 36–68, Front plate 68–100
      fireEvent.pointerDown(grip, { button: 0, clientY: 50, pointerId: 1 });
      fireEvent.pointerMove(window, { clientY: 90, pointerId: 1 });
      expect(mockSelectOnly).toHaveBeenCalledWith([element('photo')], true);
      // the line below Front plate (68–100), named after its layer
      expect(document.querySelector('[class*="dropLine"]')).toHaveStyle({ top: '96px' });
      expect(document.querySelector('[class*="dropLabel"]')).toHaveTextContent('Mark');
      fireEvent.pointerUp(window, { clientY: 90, pointerId: 1 });

      expect(markOrder()).toEqual(['', 'photo', 'label']);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });

    test('Escape cancels a drag; a hidden layer is refused', () => {
      document.querySelectorAll('g.layer')[0].setAttribute('display', 'none');
      renderPanel('Cut');
      fireEvent.click(row('Mark, 2 objects'));

      const grip = () => row('Image, Mark').querySelector('[class*="grip"]')!;

      fireEvent.pointerDown(grip(), { button: 0, clientY: 50, pointerId: 1 });
      fireEvent.pointerMove(window, { clientY: 90, pointerId: 1 });
      fireEvent.keyDown(window, { key: 'Escape' });
      fireEvent.pointerUp(window, { clientY: 90, pointerId: 1 });
      expect(useCanvasStore.getState().drawerMode).toBe('object-list');

      // the Cut heading sits at 100–132 with Mark open
      fireEvent.pointerDown(grip(), { button: 0, clientY: 50, pointerId: 2 });
      fireEvent.pointerMove(window, { clientY: 120, pointerId: 2 });
      fireEvent.pointerUp(window, { clientY: 120, pointerId: 2 });

      expect(markOrder()).toEqual(['', 'label', 'photo']);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('no grips while searching or with several objects selected', () => {
      renderPanel();
      expect(row('Image, Mark').querySelector('[class*="grip"]')).not.toBeNull();

      reportSelection([element('photo'), element('label')]);
      expect(row('Image, Mark').querySelector('[class*="grip"]')).toBeNull();

      reportSelection([]);
      fireEvent.change(screen.getByRole('textbox', { name: 'Search objects' }), { target: { value: 'mark' } });
      expect(row('Image, Mark').querySelector('[class*="grip"]')).toBeNull();
    });
  });

  describe('move between layers', () => {
    /** Hover Move to Layer and pick a layer from its submenu */
    const pickLayer = async (name: string) => {
      const title = await screen.findByRole('menuitem', { name: /^Move to Layer/ });

      fireEvent.mouseEnter(title);
      fireEvent.click(await screen.findByRole('menuitem', { name }));
    };
    const order = () =>
      Array.from(document.querySelectorAll('g.layer')).map((layer) =>
        Array.from(layer.children)
          .map((child) => child.id)
          .filter(Boolean),
      );

    test('dropping beside a row in another layer moves it there in one step, after the printing question', () => {
      renderPanel();
      fireEvent.click(row('Cut, 2 objects'));

      // Mark 4–36, Image 36–68, Front plate 68–100, Cut 100–132, Oval 132–164, Rectangle 164–196
      const grip = row('Image, Mark').querySelector('[class*="grip"]')!;

      fireEvent.pointerDown(grip, { button: 0, clientY: 50, pointerId: 1 });
      fireEvent.pointerMove(window, { clientY: 170, pointerId: 1 });
      expect(document.querySelector('[class*="dropLabel"]')).toHaveTextContent('Move to Cut');
      fireEvent.pointerUp(window, { clientY: 170, pointerId: 1 });

      expect(mockConfirmPrintingBoundary).toHaveBeenCalledWith(
        [document.querySelectorAll('g.layer')[1]],
        'Cut',
        expect.any(Function),
      );
      // in front of the rectangle: right after it in paint order
      expect(order()).toEqual([['rect', 'photo', 'oval'], ['label']]);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Cut']);
      expect(mockSelectOnly).toHaveBeenLastCalledWith([element('photo')], true);
    });

    test('a declined printing question moves nothing', async () => {
      mockConfirmAnswer = false;
      renderPanel();
      fireEvent.contextMenu(row('Image, Mark'));
      await pickLayer('Cut');

      expect(mockConfirmPrintingBoundary).toHaveBeenCalled();
      expect(order()).toEqual([
        ['rect', 'oval'],
        ['label', 'photo'],
      ]);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('Move to Layer is off when the only other layer is locked', async () => {
      document.querySelectorAll('g.layer')[0].setAttribute('data-lock', 'true');
      renderPanel();
      fireEvent.contextMenu(row('Image, Mark'));

      expect(await screen.findByRole('menuitem', { name: /^Move to Layer/ })).toHaveAttribute('aria-disabled', 'true');
    });

    test('Move to Layer moves to the front of the chosen layer', async () => {
      renderPanel();
      fireEvent.contextMenu(row('Front plate, Text, Mark'));
      await pickLayer('Cut');

      expect(order()).toEqual([['rect', 'oval', 'label'], ['photo']]);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });
  });

  test('a blank document says so, with its layer counted at zero', () => {
    document.body.innerHTML = `
      <svg id="svgcontent"><g class="layer"><title>Layer 1</title></g></svg>
      <div id="drawer-container"></div>`;
    useLayerStore.setState({ currentLayerName: 'Layer 1', layers: [{} as never] });
    useCanvasStore.setState({ drawerMode: 'object-list' });
    render(<ObjectListPanel />);

    expect(screen.getByText('No objects yet')).toBeInTheDocument();
    expect(row('Layer 1, 0 objects')).toBeInTheDocument();
  });
});
