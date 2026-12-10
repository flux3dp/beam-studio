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

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerName: (...args: any[]) => mockGetCurrentLayerName(...args),
  hasLayer: (...args: any[]) => mockHasLayer(...args),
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
jest.mock('./LayerPanel/LayerContextMenu', () => () => null);
jest.mock('./LayerPanel/LayerList', () => () => null);
jest.mock('./ObjectPanelItem', () => ({ Mask: () => null }));
jest.mock('./SelLayerBlock', () => () => null);
jest.mock('@core/app/widgets/FloatingPanel', () => () => null);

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
    expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ id: 'dupli_layer_name' }));
    expect(mockRenameCurrentLayer).not.toHaveBeenCalled();
  });

  test('unique name renames and closes', () => {
    panel.renameLayer();

    const { onYes } = mockPromptDialog.mock.calls[0][0];

    mockHasLayer.mockReturnValue(false);
    expect(onYes('Layer 3')).toBeUndefined();
    expect(mockRenameCurrentLayer).toHaveBeenCalledWith('Layer 3');
    expect(mockCloneLayerConfig).toHaveBeenCalledWith('Layer 1', 'Layer 3');
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Layer 3']);
  });

  test('empty or unchanged name just closes', () => {
    panel.renameLayer();

    const { onYes } = mockPromptDialog.mock.calls[0][0];

    expect(onYes('')).toBeUndefined();
    expect(onYes('Layer 1')).toBeUndefined();
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockRenameCurrentLayer).not.toHaveBeenCalled();
  });
});
