import React, { act } from 'react';

import { render } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { PanelType } from '@core/app/constants/right-panel-types';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useDockableStore } from '@core/app/stores/dockableStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

const mockFocusPanel = jest.fn();
const mockRemovePanel = jest.fn();
const mockShowPanel = jest.fn();
const mockSetPanelTransient = jest.fn();

jest.mock('@core/app/widgets/dockable/utils', () => ({
  focusPanel: (...args: unknown[]) => mockFocusPanel(...args),
  removePanel: (...args: unknown[]) => mockRemovePanel(...args),
  setPanelTransient: (...args: unknown[]) => mockSetPanelTransient(...args),
  showPanel: (...args: unknown[]) => mockShowPanel(...args),
}));

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: { mode: CanvasMode }) => unknown) => selector({ mode: CanvasMode.Draw }),
}));

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => false }));

jest.mock('@core/app/stores/selectedElementStore', () => ({
  useSelectedElementStore: (selector: (state: { selectedElement: null }) => unknown) =>
    selector({ selectedElement: null }),
}));

jest.mock('./DimensionPanel/ShapeTransform/CanvasWarpEditor', () => () => null);
jest.mock('./LayerPanel', () => () => <div>mock-layer-panel</div>);
jest.mock('./ObjectPanel', () => () => <div>mock-object-panel</div>);
jest.mock('./ObjectPanelItem');
jest.mock('./PathEditPanel', () => () => <div>mock-path-edit-panel</div>);

import RightPanel from './RightPanel';

const renderPanel = (isPathEditing: boolean) => (
  <CanvasContext value={{ isPathEditing } as any}>
    <RightPanel />
  </CanvasContext>
);

describe('RightPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // the real showPanel / removePanel keep the store in step with the layout
    mockShowPanel.mockImplementation((panelId: string) => useDockableStore.setState({ [panelId]: true }));
    mockRemovePanel.mockImplementation((panelId: string) => useDockableStore.setState({ [panelId]: false }));
  });

  test('opens the path edit panel for node editing and closes it when the edit ends', () => {
    const { rerender } = render(renderPanel(false));

    expect(mockShowPanel).not.toHaveBeenCalled();

    rerender(renderPanel(true));
    expect(mockShowPanel).toHaveBeenCalledWith('panelPathEdit');
    expect(mockRemovePanel).not.toHaveBeenCalled();

    rerender(renderPanel(false));
    expect(mockRemovePanel).toHaveBeenCalledTimes(1);
    expect(mockRemovePanel).toHaveBeenCalledWith('panelPathEdit');
    expect(mockFocusPanel).toHaveBeenLastCalledWith('panelLayerControls');
  });

  test('closes the panel again on every later edit', () => {
    const { rerender } = render(renderPanel(false));

    rerender(renderPanel(true));
    rerender(renderPanel(false));
    rerender(renderPanel(true));
    rerender(renderPanel(false));

    expect(mockShowPanel).toHaveBeenCalledTimes(2);
    expect(mockRemovePanel).toHaveBeenCalledTimes(2);
  });

  test('keeps a panel the edit opened out of the saved layout until the edit ends', () => {
    const { rerender } = render(renderPanel(false));

    rerender(renderPanel(true));
    expect(mockSetPanelTransient).toHaveBeenCalledTimes(1);
    expect(mockSetPanelTransient).toHaveBeenCalledWith('panelPathEdit', true);
    expect(mockSetPanelTransient.mock.invocationCallOrder[0]).toBeLessThan(mockShowPanel.mock.invocationCallOrder[0]);

    rerender(renderPanel(false));
    expect(mockSetPanelTransient).toHaveBeenLastCalledWith('panelPathEdit', false);
    // cleared before the removal, so the layout change it fires is saved
    expect(mockSetPanelTransient.mock.invocationCallOrder[1]).toBeLessThan(mockRemovePanel.mock.invocationCallOrder[0]);
  });

  test('never marks a panel the user opened from the menu as transient', () => {
    useDockableStore.setState({ panelPathEdit: true });

    const { rerender } = render(renderPanel(false));

    rerender(renderPanel(true));
    rerender(renderPanel(false));
    expect(mockSetPanelTransient).not.toHaveBeenCalled();
  });

  test('leaves a path edit panel the user had already opened', () => {
    useDockableStore.setState({ panelPathEdit: true });

    const { rerender } = render(renderPanel(false));

    rerender(renderPanel(true));
    expect(mockShowPanel).toHaveBeenCalledWith('panelPathEdit');

    rerender(renderPanel(false));
    expect(mockRemovePanel).not.toHaveBeenCalled();
  });

  test('keeps the panel while the edit goes on, whichever tab is brought forward', () => {
    const { rerender } = render(renderPanel(false));

    rerender(renderPanel(true));
    act(() => {
      eventEmitterFactory.createEventEmitter('right-panel').emit('SET_PANEL_TYPE', PanelType.Layer);
    });
    expect(mockFocusPanel).toHaveBeenLastCalledWith('panelLayerControls');
    expect(mockRemovePanel).not.toHaveBeenCalled();

    rerender(renderPanel(false));
    expect(mockRemovePanel).toHaveBeenCalledWith('panelPathEdit');
  });
});
