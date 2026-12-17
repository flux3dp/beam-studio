import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

jest.mock('@core/app/svgedit/operations/clipboard', () => ({
  pasteElements: jest.fn(),
}));

const mockFlipSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/operations/flip', () => ({
  flipSelectedElements: (...args: any[]) => mockFlipSelectedElements(...args),
}));

const mockIsMac = jest.fn().mockReturnValue(true);

jest.mock('@core/helpers/system-helper', () => ({
  ...jest.requireActual('@core/helpers/system-helper'),
  isMac: () => mockIsMac(),
}));

let mockMenuItems: Record<string, any> = {};

jest.mock('@core/app/constants/menuItems', () => ({
  get menuItems() {
    return mockMenuItems;
  },
}));

// menuItems computes its labels from isMac() when the module loads
const loadMenuItems = (mac: boolean) => {
  mockIsMac.mockReturnValue(mac);
  jest.isolateModules(() => {
    mockMenuItems = jest.requireActual('@core/app/constants/menuItems').menuItems;
  });
};

jest.mock('@core/app/actions/beambox/svg-editor', () => ({
  copySelected: jest.fn(),
  cutSelected: jest.fn(),
  deleteSelected: jest.fn(),
}));

const mockGetAllLayerNames = jest.fn();
const mockAddHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (command: unknown) => mockAddHistory(command),
}));
jest.mock('@core/app/svgedit/autoAlign', () => ({
  batchSelectionChanges: (change: () => void) => change(),
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayerNames: mockGetAllLayerNames,
}));

const getSVGAsync = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync,
}));

const cloneSelectedElements = jest.fn();
const groupSelectedElements = jest.fn();
const ungroupSelectedElement = jest.fn();

jest.mock('@core/app/svgedit/group/group', () => ({
  groupSelectedElements: (...args: any[]) => groupSelectedElements(...args),
  ungroupSelectedElement: (...args: any[]) => ungroupSelectedElement(...args),
}));

const moveTopBottomSelected = jest.fn();
const moveUpSelectedElement = jest.fn();
const moveDownSelectedElement = jest.fn();

getSVGAsync.mockImplementation((callback) => {
  callback({
    Canvas: {
      cloneSelectedElements,
      moveDownSelectedElement,
      moveTopBottomSelected,
      moveUpSelectedElement,
    },
  });
});

const getSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements,
  isTempGroup: () => false,
}));

const mockGetObjectLayer = jest.fn().mockReturnValue({ title: 'Layer 1' });
const mockMoveToOtherLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (...args: any[]) => mockGetObjectLayer(...args),
  moveToOtherLayer: (...args: any[]) => mockMoveToOtherLayer(...args),
}));

const mockHandleCanvasKeyDown = jest.fn();

jest.mock('@core/app/stores/canvas/utils/registerCanvasShortcuts', () => ({
  handleCanvasKeyDown: (...args: any[]) => mockHandleCanvasKeyDown(...args),
}));

import { useScreenStore } from '@core/app/stores/screenStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import Workarea from './Workarea';

