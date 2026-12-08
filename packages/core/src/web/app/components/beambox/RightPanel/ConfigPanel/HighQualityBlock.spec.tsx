import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockChange = jest.fn();
let mockData = { hasMultiValue: false, value: false };

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: () => ({
    change: mockChange,
    highQuality: mockData,
    module: { value: 15 },
  }),
}));

let batchCmd = { count: 0, onAfter: undefined };
const mockBatchCommand = jest.fn().mockImplementation(() => {
  batchCmd = { count: batchCmd.count + 1, onAfter: undefined };

  return batchCmd;
});

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: mockBatchCommand,
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: mockAddCommandToHistory,
}));

const mockEmit = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: () => ({ emit: mockEmit }),
}));

const mockApplyHighQuality = jest.fn();
const mockGetHighQualityChanges = jest.fn();

jest.mock('./sideEffects', () => ({
  applyHighQuality: (...args: unknown[]) => mockApplyHighQuality(...args),
  getHighQualityChanges: (...args: unknown[]) => mockGetHighQualityChanges(...args),
}));

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getLayerByName: (name: string) => `${name}-elem`,
}));

jest.mock('@core/helpers/hooks/useWorkarea', () => () => 'fbm2');

const mockInitState = jest.fn();

jest.mock('./initState', () => mockInitState);

const mockGetSelectedLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getSelectedLayers: () => mockGetSelectedLayers(),
}));

import HighQualityBlock from './HighQualityBlock';

describe('test HighQualityBlock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    batchCmd = { count: 0, onAfter: undefined };
    mockData = { hasMultiValue: false, value: false };
    mockGetSelectedLayers.mockReturnValue(['layer1', 'layer2']);
    mockGetHighQualityChanges.mockImplementation((highQuality: boolean) => ({ highQuality }));
  });

  it('should render correctly', () => {
    const { container } = render(<HighQualityBlock />);

    expect(container).toMatchSnapshot();

    fireEvent.click(container.querySelector('#high_quality'));
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange).toHaveBeenNthCalledWith(1, { highQuality: true });
    expect(mockEmit).toHaveBeenCalledTimes(1);
    expect(mockEmit).toHaveBeenLastCalledWith('SET_ESTIMATED_TIME', null);
    expect(mockBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockBatchCommand).toHaveBeenLastCalledWith('Toggle high quality');
    expect(mockApplyHighQuality).toHaveBeenCalledTimes(2);
    expect(mockApplyHighQuality).toHaveBeenNthCalledWith(1, 'layer1-elem', true, 'fbm2', batchCmd);
    expect(mockApplyHighQuality).toHaveBeenNthCalledWith(2, 'layer2-elem', true, 'fbm2', batchCmd);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenNthCalledWith(1, batchCmd);
    expect(batchCmd.onAfter).toBe(mockInitState);
    expect(mockInitState).toHaveBeenCalledTimes(1);
  });

  it('should render correctly with multi-value', () => {
    mockData = { hasMultiValue: true, value: true };

    const { container } = render(<HighQualityBlock />);

    expect(container).toMatchSnapshot();

    fireEvent.click(container.querySelector('#high_quality'));
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange).toHaveBeenNthCalledWith(1, { highQuality: false });
    expect(mockEmit).toHaveBeenCalledTimes(1);
    expect(mockEmit).toHaveBeenLastCalledWith('SET_ESTIMATED_TIME', null);
    expect(mockBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockBatchCommand).toHaveBeenLastCalledWith('Toggle high quality');
    expect(mockApplyHighQuality).toHaveBeenCalledTimes(2);
    expect(mockApplyHighQuality).toHaveBeenNthCalledWith(1, 'layer1-elem', false, 'fbm2', batchCmd);
    expect(mockApplyHighQuality).toHaveBeenNthCalledWith(2, 'layer2-elem', false, 'fbm2', batchCmd);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenNthCalledWith(1, batchCmd);
    expect(batchCmd.onAfter).toBe(mockInitState);
    expect(mockInitState).toHaveBeenCalledTimes(1);
  });

  it('should render correctly when type is panel-item', () => {
    const { container } = render(<HighQualityBlock type="panel-item" />);

    expect(container).toMatchSnapshot();

    fireEvent.click(container.querySelector('#high_quality'));
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange).toHaveBeenNthCalledWith(1, { highQuality: true });
    expect(mockEmit).toHaveBeenCalledTimes(1);
    expect(mockEmit).toHaveBeenLastCalledWith('SET_ESTIMATED_TIME', null);
    expect(mockBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockBatchCommand).toHaveBeenLastCalledWith('Toggle high quality');
    expect(mockApplyHighQuality).toHaveBeenCalledTimes(2);
    expect(mockApplyHighQuality).toHaveBeenNthCalledWith(1, 'layer1-elem', true, 'fbm2', batchCmd);
    expect(mockApplyHighQuality).toHaveBeenNthCalledWith(2, 'layer2-elem', true, 'fbm2', batchCmd);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenNthCalledWith(1, batchCmd);
    expect(batchCmd.onAfter).toBe(mockInitState);
    expect(mockInitState).toHaveBeenCalledTimes(1);
  });

  it('should render correctly when type is modal', () => {
    const { container } = render(<HighQualityBlock type="modal" />);

    expect(container).toMatchSnapshot();

    fireEvent.click(container.querySelector('#high_quality'));
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange).toHaveBeenNthCalledWith(1, { highQuality: true });
    expect(mockEmit).not.toHaveBeenCalled();
    expect(mockBatchCommand).not.toHaveBeenCalled();
    expect(mockApplyHighQuality).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  it('stages the side effects in the panel state in the modal', () => {
    mockGetHighQualityChanges.mockReturnValue({ backlash: 0, highQuality: false });
    mockData = { hasMultiValue: false, value: true };

    const { container } = render(<HighQualityBlock type="modal" />);

    fireEvent.click(container.querySelector('#high_quality'));
    expect(mockGetHighQualityChanges).toHaveBeenLastCalledWith(false, 'fbm2', 15);
    expect(mockChange).toHaveBeenLastCalledWith({ backlash: 0, highQuality: false });
    expect(mockApplyHighQuality).not.toHaveBeenCalled();
  });
});
