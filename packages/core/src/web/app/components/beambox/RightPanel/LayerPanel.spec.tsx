const mockPromptDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  promptDialog: (...args: any[]) => mockPromptDialog(...args),
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

const mockGetCurrentLayerName = jest.fn();
const mockHasLayer = jest.fn();
const mockSetSelectedLayers = jest.fn();

const mockRenameSymbolLayers = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({ appendCommandToLast: jest.fn() }));
jest.mock('@core/app/svgedit/symbolDef/layerOps', () => ({
  renameSymbolLayers: (...args: unknown[]) => mockRenameSymbolLayers(...args),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerName: (...args: any[]) => mockGetCurrentLayerName(...args),
  getLayerElementByName: jest.fn(),
  isLayerNameTaken: (...args: any[]) => mockHasLayer(...args),
  setSelectedLayers: (...args: any[]) => mockSetSelectedLayers(...args),
}));

const mockRenameCurrentLayer = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) => cb({ Canvas: { renameCurrentLayer: (...args: any[]) => mockRenameCurrentLayer(...args) } }),
}));

const mockCloneLayerConfig = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  cloneLayerConfig: (...args: any[]) => mockCloneLayerConfig(...args),
}));

jest.mock('@core/helpers/layer/layer-helper', () => ({}));
jest.mock('@core/helpers/layer/changeLayersColor', () => jest.fn());
jest.mock('@core/helpers/layer/setLayerVisibility', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/history/HistoryCommandFactory', () => ({}));
jest.mock('./AddLayerButton', () => () => null);
jest.mock('./ConfigPanel/ConfigPanel', () => () => null);
jest.mock('./DragImage', () => () => null);
jest.mock(
  './LayerPanel/LayerContextMenu',
  () =>
    ({ children }: { children?: React.ReactNode }) =>
      children ?? null,
);
jest.mock('./LayerPanel/LayerList', () => () => null);
jest.mock('./ObjectPanelItem', () => ({ Mask: () => null }));
jest.mock('./SelLayerBlock', () => () => null);
jest.mock('@core/app/widgets/FloatingPanel', () => () => null);

import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useLayerStore } from '@core/app/stores/layer/layerStore';
import type { Layer } from '@core/app/svgedit/layer/layer';
import storage from '@core/implementations/storage';

import LayerPanel from './LayerPanel';

describe('test LayerPanel renameLayer', () => {
  let panel: LayerPanel;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCurrentLayerName.mockReturnValue('Layer 1');
    panel = new LayerPanel({});
  });

  test('opens the prompt with the rename caption and selected name', () => {
    panel.renameLayer();
    expect(mockPromptDialog).toHaveBeenCalledTimes(1);
    expect(mockPromptDialog).toHaveBeenLastCalledWith(
      expect.objectContaining({ caption: 'Rename Layer', defaultValue: 'Layer 1', selectOnOpen: true }),
    );
  });

  test('duplicate name shows an alert and keeps the prompt open', () => {
    panel.renameLayer();

    const { onYes } = mockPromptDialog.mock.calls[0][0];

    mockHasLayer.mockReturnValue(true);
    expect(onYes('Layer 2')).toBe(false);
    expect(onYes('  Layer 2 ')).toBe(false);
    expect(mockHasLayer).toHaveBeenLastCalledWith('Layer 2');
    expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ id: 'dupli_layer_name' }));
    expect(mockRenameCurrentLayer).not.toHaveBeenCalled();
  });

  test('unique name renames and closes', () => {
    panel.renameLayer();

    const { onYes } = mockPromptDialog.mock.calls[0][0];

    mockHasLayer.mockReturnValue(false);
    // the layer's key after the rename
    mockGetCurrentLayerName.mockReturnValue('Layer 3');
    expect(onYes(' Layer 3 ')).toBeUndefined();
    expect(mockRenameCurrentLayer).toHaveBeenCalledWith('Layer 3');
    expect(mockCloneLayerConfig).toHaveBeenCalledWith('Layer 1', 'Layer 3');
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Layer 3']);
  });

  test('off the first canvas: the prompt shows the display name and the renamed layer is selected by its key', () => {
    mockGetCurrentLayerName.mockReturnValue('Cut@@c-back');
    panel.renameLayer();

    const { defaultValue, onYes } = mockPromptDialog.mock.calls[0][0];

    expect(defaultValue).toBe('Cut');
    mockHasLayer.mockReturnValue(false);
    // the key layerManager gives "Engrave@x" on c-back
    mockGetCurrentLayerName.mockReturnValue('Engrave@x@@c-back');
    // a typed splitter could be read as a key: it is kept as one "@"
    expect(onYes('Engrave@@x')).toBeUndefined();
    expect(mockHasLayer).toHaveBeenCalledWith('Engrave@x');
    expect(mockRenameCurrentLayer).toHaveBeenCalledWith('Engrave@x');
    expect(mockRenameSymbolLayers).toHaveBeenCalledWith(['Cut@@c-back'], 'Engrave@x@@c-back', true);
    expect(mockCloneLayerConfig).toHaveBeenCalledWith('Cut@@c-back', 'Engrave@x@@c-back');
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Engrave@x@@c-back']);
  });

  test('empty or unchanged name just closes', () => {
    panel.renameLayer();

    const { onYes } = mockPromptDialog.mock.calls[0][0];

    expect(onYes('')).toBeUndefined();
    expect(onYes('   ')).toBeUndefined();
    expect(onYes('Layer 1')).toBeUndefined();
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockRenameCurrentLayer).not.toHaveBeenCalled();
  });
});