describe('test workarea', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockGetAllLayerNames.mockReturnValue(['Layer 1', 'Layer 2']);
    getSelectedElements.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'rect')]);
    loadMenuItems(true);
    useScreenStore.setState({ isMobile: false });
  });

  test('should render correctly', async () => {
    const eventEmitter = eventEmitterFactory.createEventEmitter('workarea');
    const { baseElement, container, queryByText, unmount } = render(<Workarea className="mac" />);

    expect(baseElement).toMatchSnapshot();

    const checkState = async (state: {
      group: boolean;
      menuDisabled: boolean;
      paste: boolean;
      select: boolean;
      ungroup: boolean;
    }) => {
      const workarea = container.querySelector('#workarea')!;
      const menuDisabled = workarea.hasAttribute('disabled');

      // Open the dropdown to check menu item states
      await act(() => fireEvent.contextMenu(workarea));

      const cutItem = queryByText('Cut')?.closest('.ant-dropdown-menu-item');
      const pasteItem = queryByText('Paste')?.closest('.ant-dropdown-menu-item');
      const groupItem = queryByText('Group')?.closest('.ant-dropdown-menu-item');
      const ungroupItem = queryByText('Ungroup')?.closest('.ant-dropdown-menu-item');

      const select = cutItem ? !cutItem.classList.contains('ant-dropdown-menu-item-disabled') : false;
      const paste = pasteItem ? !pasteItem.classList.contains('ant-dropdown-menu-item-disabled') : false;
      const group = groupItem && select ? !groupItem.classList.contains('ant-dropdown-menu-item-disabled') : false;
      const ungroup =
        ungroupItem && select ? !ungroupItem.classList.contains('ant-dropdown-menu-item-disabled') : false;

      // Close the dropdown by clicking elsewhere
      await act(() => fireEvent.click(workarea));

      expect(state).toEqual({ group, menuDisabled, paste, select, ungroup });
    };

    await checkState({
      group: false,
      menuDisabled: false,
      paste: false,
      select: false,
      ungroup: false,
    });
    expect(eventEmitter.eventNames().length).toBe(1);

    act(() => eventEmitter.emit('update-context-menu', { paste: true, select: true }));
    await checkState({
      group: false,
      menuDisabled: false,
      paste: true,
      select: true,
      ungroup: false,
    });

    act(() => eventEmitter.emit('update-context-menu', { menuDisabled: true }));
    await checkState({
      group: false,
      menuDisabled: true,
      paste: false,
      select: false,
      ungroup: false,
    });

    expect(baseElement).toMatchSnapshot();

    // Test layer data
    expect(getSelectedElements).toHaveBeenCalled();
    expect(mockGetObjectLayer).toHaveBeenCalled();
    expect(mockGetAllLayerNames).toHaveBeenCalled();

    unmount();
    expect(eventEmitter.eventNames().length).toBe(0);
  });

  const openMenu = async (container: HTMLElement) => {
    await act(() => fireEvent.contextMenu(container.querySelector('#workarea')!));
  };

  const getItem = (baseElement: HTMLElement, label: string) =>
    [...baseElement.querySelectorAll('.ant-dropdown-menu-item')].find((item) =>
      item.querySelector('.ant-dropdown-menu-title-content')?.textContent?.startsWith(label),
    )!;

  test('the single-object canvas commands still use the original canvas methods', async () => {
    const { baseElement, container } = render(<Workarea className="mac" />);

    act(() => eventEmitterFactory.createEventEmitter('workarea').emit('update-context-menu', { select: true }));
    await openMenu(container);
    fireEvent.click(getItem(baseElement, 'Bring Forward'));
    await openMenu(container);
    fireEvent.click(getItem(baseElement, 'Send Backward'));
    expect(moveUpSelectedElement).toHaveBeenCalledTimes(1);
    expect(moveDownSelectedElement).toHaveBeenCalledTimes(1);
    expect(mockAddHistory).not.toHaveBeenCalled();
  });

  test('the canvas menu rechecks the live selection and never calls a single-object command on a pair', async () => {
    const { baseElement, container } = render(<Workarea className="mac" />);

    container.querySelector('#svgcanvas')!.innerHTML =
      '<svg id="svgcontent"><g class="layer"><rect id="a"/><rect id="b"/><rect id="c"/><rect id="d"/></g></svg>';

    const layer = container.querySelector('g.layer')!;
    const [a, b, c] = Array.from(layer.children);

    act(() => eventEmitterFactory.createEventEmitter('workarea').emit('update-context-menu', { select: true }));
    await openMenu(container);
    getSelectedElements.mockReturnValue([c, b]);
    fireEvent.click(getItem(baseElement, 'Bring Forward'));
    expect(moveUpSelectedElement).not.toHaveBeenCalled();
    expect(mockAddHistory).not.toHaveBeenCalled();
    await openMenu(container);
    fireEvent.click(getItem(baseElement, 'Bring Forward'));
    expect(Array.from(layer.children, ({ id }) => id)).toEqual(['a', 'd', 'b', 'c']);
    expect(mockAddHistory).toHaveBeenCalledTimes(1);
    await openMenu(container);
    expect(getItem(baseElement, 'Bring Forward')).toHaveTextContent('Already at the front');
    fireEvent.click(getItem(baseElement, 'Send Backward'));
    expect(Array.from(layer.children, ({ id }) => id)).toEqual(['a', 'b', 'c', 'd']);
    getSelectedElements.mockReturnValue([a, c]);
    await openMenu(container);
    for (const label of ['Bring Forward', 'Send Backward']) {
      const item = getItem(baseElement, label);

      expect(item).toHaveAttribute('aria-disabled', 'true');
      expect(item).toHaveTextContent('Select adjacent objects in the same layer');
      fireEvent.click(item);
    }
    expect(mockAddHistory).toHaveBeenCalledTimes(2);
    expect(moveUpSelectedElement).not.toHaveBeenCalled();
    expect(moveDownSelectedElement).not.toHaveBeenCalled();
  });

  test('flip items sit between ungroup and bring to front', async () => {
    const eventEmitter = eventEmitterFactory.createEventEmitter('workarea');
    const { baseElement, container } = render(<Workarea className="mac" />);

    await openMenu(container);

    const labels = [...baseElement.querySelectorAll('.ant-dropdown-menu-title-content')].map(
      (node) => node.firstChild?.textContent,
    );
    const ungroupIndex = labels.indexOf('Ungroup');

    expect(labels.slice(ungroupIndex, ungroupIndex + 4)).toEqual([
      'Ungroup',
      'Horizontal Flip',
      'Vertical Flip',
      'Bring to Front',
    ]);
    expect(getItem(baseElement, 'Horizontal Flip')).toHaveClass('ant-dropdown-menu-item-disabled');
    expect(getItem(baseElement, 'Vertical Flip')).toHaveClass('ant-dropdown-menu-item-disabled');

    act(() => eventEmitter.emit('update-context-menu', { select: true }));
    await openMenu(container);
    expect(getItem(baseElement, 'Horizontal Flip')).not.toHaveClass('ant-dropdown-menu-item-disabled');

    fireEvent.click(getItem(baseElement, 'Horizontal Flip'));
    expect(mockFlipSelectedElements).toHaveBeenCalledWith(-1, 1);

    await openMenu(container);
    fireEvent.click(getItem(baseElement, 'Vertical Flip'));
    expect(mockFlipSelectedElements).toHaveBeenLastCalledWith(1, -1);
  });

  test('only offers selected SVG on the selected vector and via the keyboard context menu', async () => {
    const eventEmitter = eventEmitterFactory.createEventEmitter('workarea');
    const { container, queryByTestId } = render(<Workarea className="mac" />);
    const canvas = container.querySelector('#svgcanvas')!;
    const workarea = container.querySelector('#workarea')!;

    canvas.innerHTML = '<svg><rect/><circle/></svg>';

    const selected = canvas.querySelector('rect')!;

    getSelectedElements.mockReturnValue([selected]);
    act(() => eventEmitter.emit('update-context-menu', { select: true }));
    await act(() => fireEvent.contextMenu(canvas));
    expect(queryByTestId('export-selected-svg')).toBeNull();
    await act(() => fireEvent.contextMenu(canvas.querySelector('circle')!));
    expect(queryByTestId('export-selected-svg')).toBeNull();
    await act(() => fireEvent.contextMenu(selected));
    expect(queryByTestId('export-selected-svg')).toBeInTheDocument();
    await act(() => fireEvent.contextMenu(canvas));
    expect(queryByTestId('export-selected-svg')).toBeNull();
    await act(() => fireEvent.keyDown(workarea, { key: 'F10', shiftKey: true }));
    expect(queryByTestId('export-selected-svg')).toBeInTheDocument();
  });

  test('shows Mac shortcut hints', async () => {
    const { baseElement, container } = render(<Workarea className="mac" />);

    await openMenu(container);

    const cut = getItem(baseElement, 'Cut');
    const del = getItem(baseElement, 'Delete');

    expect(del).toHaveClass('ant-dropdown-menu-item-danger');
    expect(cut.querySelector('.ant-dropdown-menu-item-extra')).toHaveTextContent('⌘X');
    expect(cut.querySelector('.ant-dropdown-menu-item-extra span')).toHaveAttribute('aria-hidden', 'true');
    expect(cut).toHaveAttribute('aria-keyshortcuts', 'Meta+X');
    expect(del.querySelector('.ant-dropdown-menu-item-extra')).toHaveTextContent('⌫');
    expect(del).toHaveAttribute('aria-keyshortcuts', 'Backspace');
    // hints stay on disabled rows
    expect(cut).toHaveClass('ant-dropdown-menu-item-disabled');
    expect(getItem(baseElement, 'Paste in Place').querySelector('.ant-dropdown-menu-item-extra')).toHaveTextContent(
      '⇧⌘V',
    );
  });

  test('shows Windows and Linux shortcut hints', async () => {
    loadMenuItems(false);

    const { baseElement, container } = render(<Workarea className="win" />);

    await openMenu(container);

    const cut = getItem(baseElement, 'Cut');
    const del = getItem(baseElement, 'Delete');

    expect(cut.querySelector('.ant-dropdown-menu-item-extra')).toHaveTextContent('Ctrl+X');
    expect(cut).toHaveAttribute('aria-keyshortcuts', 'Control+X');
    expect(del.querySelector('.ant-dropdown-menu-item-extra')).toHaveTextContent('Delete');
    expect(del).toHaveAttribute('aria-keyshortcuts', 'Delete');
  });

  test('hides shortcut hints on mobile', async () => {
    useScreenStore.setState({ isMobile: true });

    const { baseElement, container } = render(<Workarea className="mac" />);

    await openMenu(container);
    expect(baseElement.querySelector('.ant-dropdown-menu-item-extra')).toBeNull();
    expect(getItem(baseElement, 'Cut')).not.toHaveAttribute('aria-keyshortcuts');
  });

  test('passes the context menu class to the dropdown', async () => {
    const { baseElement, container } = render(<Workarea className="mac" />);

    await openMenu(container);
    expect(baseElement.querySelector('.ant-dropdown')).toHaveClass('context-menu');
  });

  test('is the Canvas landmark and one keyboard stop', () => {
    const { getByRole } = render(<Workarea className="mac" />);
    const workarea = getByRole('main', { name: 'Canvas' });

    expect(workarea.id).toBe('workarea');
    expect(workarea).toHaveAttribute('tabindex', '0');
  });

  test('is no landmark and no stop while another surface stands in for it', () => {
    const { container, queryByRole } = render(<Workarea className="mac" isActiveSurface={false} />);
    const workarea = container.querySelector('#workarea')!;

    expect(queryByRole('main')).toBeNull();
    expect(workarea).not.toHaveAttribute('tabindex');
    expect(workarea).not.toHaveAttribute('aria-label');
  });

  test('takes its keys and its keyboard hint only as the active surface', () => {
    const { getByRole, rerender } = render(<Workarea className="mac" />);
    const workarea = getByRole('main', { name: 'Canvas' });

    expect(workarea).toHaveAttribute('aria-describedby', 'keyboard-shape-hint');
    fireEvent.keyDown(workarea, { key: 'Enter' });
    expect(mockHandleCanvasKeyDown).toHaveBeenCalledTimes(1);

    rerender(<Workarea className="mac" drawingHintId="canvas-drawing-hint" />);
    expect(workarea).toHaveAttribute('aria-describedby', 'keyboard-shape-hint canvas-drawing-hint');

    rerender(<Workarea className="mac" isActiveSurface={false} />);
    expect(workarea).not.toHaveAttribute('aria-describedby');
    fireEvent.keyDown(workarea, { key: 'Enter' });
    expect(mockHandleCanvasKeyDown).toHaveBeenCalledTimes(1);
  });

  test('does not keep focus from a mouse press', () => {
    const { getByRole } = render(<Workarea className="mac" />);
    const workarea = getByRole('main', { name: 'Canvas' });

    fireEvent.pointerDown(workarea);
    workarea.focus();
    expect(document.activeElement).toBe(document.body);
  });
});
