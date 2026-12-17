import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import MockNumberBlock from '@mocks/@core/app/components/beambox/RightPanel/ConfigPanel/NumberBlock';

jest.mock('./NumberBlock', () => MockNumberBlock);
jest.mock('./initState', () => jest.fn());

const mockChange = jest.fn();
const mockWrite = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: () => ({
    change: mockChange,
    focus: { value: -1 },
    focusStep: { value: -1 },
    refreshInterval: { value: -30 },
    repeat: { value: 2 },
  }),
}));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({ writeData: (...args: unknown[]) => mockWrite(...args) }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getSelectedLayers: () => ['layer'] }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/svgedit/history/history', () => ({ BatchCommand: jest.fn() }));

import FocusBlock from './FocusBlock';
import RefreshIntervalBlock from './RefreshIntervalBlock';
import { useLayerStore } from '@core/app/stores/layer/layerStore';

describe('advanced settings in the object dialog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useLayerStore.setState({ selectedLayers: ['layer'] });
  });

  it('leaves focus and nozzle changes in the draft until Save', () => {
    const { container } = render(
      <>
        <FocusBlock type="modal" />
        <RefreshIntervalBlock type="modal" />
      </>,
    );

    for (const id of ['lower-focus', 'focus-step-toggle', 'refresh-printer']) {
      fireEvent.click(container.querySelector('#' + id)!);
    }

    expect(mockChange).toHaveBeenCalledWith({ focus: 1 });
    expect(mockChange).toHaveBeenCalledWith({ focusStep: 1 });
    expect(mockChange).toHaveBeenCalledWith({ refreshInterval: 30 });
    expect(mockWrite).not.toHaveBeenCalled();
  });
});
