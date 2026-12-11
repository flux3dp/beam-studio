const mockBatchCommand = jest.fn();

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: function (...args: unknown[]) {
    return mockBatchCommand(...args);
  },
}));

let batchCmd: { addSubCommand: jest.Mock; onAfter: (() => void) | undefined };

import changeWorkarea from './changeWorkarea';

const mockToggleModuleAfterWorkareaChange = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  toggleModuleAfterWorkareaChange: (...args: unknown[]) => mockToggleModuleAfterWorkareaChange(...args),
}));

const mockChangeDocumentStoreValue = jest.fn();
const mockChangeMultipleDocumentStoreValues = jest.fn();
let mockDocumentState: Record<string, unknown> = {};

jest.mock('@core/app/stores/documentStore', () => ({
  changeDocumentStoreValue: (...args: unknown[]) => mockChangeDocumentStoreValue(...args),
  changeMultipleDocumentStoreValues: (...args: unknown[]) => mockChangeMultipleDocumentStoreValues(...args),
  useDocumentStore: { getState: () => mockDocumentState },
}));

const mockRegulateAllLayersDpi = jest.fn();

jest.mock('@core/helpers/layer/regulateAllLayersDpi', () => ({
  regulateAllLayersDpi: (...args: unknown[]) => mockRegulateAllLayersDpi(...args),
}));

describe('test changeWorkarea', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    batchCmd = { addSubCommand: jest.fn(), onAfter: undefined };
    mockDocumentState = {};
    mockBatchCommand.mockReturnValue(batchCmd);
  });

  it('should work correctly', () => {
    const mockCmd = { onAfter: () => {} };

    mockChangeDocumentStoreValue.mockReturnValue(mockCmd);
    expect(batchCmd.addSubCommand).toHaveBeenCalledTimes(0);
    changeWorkarea('fbm1');

    expect(mockChangeDocumentStoreValue).toHaveBeenCalledTimes(1);
    expect(mockChangeDocumentStoreValue).toHaveBeenLastCalledWith('workarea', 'fbm1');
    expect(batchCmd.addSubCommand).toHaveBeenCalledTimes(1);
    expect(batchCmd.addSubCommand).toHaveBeenLastCalledWith(mockCmd);
    expect(mockRegulateAllLayersDpi).toHaveBeenCalledTimes(1);
    expect(mockRegulateAllLayersDpi).toHaveBeenLastCalledWith('fbm1', { parentCmd: batchCmd });
    expect(mockToggleModuleAfterWorkareaChange).toHaveBeenCalledTimes(1);

    jest.resetAllMocks();
    batchCmd.onAfter?.();
    expect(mockToggleModuleAfterWorkareaChange).toHaveBeenCalledTimes(1);
  });

  it('should work correctly with toggleModule = false', () => {
    const mockCmd = { onAfter: () => {} };

    mockChangeDocumentStoreValue.mockReturnValue(mockCmd);
    changeWorkarea('fbm1', { toggleModule: false });
    expect(mockChangeDocumentStoreValue).toHaveBeenCalledTimes(1);
    expect(mockChangeDocumentStoreValue).toHaveBeenLastCalledWith('workarea', 'fbm1');
    expect(mockRegulateAllLayersDpi).toHaveBeenCalledTimes(1);
    expect(mockRegulateAllLayersDpi).toHaveBeenLastCalledWith('fbm1', { parentCmd: batchCmd });
    expect(mockToggleModuleAfterWorkareaChange).not.toHaveBeenCalled();

    jest.resetAllMocks();
    batchCmd.onAfter?.();
    expect(mockToggleModuleAfterWorkareaChange).not.toHaveBeenCalled();
  });

  it('turns off add-on modes the new work area does not have', () => {
    mockDocumentState = {
      'auto-feeder': true,
      borderless: true,
      'enable-autofocus': true,
      'enable-diode': true,
      'pass-through': false,
      rotary_mode: true,
    };
    changeWorkarea('fbg1');
    expect(mockChangeMultipleDocumentStoreValues).toHaveBeenCalledTimes(1);
    expect(mockChangeMultipleDocumentStoreValues).toHaveBeenLastCalledWith(
      {
        'auto-feeder': false,
        borderless: false,
        'enable-autofocus': false,
        'enable-diode': false,
        rotary_mode: false,
      },
      { parentCmd: batchCmd },
    );
  });

  it('keeps add-on modes the new work area supports', () => {
    mockDocumentState = { borderless: true, 'enable-diode': true, rotary_mode: true };
    changeWorkarea('fbm1');
    expect(mockChangeMultipleDocumentStoreValues).not.toHaveBeenCalled();
  });
});
