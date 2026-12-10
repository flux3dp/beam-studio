const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { WARNING: 'warning' },
}));

const mockKeepFocusDuring = jest.fn((action: () => void) => action());

jest.mock('@core/app/stores/selectedElementStore', () => ({
  keepFocusDuring: (action: () => void) => mockKeepFocusDuring(action),
}));

class FakeBatchCommand {
  subCommands: unknown[] = [];

  constructor(public text: string) {}

  addSubCommand = (command: unknown) => this.subCommands.push(command);
  isEmpty = () => this.subCommands.length === 0;
}

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: function BatchCommand(text: string) {
    return new FakeBatchCommand(text);
  },
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

const mockHasLayer = jest.fn();
const mockSetSelectedLayers = jest.fn();
const mockGetLayerElementByName = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (...args: unknown[]) => mockGetLayerElementByName(...args),
  hasLayer: (...args: unknown[]) => mockHasLayer(...args),
  setSelectedLayers: (...args: unknown[]) => mockSetSelectedLayers(...args),
}));

const mockGetSelectedElements = jest.fn();
const mockMultiSelect = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: (...args: unknown[]) => mockGetSelectedElements(...args),
  multiSelect: (...args: unknown[]) => mockMultiSelect(...args),
}));

const mockGetData = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (...args: unknown[]) => mockGetData(...args),
}));

const mockCreateLayer = jest.fn();
const mockGetSelectionSourceLayers = jest.fn();
const mockMoveToOtherLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (...args: unknown[]) => mockCreateLayer(...args),
  getSelectionSourceLayers: () => mockGetSelectionSourceLayers(),
  moveToOtherLayer: (...args: unknown[]) => mockMoveToOtherLayer(...args),
}));

const mockMoveElementsToLayer = jest.fn();

jest.mock(
  '@core/helpers/layer/moveToLayer',
  () =>
    (...args: unknown[]) =>
      mockMoveElementsToLayer(...args),
);

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

import { applySwatch, LAYER_UNAVAILABLE_MESSAGE_KEY } from './applySwatch';

const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
const layer1 = document.createElementNS('http://www.w3.org/2000/svg', 'g');
const layer2 = document.createElementNS('http://www.w3.org/2000/svg', 'g');

/** Layer names the document has; the next free "Layer N" follows from it */
const existing = new Set<string>();
const moveCommand = { isEmpty: () => false };

