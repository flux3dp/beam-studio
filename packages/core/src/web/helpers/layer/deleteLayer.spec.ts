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

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  createLayer: (...args: any[]) => mockCreateLayer(...args),
  getLayerByName: (...args: any[]) => mockGetLayerByName(...args),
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
jest.mock('../i18n', () => ({
  __esModule: true,
  default: { lang: { beambox: { right_panel: { layer_panel: { layer1: 'Layer 1' } } } } },
}));
jest.mock('./layer-config-helper', () => ({ initLayerConfig: jest.fn() }));

import { deleteLayerByName, deleteLayers } from './deleteLayer';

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

  test('returns the added undo step and the names actually deleted', () => {
    mockGetLayerByName.mockImplementation((name: string) =>
      name === 'Missing' ? null : { getGroup: () => document.createElementNS('http://www.w3.org/2000/svg', 'g') },
    );
    mockRemoveLayerByName.mockImplementation((name: string, { parentCmd }) => {
      const cmd = { name };

      parentCmd.addSubCommand(cmd);

      return cmd;
    });

    const result = deleteLayers(['Layer 1', 'Missing', 'Layer 3']);

    expect(result.deletedNames).toEqual(['Layer 1', 'Layer 3']);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(result.cmd).toBe(mockAddCommandToHistory.mock.calls[0][0]);
    expect(mockSetSelectedLayers).toHaveBeenCalledWith([]);
  });

  test('returns no command when nothing was deleted', () => {
    mockGetLayerByName.mockReturnValue(null);

    const result = deleteLayers(['Missing']);

    expect(result).toEqual({ cmd: null, deletedNames: [] });
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });
});
