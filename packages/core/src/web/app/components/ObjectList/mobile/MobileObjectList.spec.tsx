import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';

const mockSelectOnly = jest.fn();
const mockMultiSelect = jest.fn();

jest.mock('@core/app/svgedit/autoAlign', () => ({
  batchSelectionChanges: (change: () => void) => change(),
}));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  getSelectedElements: () => [],
  multiSelect: (...args: unknown[]) => mockMultiSelect(...args),
  selectOnly: (...args: unknown[]) => mockSelectOnly(...args),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () =>
    Array.from(document.querySelectorAll('#svgcontent > g.layer')).map((group) => ({
      getGroup: () => group,
      getName: () => group.querySelector('title')!.textContent,
    })),
  getCurrentLayerElement: () => document.querySelector('#svgcontent > g.layer'),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  confirmPrintingBoundary: jest.fn(),
  getObjectLayer: (element: Element) => {
    const layer = element.closest('g.layer');

    return layer ? { elem: layer, title: layer.querySelector('title')!.textContent } : null;
  },
}));
jest.mock('@core/helpers/layer/moveToLayer', () => jest.fn());
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ getMouseMode: () => 'select' }));
jest.mock('@core/app/actions/canvas/clickSelect', () => ({ clickSelect: jest.fn() }));
// the antd-mobile sheet itself is not under test: a plain container with its close control
jest.mock('@core/app/widgets/FloatingPanel', () => ({ children, onClose, title }: any) => (
  <div data-testid="sheet">
    <h2>{title}</h2>
    <button onClick={onClose} type="button">
      Close sheet
    </button>
    {children}
  </div>
));

import MobileObjectList from './MobileObjectList';

describe('MobileObjectList', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer" data-color="#ff0000"><title>Cut</title><rect id="a" data-object-name="Lid" /><rect id="b" data-object-name="Lid" /></g>
        <g class="layer" data-lock="true"><title>Mark</title><ellipse id="m" /></g>
      </svg>`;
    useLayerStore.setState({ currentLayerName: 'Cut', layers: [{} as never, {} as never] });
    useCanvasStore.setState({ drawerMode: 'object-list' });
  });

  test('nothing while another tool is open', () => {
    useCanvasStore.setState({ drawerMode: 'generator' });
    render(<MobileObjectList />);

    expect(screen.queryByTestId('sheet')).toBeNull();
  });

  test('a tap picks one object, even with a modifier, and closes the sheet', () => {
    render(<MobileObjectList />);

    const rows = screen.getAllByRole('treeitem', { name: /^Lid/ });

    // identical names are told apart
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
      'Lid #b, Rectangle, Cut',
      'Lid #a, Rectangle, Cut',
    ]);
    expect(rows[0]).toHaveStyle({ height: '44px' });

    fireEvent.click(rows[1], { ctrlKey: true, shiftKey: true });

    expect(mockSelectOnly).toHaveBeenCalledWith([document.getElementById('a')], true);
    expect(mockMultiSelect).not.toHaveBeenCalled();
    expect(useCanvasStore.getState().drawerMode).toBe('none');
  });

  test('locked objects are listed but not picked; closing without a pick keeps the selection', () => {
    render(<MobileObjectList />);
    fireEvent.click(screen.getByRole('treeitem', { name: 'Mark, 1 object, Layer locked' }));
    fireEvent.click(screen.getByRole('treeitem', { name: 'Oval, Mark, Layer locked' }));

    expect(mockSelectOnly).not.toHaveBeenCalled();
    expect(useCanvasStore.getState().drawerMode).toBe('object-list');

    fireEvent.click(screen.getByRole('button', { name: 'Close sheet' }));
    expect(useCanvasStore.getState().drawerMode).toBe('none');
    expect(mockSelectOnly).not.toHaveBeenCalled();
  });

  test('search works on the phone and rows have no menus or grips', () => {
    render(<MobileObjectList />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Search objects' }), { target: { value: 'oval' } });

    expect(screen.getAllByRole('treeitem').map((row) => row.getAttribute('aria-label'))).toEqual([
      'Mark, 1 object, Layer locked',
      'Oval, Mark, Layer locked',
    ]);

    fireEvent.change(screen.getByRole('textbox', { name: 'Search objects' }), { target: { value: '' } });
    expect(screen.queryAllByRole('button', { name: /^Actions for/ })).toHaveLength(0);
    expect(document.querySelector('[class*="grip"]')).toBeNull();
  });
});