describe('applySwatch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    existing.clear();
    existing.add('Layer 1');
    mockHasLayer.mockImplementation((name: string) => existing.has(name));
    mockCreateLayer.mockImplementation((name: string) => ({ name }));
    mockGetSelectedElements.mockReturnValue([]);
    mockGetSelectionSourceLayers.mockReturnValue([layer1]);
    mockGetLayerElementByName.mockImplementation((name: string) => (name === 'Layer 1' ? layer1 : layer2));
    mockGetData.mockReturnValue(LayerModule.LASER_UNIVERSAL);
    mockMoveElementsToLayer.mockReturnValue(moveCommand);
  });

  describe('with nothing selected', () => {
    test('a colour no layer has: a new layer of that colour becomes the current one, as one history step', () => {
      applySwatch('#B53031', { type: 'new' });

      expect(mockCreateLayer).toHaveBeenCalledTimes(1);
      // no parentCmd: createLayer records its own single step
      expect(mockCreateLayer).toHaveBeenCalledWith('Layer 2', { hexCode: '#B53031', initConfig: true });
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Layer 2']);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockMoveToOtherLayer).not.toHaveBeenCalled();
    });

    test('the new layer takes the first free "Layer N" name', () => {
      existing.add('Layer 2').add('Layer 4');
      applySwatch('#3C9D6A', { type: 'new' });

      expect(mockCreateLayer).toHaveBeenCalledWith('Layer 3', expect.anything());
    });

    test('a colour a layer has: that layer becomes the current one and nothing is recorded', () => {
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Cut']);
      expect(mockCreateLayer).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockMoveToOtherLayer).not.toHaveBeenCalled();
    });

    test('a locked or hidden layer can still become the current one', () => {
      applySwatch('#B53031', { name: 'Locked', type: 'blocked' });

      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Locked']);
      expect(mockOpenMessage).not.toHaveBeenCalled();
    });

    test('an emptied selection (only holes in the list) counts as nothing selected', () => {
      mockGetSelectedElements.mockReturnValue([null, undefined]);
      applySwatch('#B53031', { name: 'Cut', type: 'layer' });

      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Cut']);
      expect(mockMoveToOtherLayer).not.toHaveBeenCalled();
    });
  });

  describe('with objects selected', () => {
    beforeEach(() => mockGetSelectedElements.mockReturnValue([rect, circle]));

    test('a colour a layer has: the selection moves there through the Layers panel move, focus kept', () => {
      applySwatch('#B53031', { name: 'Layer 2', type: 'layer' });

      expect(mockKeepFocusDuring).toHaveBeenCalledTimes(1);
      expect(mockMoveToOtherLayer).toHaveBeenCalledTimes(1);
      expect(mockMoveToOtherLayer).toHaveBeenCalledWith('Layer 2', expect.any(Function));
      expect(mockCreateLayer).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('everything is on that layer already: it only becomes the current layer, nothing to undo', () => {
      mockGetSelectionSourceLayers.mockReturnValue([layer2, layer2]);
      applySwatch('#B53031', { name: 'Layer 2', type: 'layer' });

      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Layer 2']);
      expect(mockMoveToOtherLayer).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('part of the selection is elsewhere: it still moves', () => {
      mockGetSelectionSourceLayers.mockReturnValue([layer1, layer2]);
      applySwatch('#B53031', { name: 'Layer 2', type: 'layer' });

      expect(mockMoveToOtherLayer).toHaveBeenCalledWith('Layer 2', expect.any(Function));
    });

    test('a colour no layer has: the layer is created and the selection moved as one undo step', () => {
      applySwatch('#B53031', { type: 'new' });

      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);

      const batch = mockAddCommandToHistory.mock.calls[0][0] as FakeBatchCommand;

      expect(batch.text).toBe('Move Elements to New Layer');
      // the layer is created inside the batch, so it does not record a step of its own
      expect(mockCreateLayer).toHaveBeenCalledWith('Layer 2', {
        hexCode: '#B53031',
        initConfig: true,
        parentCmd: batch,
      });
      expect(mockMoveElementsToLayer).toHaveBeenCalledWith('Layer 2', [rect, circle]);
      expect(batch.subCommands).toEqual([moveCommand]);
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Layer 2']);
      // the selection survives, on the new layer
      expect(mockMultiSelect).toHaveBeenCalledWith([rect, circle]);
      expect(mockKeepFocusDuring).toHaveBeenCalledTimes(1);
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test('the elements are read before the layer is created, because creating a layer clears the selection', () => {
      mockCreateLayer.mockImplementation((name: string) => {
        mockGetSelectedElements.mockReturnValue([]);

        return { name };
      });
      applySwatch('#B53031', { type: 'new' });

      expect(mockMoveElementsToLayer).toHaveBeenCalledWith('Layer 2', [rect, circle]);
    });

    test('a locked or hidden layer: nothing moves and a warning names the layer', () => {
      applySwatch('#B53031', { name: 'Cut', type: 'blocked' });

      expect(mockMoveToOtherLayer).not.toHaveBeenCalled();
      expect(mockCreateLayer).not.toHaveBeenCalled();
      expect(mockSetSelectedLayers).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockOpenMessage).toHaveBeenCalledTimes(1);

      const { content, key, level } = mockOpenMessage.mock.calls[0][0];

      expect(key).toBe(LAYER_UNAVAILABLE_MESSAGE_KEY);
      expect(level).toBe('warning');
      expect(content.props.role).toBe('alert');
      expect(content.props.children).toBe('Layer “Cut” is locked or hidden. Unlock and show it to move objects to it.');
    });

    test('objects on a printing layer: asks before the new laser layer is created, and cancelling creates nothing', () => {
      mockGetData.mockReturnValue(LayerModule.PRINTER);
      applySwatch('#B53031', { type: 'new' });

      expect(mockCreateLayer).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp.mock.calls[0][0]).toMatchObject({ id: 'move layer', messageIcon: 'notice' });
      expect(mockPopUp.mock.calls[0][0].caption).toContain('Layer 2');

      mockPopUp.mock.calls[0][0].onConfirm();

      expect(mockCreateLayer).toHaveBeenCalledWith('Layer 2', expect.objectContaining({ hexCode: '#B53031' }));
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });
  });
});
