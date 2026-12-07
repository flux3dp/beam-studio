import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockChange = jest.fn();
let mockState = { oneWayEngraving: { value: false }, oneWayEngravingReverse: { value: false } };

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: () => ({ change: mockChange, ...mockState }),
}));

const batchCmd = { onAfter: undefined };

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: jest.fn().mockImplementation(() => batchCmd),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

const mockEmit = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: () => ({ emit: mockEmit }),
}));

const mockWriteData = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  writeData: (...args: unknown[]) => mockWriteData(...args),
}));

jest.mock('../initState', () => ({ initState: jest.fn() }));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getSelectedLayers: () => ['layer1', 'layer2'],
}));

import OneWayEngraving from './OneWayEngraving';

describe('test OneWayEngraving', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockState = { oneWayEngraving: { value: false }, oneWayEngravingReverse: { value: false } };
  });

  it('writes every selected layer in one undo step', () => {
    const { container } = render(<OneWayEngraving />);

    fireEvent.click(container.querySelector('#one-way-engraving')!);
    expect(mockChange).toHaveBeenCalledWith({ oneWayEngraving: true });
    expect(mockWriteData.mock.calls).toEqual([
      ['layer1', 'oneWayEngraving', true, { batchCmd }],
      ['layer2', 'oneWayEngraving', true, { batchCmd }],
    ]);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockEmit).toHaveBeenCalledWith('SET_ESTIMATED_TIME', null);
  });

  it('only changes the panel state in the modal', () => {
    const { container } = render(<OneWayEngraving type="modal" />);

    fireEvent.click(container.querySelector('#one-way-engraving')!);
    expect(mockChange).toHaveBeenCalledWith({ oneWayEngraving: true });
    expect(mockWriteData).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
  });

  it('shows the reverse switch only when asked and one-way is on', () => {
    mockState.oneWayEngraving = { value: true };

    const { container, rerender } = render(<OneWayEngraving />);

    expect(container.querySelector('#one-way-engraving-reverse')).not.toBeNull();
    rerender(<OneWayEngraving showReverse={false} />);
    expect(container.querySelector('#one-way-engraving-reverse')).toBeNull();
  });
});