describe('test LayerPanel split layout', () => {
  const getListBox = () => document.querySelector('.list-box') as HTMLElement;
  const setPanelHeight = (height: number) =>
    jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.id === 'layer-and-laser-panel' ? height : 0;
    });
  let setSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.restoreAllMocks();
    storage.removeAt('layer-panel-height');
    setSpy = jest.spyOn(storage, 'set');
  });

  test('a first-time user gets a 200px layer list', () => {
    render(<LayerPanel />);
    expect(getListBox().style.height).toBe('200px');
  });

  test('a stored height wins, including 400', () => {
    storage.set('layer-panel-height', 400);
    render(<LayerPanel />);
    expect(getListBox().style.height).toBe('400px');
  });

  test('closing without a resize stores nothing', () => {
    const { unmount } = render(<LayerPanel />);

    window.dispatchEvent(new Event('beforeunload'));
    unmount();
    expect(setSpy).not.toHaveBeenCalledWith('layer-panel-height', expect.anything());
  });

  test('the handle is a keyboard separator; ArrowDown adds 20px and is stored', () => {
    setPanelHeight(700);
    render(<LayerPanel />);

    const separator = screen.getByRole('separator', { name: 'Layers' });

    expect(separator).toHaveAttribute('aria-valuenow', '200');
    expect(separator).toHaveAttribute('aria-valuemin', '100');
    expect(separator).toHaveAttribute('aria-valuemax', '500');

    const onCanvasKey = jest.fn();

    window.addEventListener('keydown', onCanvasKey);
    fireEvent.keyDown(separator, { key: 'ArrowDown' });
    window.removeEventListener('keydown', onCanvasKey);
    expect(onCanvasKey).not.toHaveBeenCalled();
    expect(getListBox().style.height).toBe('220px');
    expect(separator).toHaveAttribute('aria-valuenow', '220');
    expect(setSpy).toHaveBeenLastCalledWith('layer-panel-height', 220);
    fireEvent.keyDown(separator, { key: 'End' });
    expect(getListBox().style.height).toBe('500px');
    fireEvent.keyDown(separator, { key: 'Home' });
    expect(getListBox().style.height).toBe('100px');
  });

  test('a short panel clamps what is shown, not the stored preference', () => {
    storage.set('layer-panel-height', 400);
    setSpy.mockClear();
    setPanelHeight(500);
    render(<LayerPanel />);
    expect(getListBox().style.height).toBe('300px');
    expect(document.querySelector('#layer-and-laser-panel')).toHaveClass('split');
    expect(setSpy).not.toHaveBeenCalled();
  });

  test('a dragged list still gives way when the panel shrinks to its height before the drag', () => {
    setPanelHeight(900);
    render(<LayerPanel />);

    const separator = screen.getByRole('separator', { name: 'Layers' });

    fireEvent.mouseDown(separator, { clientX: 0, clientY: 0 });
    fireEvent.mouseMove(document, { clientX: 0, clientY: 300 });
    fireEvent.mouseUp(document, { clientX: 0, clientY: 300 });
    expect(getListBox().style.height).toBe('500px');
    expect(setSpy).toHaveBeenLastCalledWith('layer-panel-height', 500);

    // 400px of panel leaves 200px for the list: the height it was rendered with before the drag
    setPanelHeight(400);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(getListBox().style.height).toBe('200px');
  });

  test('below 300px the panel scrolls as one with a fixed 100px list and no handle', () => {
    setPanelHeight(280);
    render(<LayerPanel />);
    expect(getListBox().style.height).toBe('100px');
    expect(document.querySelector('#layer-and-laser-panel')).not.toHaveClass('split');
    expect(screen.queryByRole('separator')).toBeNull();
  });

  test.each([1, 2])('the toolbar shows the processing order hint starting at two layers (%i)', (count) => {
    useLayerStore.setState({
      layers: Array.from({ length: count }, (_, index) => ({ isVisible: () => index > 0 })) as Layer[],
    });
    render(<LayerPanel />);

    const hint = screen.queryByText('Layers normally run from top to bottom');

    if (count === 1) {
      expect(hint).toBeNull();
    } else {
      expect(hint?.parentElement).toHaveClass('toolbar');
      expect(hint?.compareDocumentPosition(screen.getByRole('region', { name: 'Layers' }))).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }
  });

  test('the list and the parameters are named regions', () => {
    render(<LayerPanel />);
    expect(screen.getByRole('region', { name: 'Layers' })).toHaveAttribute('id', 'layerlist_container');
    expect(document.querySelector('[aria-labelledby="layer-parameters-title"]')).toHaveAttribute('role', 'region');
  });
});
