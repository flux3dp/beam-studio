const mockCollectStlObjects = jest.fn();
const mockGetLayerByName = jest.fn();
const mockRemoveLayerByName = jest.fn();
const mockSyncStlObjectsWithDom = jest.fn();

jest.mock('@core/app/svgedit/stl/sync', () => ({
  collectStlObjects: (...args: any[]) => mockCollectStlObjects(...args),
  syncStlObjectsWithDom: (...args: any[]) => mockSyncStlObjectsWithDom(...args),
}));

const mockCreateLayer = jest.fn();
const mockSetSelectedLayers = jest.fn();

const mockGetLayerElementByName = jest.fn();
const mockGetNumLayers = jest.fn();
const mockIsSymbolEditing = jest.fn();
const mockGetSymbolDefsOnLayers = jest.fn();

jest.mock('@core/app/svgedit/symbolDef/editMode/gate', () => ({ blockedBySymbolEdit: () => false }));
jest.mock('@core/app/svgedit/symbolDef/editMode/store', () => ({ isSymbolEditing: () => mockIsSymbolEditing() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  createLayer: (...args: any[]) => mockCreateLayer(...args),
  getLayerByDisplayName: (...args: any[]) => mockGetLayerByName(...args),
  getLayerByName: (...args: any[]) => mockGetLayerByName(...args),
  getLayerElementByName: (...args: any[]) => mockGetLayerElementByName(...args),
  getNumLayers: () => mockGetNumLayers(),
  removeLayerByName: (...args: any[]) => mockRemoveLayerByName(...args),
  setSelectedLayers: (...args: any[]) => mockSetSelectedLayers(...args),
}));

jest.mock('@core/app/svgedit/history/history', () => ({
  ...jest.requireActual('@core/app/svgedit/history/history'),
  BatchCommand: jest.fn().mockImplementation(() => {
    const subCommands: unknown[] = [];

    return {
      addSubCommand: (cmd: unknown) => subCommands.push(cmd),
      isEmpty: () => subCommands.length === 0,
    };
  }),
  InsertElementCommand: jest.fn(),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));
jest.mock('@core/app/svgedit/layer/layer', () => jest.fn());
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/app/svgedit/symbolDef/layerOps', () => ({
  confirmDeleteSymbolLayers: () => Promise.resolve(true),
  getSymbolDefsOnLayers: (...args: any[]) => mockGetSymbolDefsOnLayers(...args),
  removeSymbolsOnLayers: jest.fn(),
}));
jest.mock('../i18n', () => ({
  __esModule: true,
  default: { lang: { beambox: { right_panel: { layer_panel: { layer1: 'Layer 1' } } } } },
}));
jest.mock('./layer-config-helper', () => ({
  attributeMap: { power: 'data-strength', speed: 'data-speed' },
  initLayerConfig: (group: Element) => {
    group.setAttribute('data-strength', '15');
    group.setAttribute('data-speed', '20');
  },
}));

import { deleteLayerByName, deleteLayers, removeDefaultLayerIfEmpty } from './deleteLayer';

describe('deleteLayerByName', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('synchronizes nested 3D objects when deleting, undoing, or redoing a layer', () => {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const command: { onAfter?: () => void } = {};
    const object = { id: 'mesh' };

    mockGetLayerByName.mockReturnValue({ getGroup: () => group });
    mockRemoveLayerByName.mockReturnValue(command);
    mockCollectStlObjects.mockReturnValue([object]);

    expect(deleteLayerByName('Layer 1')).toBe(command);
    expect(mockCollectStlObjects).toHaveBeenCalledWith([group]);
    expect(mockRemoveLayerByName).toHaveBeenCalledWith('Layer 1', {});
    expect(mockSyncStlObjectsWithDom).toHaveBeenCalledWith([object]);

    mockSyncStlObjectsWithDom.mockClear();
    command.onAfter?.();
    expect(mockSyncStlObjectsWithDom).toHaveBeenCalledWith([object]);
  });
});

describe('deleteLayers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '<svg><g class="layer"></g></svg>';
    mockCollectStlObjects.mockReturnValue([]);
  });

  test('returns the added undo step and the names actually deleted', async () => {
    mockGetLayerByName.mockImplementation((name: string) =>
      name === 'Missing' ? null : { getGroup: () => document.createElementNS('http://www.w3.org/2000/svg', 'g') },
    );
    mockRemoveLayerByName.mockImplementation((name: string, { parentCmd }) => {
      const cmd = { name };

      parentCmd.addSubCommand(cmd);

      return cmd;
    });

    const result = await deleteLayers(['Layer 1', 'Missing', 'Layer 3']);

    expect(result.deletedNames).toEqual(['Layer 1', 'Layer 3']);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(result.cmd).toBe(mockAddCommandToHistory.mock.calls[0][0]);
    expect(mockSetSelectedLayers).toHaveBeenCalledWith([]);
  });

  test('returns no command when nothing was deleted', async () => {
    mockGetLayerByName.mockReturnValue(null);

    const result = await deleteLayers(['Missing']);

    expect(result).toEqual({ cmd: null, deletedNames: [] });
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });
});

describe('removeDefaultLayerIfEmpty', () => {
  const command = {};
  let layer: Element;

  beforeEach(() => {
    jest.clearAllMocks();
    layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    layer.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'title'));
    mockGetLayerElementByName.mockReturnValue(layer);
    mockGetLayerByName.mockReturnValue({ getGroup: () => layer, getName: () => 'Layer 1' });
    mockGetNumLayers.mockReturnValue(2);
    mockRemoveLayerByName.mockReturnValue(command);
    mockCollectStlObjects.mockReturnValue([]);
    mockIsSymbolEditing.mockReturnValue(false);
    mockGetSymbolDefsOnLayers.mockReturnValue([]);
  });

  test('removes the empty default layer when there is another layer', () => {
    expect(removeDefaultLayerIfEmpty()).toBe(command);
    expect(mockRemoveLayerByName).toHaveBeenCalledWith('Layer 1', { parentCmd: undefined });
  });

  test.each([
    ['data-strength', '37'],
    ['data-speed', '42'],
    ['data-color', '#CC0011'],
    ['data-lock', 'true'],
    ['data-ref', '1'],
    ['display', 'none'],
  ])('keeps an empty layer with %s=%s during import', (attribute, value) => {
    layer.setAttribute(attribute, value);
    expect(removeDefaultLayerIfEmpty()).toBeNull();
    expect(mockRemoveLayerByName).not.toHaveBeenCalled();
  });

  test('keeps a layer with content, and the only layer', () => {
    layer.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));
    expect(removeDefaultLayerIfEmpty()).toBeNull();

    layer.lastElementChild!.remove();
    mockGetNumLayers.mockReturnValue(1);
    expect(removeDefaultLayerIfEmpty()).toBeNull();
    expect(mockRemoveLayerByName).not.toHaveBeenCalled();
  });

  test('keeps the layer while a symbol is edited: its content is only set aside', () => {
    mockIsSymbolEditing.mockReturnValue(true);

    expect(removeDefaultLayerIfEmpty()).toBeNull();
    expect(mockRemoveLayerByName).not.toHaveBeenCalled();
  });

  test('keeps the layer a symbol definition has content on', () => {
    mockGetSymbolDefsOnLayers.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'symbol')]);

    expect(removeDefaultLayerIfEmpty()).toBeNull();
    expect(mockGetSymbolDefsOnLayers).toHaveBeenCalledWith(['Layer 1']);
    expect(mockRemoveLayerByName).not.toHaveBeenCalled();
  });
});
