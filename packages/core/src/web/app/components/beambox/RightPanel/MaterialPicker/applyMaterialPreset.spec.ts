const mockInitState = jest.fn();

jest.mock('@core/app/components/beambox/RightPanel/ConfigPanel/initState', () => () => mockInitState());

const mockUnapply = jest.fn();
const mockBatchCommands: any[] = [];

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    onAfter?: () => void;

    unapply = mockUnapply;

    constructor(public text: string) {
      mockBatchCommands.push(this);
    }
  },
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

const mockLayers: Record<string, Element> = {};

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (name: string) => mockLayers[name] ?? null,
}));

const mockEmit = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: () => ({ emit: (...args: any[]) => mockEmit(...args) }),
}));

const mockDoesLayerContainFill = jest.fn();
const mockShowCutLayerFillAlert = jest.fn();

jest.mock('@core/helpers/layer/check-cut-layer-fill', () => ({
  doesLayerContainFill: (layer: Element) => mockDoesLayerContainFill(layer),
  isCutPreset: (key?: string) => !!key?.endsWith('cutting'),
  showCutLayerFillAlert: () => mockShowCutLayerFillAlert(),
}));

const mockApplyPreset = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  applyPreset: (...args: any[]) => mockApplyPreset(...args),
}));

import { applyMaterialPreset } from './applyMaterialPreset';

const woodCut = { isDefault: true, key: 'wood_3mm_cutting', power: 15, speed: 15 };

describe('applyMaterialPreset', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBatchCommands.length = 0;
    Object.keys(mockLayers).forEach((name) => delete mockLayers[name]);
    ['A', 'B', 'C'].forEach((name) => {
      mockLayers[name] = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      mockLayers[name].setAttribute('data-name', name);
    });
    mockDoesLayerContainFill.mockReturnValue(false);
  });

  test('writes every target in one undo step that refreshes the panel', () => {
    expect(applyMaterialPreset(['A', 'B'], woodCut)).toBe('applied');
    expect(mockBatchCommands).toHaveLength(1);

    const [batchCmd] = mockBatchCommands;

    // the third layer is not a target and stays as it is
    expect(mockApplyPreset.mock.calls.map(([layer]) => layer)).toEqual([mockLayers.A, mockLayers.B]);
    expect(mockApplyPreset.mock.calls[0][0]).toBe(mockLayers.A);
    mockApplyPreset.mock.calls.forEach(([, preset, opts]) => {
      expect(preset).toBe(woodCut);
      expect(opts.batchCmd).toBe(batchCmd);
    });
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledWith(batchCmd);
    // undo and redo re-read the panel, as the preset list does
    batchCmd.onAfter();
    expect(mockInitState).toHaveBeenCalledTimes(2);
    expect(mockEmit).toHaveBeenCalledWith('SET_ESTIMATED_TIME', null);
    expect(mockShowCutLayerFillAlert).not.toHaveBeenCalled();
  });

  test('writes nothing when a target layer is gone', () => {
    expect(applyMaterialPreset(['A', 'Deleted'], woodCut)).toBe('target_missing');
    expect(applyMaterialPreset([], woodCut)).toBe('target_missing');
    expect(mockApplyPreset).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
  });

  test('rolls back the layers already written when a write fails', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockApplyPreset
      .mockImplementationOnce(() => {})
      .mockImplementationOnce(() => {
        throw new Error('write failed');
      });
    expect(applyMaterialPreset(['A', 'B'], woodCut)).toBe('failed');
    expect(mockUnapply).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
    expect(mockInitState).toHaveBeenCalledTimes(1);
  });

  test('keeps the cut-with-fill advisory for built-in cutting presets only', () => {
    mockDoesLayerContainFill.mockReturnValue(true);
    applyMaterialPreset(['A'], woodCut);
    expect(mockShowCutLayerFillAlert).toHaveBeenCalledTimes(1);
    applyMaterialPreset(['A'], { name: 'my cutting', power: 50 });
    applyMaterialPreset(['A'], { isDefault: true, key: 'wood_engraving', power: 20 });
    expect(mockShowCutLayerFillAlert).toHaveBeenCalledTimes(1);
  });
});
