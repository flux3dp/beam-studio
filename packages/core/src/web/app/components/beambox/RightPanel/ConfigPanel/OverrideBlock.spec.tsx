import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockChange = jest.fn();
let mockOverride = { hasMultiValue: false, value: false };

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: () => ({
    backlashOverride: mockOverride,
    change: mockChange,
    highQuality: { value: true },
    module: { value: 15 },
    speed: { value: 150 },
  }),
}));

const batchCmd = { onAfter: undefined };

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: jest.fn().mockImplementation(() => batchCmd),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: () => ({ emit: jest.fn() }),
}));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({ timeRelatedConfigs: new Set() }));
jest.mock('@core/helpers/layer/layer-helper', () => ({ getLayerByName: (name: string) => `${name}-elem` }));
jest.mock('@core/helpers/hooks/useWorkarea', () => () => 'fbm2');
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getSelectedLayers: () => ['layer1', 'layer2'] }));

const mockInitState = jest.fn();

jest.mock('./initState', () => mockInitState);

import OverrideBlock from './OverrideBlock';

const mockApply = jest.fn();
const mockGetChanges = jest.fn();

const renderBlock = (props: Partial<React.ComponentProps<typeof OverrideBlock>> = {}) =>
  render(
    <OverrideBlock
      apply={mockApply}
      auto={0.16}
      configKey="backlashOverride"
      getChanges={mockGetChanges}
      id="backlash-override"
      title="Adjust Backlash"
      tooltip="tooltip"
      {...props}
    >
      <div>Mock Input</div>
    </OverrideBlock>,
  );

describe('test OverrideBlock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOverride = { hasMultiValue: false, value: false };
  });

  it('shows the automatic value while off and the input while on', () => {
    const off = renderBlock();

    expect(off.container.textContent).toContain('0.16');
    expect(off.container.textContent).not.toContain('Mock Input');
    off.unmount();

    mockOverride = { hasMultiValue: false, value: true };

    const on = renderBlock();

    expect(on.container.textContent).not.toContain('0.16');
    expect(on.container.textContent).toContain('Mock Input');
  });

  it('hides the input for a selection that disagrees on the override', () => {
    mockOverride = { hasMultiValue: true, value: true };

    const { container } = renderBlock();

    expect(container.textContent).not.toContain('Mock Input');
    expect(container.querySelector('#backlash-override')).toHaveClass('partial');
  });

  it('applies the side effect to every selected layer in one undo step', () => {
    const { container } = renderBlock();

    fireEvent.click(container.querySelector('#backlash-override')!);
    expect(mockChange).toHaveBeenCalledWith({ backlashOverride: true });
    expect(mockApply.mock.calls).toEqual([
      ['layer1-elem', true, 'fbm2', batchCmd],
      ['layer2-elem', true, 'fbm2', batchCmd],
    ]);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(batchCmd.onAfter).toBe(mockInitState);
    expect(mockInitState).toHaveBeenCalledTimes(1);
  });

  it('stages the side effect in the panel state in the modal', () => {
    mockGetChanges.mockReturnValue({ backlash: 0.16, backlashOverride: true });

    const { container } = renderBlock({ type: 'modal' });

    fireEvent.click(container.querySelector('#backlash-override')!);
    expect(mockGetChanges).toHaveBeenCalledWith(true, 'fbm2', { highQuality: true, module: 15, speed: 150 });
    expect(mockChange).toHaveBeenCalledWith({ backlash: 0.16, backlashOverride: true });
    expect(mockApply).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });
});
