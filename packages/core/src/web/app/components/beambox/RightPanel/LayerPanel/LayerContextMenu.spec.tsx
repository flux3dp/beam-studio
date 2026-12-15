import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useScreenStore } from '@core/app/stores/screenStore';
import i18n from '@core/helpers/i18n';
import { useLayerStore } from '@core/app/stores/layer/layerStore';

const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: mockClearSelection,
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args) => mockAddCommandToHistory(...args),
}));

const mockBlockedBySymbolEdit = jest.fn();
const mockConfirmDeleteSymbolLayers = jest.fn();
const mockRemoveSymbolsOnLayers = jest.fn();

jest.mock('@core/app/svgedit/symbolDef/editMode/gate', () => ({
  blockedBySymbolEdit: () => mockBlockedBySymbolEdit(),
}));
jest.mock('@core/app/svgedit/symbolDef/layerOps', () => ({
  confirmDeleteSymbolLayers: (...args: any[]) => mockConfirmDeleteSymbolLayers(...args),
  removeSymbolsOnLayers: (...args: any[]) => mockRemoveSymbolsOnLayers(...args),
}));

const mockCloneLayers = jest.fn();
const mockDeleteLayers = jest.fn();
const mockGetAllLayerNames = jest.fn();
const mockGetLayerElementByName = jest.fn();
const mockGetLayerPosition = jest.fn();
const mockMergeLayers = jest.fn();
const mockSetLayersLock = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  cloneLayers: (...args) => mockCloneLayers(...args),
  getLayerName: (layer: Element) => layer.getAttribute('data-name'),
  getLayerPosition: (...args) => mockGetLayerPosition(...args),
  mergeLayers: (...args) => mockMergeLayers(...args),
  setLayersLock: (...args) => mockSetLayersLock(...args),
}));

jest.mock('@core/helpers/layer/deleteLayersWithFeedback', () => ({
  deleteLayersWithFeedback: (...args) => mockDeleteLayers(...args),
}));

const mockGetData = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (...args) => mockGetData(...args),
}));

const mockSplitFullColorLayer = jest.fn();

jest.mock(
  '@core/helpers/layer/full-color/splitFullColorLayer',
  () =>
    (...args) =>
      mockSplitFullColorLayer(...args),
);

const mockToggleFullColorLayer = jest.fn();

jest.mock(
  '@core/helpers/layer/full-color/toggleFullColorLayer',
  () =>
    (...args) =>
      mockToggleFullColorLayer(...args),
);

const mockForceUpdate = jest.fn();
const mockSetSelectedLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayerNames: () => mockGetAllLayerNames(),
  getCurrentLayerName: (...args) => mockGetCurrentLayerName(...args),
  getLayerElementByName: (...args) => mockGetLayerElementByName(...args),
  getLayerName: (...args) => mockGetLayerName(...args),
  resync: () => mockForceUpdate(),
  setSelectedLayers: (...args) => mockSetSelectedLayers(...args),
}));

jest.mock('@core/helpers/system-helper', () => ({
  isIOS: () => false,
}));

const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args) => mockPopUp(...args),
}));

const mockUpdateLayerColor = jest.fn();

jest.mock(
  '@core/helpers/color/updateLayerColor',
  () =>
    (...args) =>
      mockUpdateLayerColor(...args),
);

const mockMoveLayersToCanvas = jest.fn();

jest.mock('@core/app/svgedit/canvases/moveLayersToCanvas', () => ({
  moveLayersToCanvas: (...args: any[]) => mockMoveLayersToCanvas(...args),
}));

const mockGetCurrentLayerName = jest.fn();
const mockGetLayerName = jest.fn();

const mockElem = {
  getAttribute: jest.fn(),
  setAttribute: jest.fn(),
};

const mockSelectOnlyLayer = jest.fn();
const mockRenameLayer = jest.fn();
const t = i18n.lang.beambox.right_panel.layer_panel.layers;

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import LayerContextMenu from './LayerContextMenu';

const renderDesktop = (extraProps = {}) =>
  render(
    <LayerContextMenu renameLayer={mockRenameLayer} selectOnlyLayer={mockSelectOnlyLayer} {...extraProps}>
      <div data-testid="trigger">Layer List</div>
    </LayerContextMenu>,
  );

const openContextMenu = () => {
  fireEvent.contextMenu(screen.getByTestId('trigger'));
};

describe('test LayerContextMenu', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockUseWorkarea.mockReturnValue('ado1');
    mockMergeLayers.mockResolvedValue('mockLayer');
  });

  it('should render correctly when multiselecting', async () => {
    mockGetLayerName.mockReturnValue('layer1');
    useLayerStore.setState({ selectedLayers: ['layer1', 'layer2'] });

    const { baseElement } = renderDesktop();

    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.rename)).toBeInTheDocument();
    });
    expect(baseElement).toMatchSnapshot();
    expect(mockUseWorkarea).toHaveBeenCalledTimes(1);
  });

  it('should render correctly when selecting last', async () => {
    mockGetLayerName.mockReturnValue('layer1');
    useLayerStore.setState({ selectedLayers: ['layer1'] });

    const { baseElement } = renderDesktop();

    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.rename)).toBeInTheDocument();
    });
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly in mobile', () => {
    useScreenStore.setState({ isMobile: true });
    mockGetLayerName.mockReturnValue('layer1');
    useLayerStore.setState({ selectedLayers: ['layer2'] });

    const { container } = render(
      <LayerContextMenu renameLayer={mockRenameLayer} selectOnlyLayer={mockSelectOnlyLayer} />,
    );

    expect(container).toMatchSnapshot();
  });

  test('rename layer should work', async () => {
    useLayerStore.setState({ selectedLayers: ['layer2'] });

    renderDesktop();
    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.rename)).toBeInTheDocument();
    });

    expect(mockSelectOnlyLayer).not.toHaveBeenCalled();
    expect(mockRenameLayer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(t.rename));
    expect(mockSelectOnlyLayer).toHaveBeenCalledTimes(1);
    expect(mockSelectOnlyLayer).toHaveBeenLastCalledWith('layer2');
    expect(mockRenameLayer).toHaveBeenCalledTimes(1);
  });

  test('cloneLayers should work', async () => {
    useLayerStore.setState({ selectedLayers: ['layer1', 'layer2'] });

    renderDesktop();
    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.dupe)).toBeInTheDocument();
    });

    expect(mockCloneLayers).not.toHaveBeenCalled();
    mockCloneLayers.mockReturnValue(['layer1 copy', 'layer2 copy']);
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(t.dupe));
    expect(mockCloneLayers).toHaveBeenCalledWith(['layer1', 'layer2']);
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['layer1 copy', 'layer2 copy']);
  });

  test('lock layers should work', async () => {
    useLayerStore.setState({ selectedLayers: ['layer1', 'layer2'] });

    renderDesktop();
    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.lock)).toBeInTheDocument();
    });

    expect(mockClearSelection).not.toHaveBeenCalled();
    expect(mockSetLayersLock).not.toHaveBeenCalled();
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(t.lock));
    expect(mockClearSelection).toHaveBeenCalledTimes(1);
    expect(mockSetLayersLock).toHaveBeenCalledTimes(1);
    expect(mockSetLayersLock).toHaveBeenCalledWith(['layer1', 'layer2'], true);
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);
  });

  test('unlock layers should work', () => {
    useScreenStore.setState({ isMobile: true });
    mockGetLayerElementByName.mockReturnValue(mockElem);
    mockElem.getAttribute.mockReturnValue('true');
    useLayerStore.setState({ selectedLayers: ['layer1'] });

    const { container } = render(
      <LayerContextMenu renameLayer={mockRenameLayer} selectOnlyLayer={mockSelectOnlyLayer} />,
    );

    expect(container).toMatchSnapshot();
    expect(mockClearSelection).not.toHaveBeenCalled();
    expect(mockSetLayersLock).not.toHaveBeenCalled();
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(t.unlock));
    expect(mockClearSelection).toHaveBeenCalledTimes(1);
    expect(mockSetLayersLock).toHaveBeenCalledTimes(1);
    expect(mockSetLayersLock).toHaveBeenCalledWith(['layer1'], false);
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);
  });

  test('deleteLayers should work', async () => {
    useLayerStore.setState({ selectedLayers: ['layer1', 'layer2'] });

    renderDesktop();
    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.del)).toBeInTheDocument();
    });

    expect(mockDeleteLayers).not.toHaveBeenCalled();
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(t.del));
    expect(mockDeleteLayers).toHaveBeenCalledWith(['layer1', 'layer2']);
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
  });

  test('menu order: Delete is last, red, below a divider', async () => {
    useLayerStore.setState({ selectedLayers: ['layer1'] });

    renderDesktop();
    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.del)).toBeInTheDocument();
    });

    const menu = document.querySelector('.ant-dropdown-menu')!;
    const entries = Array.from(menu.children).map((child) =>
      child.classList.contains('ant-dropdown-menu-item-divider') ? '|' : child.textContent,
    );

    expect(entries).toEqual([t.rename, t.dupe, t.lock, '|', t.merge_down, t.merge_all, t.merge_selected, '|', t.del]);
    expect(screen.getByText(t.del).closest('li')).toHaveClass('ant-dropdown-menu-item-danger');
  });

  test('a multi-canvas document offers Move to canvas with the other canvases', async () => {
    useLayerStore.setState({ selectedLayers: ['layer1'] });
    useCanvasesStore.setState({
      activeCanvasId: 'c0',
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'c-back', name: 'Back' },
      ],
    });

    renderDesktop();
    openContextMenu();
    fireEvent.mouseEnter(await screen.findByText('Move to Canvas'));
    fireEvent.click(await screen.findByText('Back'));
    expect(mockMoveLayersToCanvas).toHaveBeenCalledWith(['layer1'], 'c-back');
  });

  test('mobile delete goes through the feedback helper', () => {
    useScreenStore.setState({ isMobile: true });
    useLayerStore.setState({ selectedLayers: ['layer1'] });

    render(<LayerContextMenu renameLayer={mockRenameLayer} selectOnlyLayer={mockSelectOnlyLayer} />);
    fireEvent.click(screen.getByText(t.del));
    expect(mockDeleteLayers).toHaveBeenCalledWith(['layer1']);
  });

  test('merge down should work', async () => {
    useLayerStore.setState({ selectedLayers: ['layer1'] });

    renderDesktop();
    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.merge_down)).toBeInTheDocument();
    });

    mockGetLayerPosition.mockReturnValue(1);
    mockGetLayerName.mockReturnValue('layer2');
    expect(mockMergeLayers).not.toHaveBeenCalled();
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(t.merge_down));
    expect(mockGetLayerPosition).toHaveBeenCalledTimes(1);
    expect(mockGetLayerPosition).toHaveBeenCalledWith('layer1');
    expect(mockGetLayerName).toHaveBeenCalledTimes(2);
    expect(mockGetLayerName).toHaveBeenLastCalledWith(0);
    expect(mockMergeLayers).toHaveBeenCalledWith(['layer1'], 'layer2');
    await waitFor(() => {
      expect(mockSelectOnlyLayer).toHaveBeenCalledTimes(1);
      expect(mockSelectOnlyLayer).toHaveBeenLastCalledWith('layer2');
    });
  });

  test('merge all should work', async () => {
    mockGetAllLayerNames.mockReturnValue(['layer1', 'layer2', 'layer3']);
    useLayerStore.setState({ selectedLayers: ['layer2'] });

    renderDesktop();
    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.merge_all)).toBeInTheDocument();
    });

    expect(mockMergeLayers).not.toHaveBeenCalled();
    mockMergeLayers.mockReturnValue('layer1');
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    mockGetLayerElementByName.mockReturnValue(mockElem);
    mockElem.getAttribute.mockReturnValue('1');
    fireEvent.click(screen.getByText(t.merge_all));
    expect(mockGetAllLayerNames).toHaveBeenCalledTimes(1);
    expect(mockMergeLayers).toHaveBeenCalledTimes(1);
    expect(mockMergeLayers).toHaveBeenLastCalledWith(['layer1', 'layer2', 'layer3']);
    await waitFor(() => {
      expect(mockSelectOnlyLayer).toHaveBeenCalledTimes(1);
      expect(mockSelectOnlyLayer).toHaveBeenLastCalledWith('layer1');
      expect(mockUpdateLayerColor).toHaveBeenCalledTimes(1);
      expect(mockUpdateLayerColor).toHaveBeenLastCalledWith(mockElem);
    });
  });

  test('merge selected should work', async () => {
    useLayerStore.setState({ selectedLayers: ['layer1', 'layer2'] });

    renderDesktop();
    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.merge_selected)).toBeInTheDocument();
    });

    mockGetCurrentLayerName.mockReturnValue('layer2');
    mockMergeLayers.mockReturnValue('layer2');
    expect(mockGetCurrentLayerName).not.toHaveBeenCalled();
    expect(mockMergeLayers).not.toHaveBeenCalled();
    mockGetLayerElementByName.mockReturnValue(mockElem);
    mockElem.getAttribute.mockReturnValue('0');
    fireEvent.click(screen.getByText(t.merge_selected));
    expect(mockGetCurrentLayerName).toHaveBeenCalledTimes(1);
    expect(mockMergeLayers).toHaveBeenCalledTimes(1);
    expect(mockMergeLayers).toHaveBeenLastCalledWith(['layer1', 'layer2'], 'layer2');
    await waitFor(() => {
      expect(mockSetSelectedLayers).toHaveBeenCalledTimes(1);
      expect(mockSetSelectedLayers).toHaveBeenLastCalledWith(['layer2']);
      expect(mockGetLayerElementByName).toHaveBeenCalledTimes(2);
      expect(mockGetLayerElementByName).toHaveBeenLastCalledWith('layer2');
      expect(mockUpdateLayerColor).toHaveBeenCalledTimes(1);
      expect(mockUpdateLayerColor).toHaveBeenLastCalledWith(mockElem);
    });
  });

  it('should render correctly when selecting printing layer', async () => {
    mockGetLayerName.mockReturnValue('layer1');
    mockGetLayerElementByName.mockReturnValue(mockElem);
    mockGetData.mockReturnValueOnce(LayerModule.PRINTER).mockReturnValueOnce(false);
    useLayerStore.setState({ selectedLayers: ['layer1'] });

    const { baseElement } = renderDesktop();

    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.rename)).toBeInTheDocument();
    });
    expect(mockGetLayerElementByName).toHaveBeenCalledTimes(1);
    expect(mockGetLayerElementByName).toHaveBeenLastCalledWith('layer1');
    expect(mockGetData).toHaveBeenCalledTimes(3);
    expect(mockGetData).toHaveBeenNthCalledWith(1, mockElem, 'module');
    expect(mockGetData).toHaveBeenNthCalledWith(2, mockElem, 'fullcolor');
    expect(mockGetData).toHaveBeenNthCalledWith(3, mockElem, 'split');
    expect(baseElement).toMatchSnapshot();
  });

  describe('split color', () => {
    const openSplit = async () => {
      mockGetLayerName.mockReturnValue('layer1');
      mockGetLayerElementByName.mockReturnValue(mockElem);
      mockGetData.mockReturnValueOnce(LayerModule.PRINTER).mockReturnValueOnce(true);
      useLayerStore.setState({ selectedLayers: ['layer1'] });

      renderDesktop();
      openContextMenu();
      await waitFor(() => {
        expect(screen.getByText(t.splitFullColor)).toBeInTheDocument();
      });
      await act(async () => {
        fireEvent.click(screen.getByText(t.splitFullColor));
      });
    };

    beforeEach(() => {
      mockBlockedBySymbolEdit.mockReturnValue(false);
      mockConfirmDeleteSymbolLayers.mockResolvedValue(true);
    });

    test('splits the layer and takes it out of the symbol definitions, in one history entry', async () => {
      const cmd = { isEmpty: () => false };

      const newLayer = document.createElement('g');

      newLayer.setAttribute('data-name', 'layer1 (K)');
      mockSplitFullColorLayer.mockResolvedValue({ cmd, newLayers: [newLayer] });
      await openSplit();
      expect(mockSplitFullColorLayer).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      mockPopUp.mock.calls[0][0].onConfirm();
      await waitFor(() => {
        expect(mockSetSelectedLayers).toHaveBeenCalledTimes(1);
      });
      expect(mockConfirmDeleteSymbolLayers).toHaveBeenCalledWith(['layer1']);
      expect(mockSplitFullColorLayer).toHaveBeenCalledTimes(1);
      expect(mockSplitFullColorLayer).toHaveBeenLastCalledWith('layer1', { addToHistory: false });
      expect(mockRemoveSymbolsOnLayers).toHaveBeenCalledWith(['layer1'], cmd);
      expect(mockAddCommandToHistory).toHaveBeenCalledWith(cmd);
      expect(mockSetSelectedLayers).toHaveBeenLastCalledWith(['layer1 (K)']);
    });

    test('does nothing while a symbol is edited', async () => {
      mockBlockedBySymbolEdit.mockReturnValue(true);
      await openSplit();
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockSplitFullColorLayer).not.toHaveBeenCalled();
    });

    test('stops when the user keeps the symbols on the layer', async () => {
      mockConfirmDeleteSymbolLayers.mockResolvedValue(false);
      await openSplit();
      mockPopUp.mock.calls[0][0].onConfirm();
      await waitFor(() => {
        expect(mockConfirmDeleteSymbolLayers).toHaveBeenCalledWith(['layer1']);
      });
      expect(mockSplitFullColorLayer).not.toHaveBeenCalled();
      expect(mockRemoveSymbolsOnLayers).not.toHaveBeenCalled();
    });
  });

  test('click toggle full color should work', async () => {
    mockGetLayerName.mockReturnValue('layer1');
    mockGetLayerElementByName.mockReturnValue(mockElem);
    mockGetData.mockReturnValueOnce(LayerModule.PRINTER).mockReturnValueOnce(false);
    mockElem.getAttribute.mockReturnValueOnce('false');
    useLayerStore.setState({ selectedLayers: ['layer1'] });

    renderDesktop();
    openContextMenu();
    await waitFor(() => {
      expect(screen.getByText(t.switchToFullColor)).toBeInTheDocument();
    });

    expect(mockSplitFullColorLayer).not.toHaveBeenCalled();

    const mockCmd = {
      isEmpty: jest.fn(),
    };

    mockToggleFullColorLayer.mockReturnValue(mockCmd);
    mockCmd.isEmpty.mockReturnValue(false);
    await act(async () => {
      fireEvent.click(screen.getByText(t.switchToFullColor));
    });
    expect(mockElem.getAttribute).toHaveBeenCalledTimes(1);
    expect(mockElem.getAttribute).toHaveBeenNthCalledWith(1, 'data-lock');
    expect(mockToggleFullColorLayer).toHaveBeenCalledTimes(1);
    expect(mockToggleFullColorLayer).toHaveBeenLastCalledWith(mockElem);
    expect(mockForceUpdate).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenLastCalledWith(mockCmd);
    expect(mockCmd.isEmpty).toHaveBeenCalledTimes(1);
  });
});
