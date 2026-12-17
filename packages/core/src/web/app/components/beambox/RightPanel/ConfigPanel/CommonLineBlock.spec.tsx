import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockEmit = jest.fn();
const mockKerf = { value: 0 };
const mockChange = jest.fn();
const mockWrite = jest.fn();
const mockAdd = jest.fn();
const mockBatch = jest.fn();
const mockInit = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({ createEventEmitter: () => ({ emit: mockEmit }) }));
jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: () => ({ change: mockChange, commonLine: { hasMultiValue: true, value: true }, kerf: mockKerf }),
}));
jest.mock('@core/app/svgedit/history/history', () => ({ BatchCommand: mockBatch }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: mockAdd }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getSelectedLayers: () => ['Cut', 'Score'] }));
jest.mock('@core/helpers/layer/layer-helper', () => ({ getLayerByName: (name: string) => name }));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({ writeDataLayer: mockWrite }));
jest.mock('./initState', () => mockInit);

import CommonLineBlock from './CommonLineBlock';

beforeEach(() => {
  jest.clearAllMocks();
});

it('groups the selected layer changes in one undoable edit', () => {
  const { getByRole } = render(<CommonLineBlock />);
  const toggle = getByRole('switch');

  expect(toggle).toBeChecked();
  fireEvent.click(toggle);
  expect(mockChange).toHaveBeenCalledWith({ commonLine: false });
  expect(mockAdd).toHaveBeenCalledTimes(1);
  expect(mockEmit).toHaveBeenCalledWith('SET_ESTIMATED_TIME', null);

  const batchCmd = mockAdd.mock.calls[0][0];

  expect(batchCmd.onAfter).toBe(mockInit);
  expect(mockWrite.mock.calls).toEqual([
    ['Cut', 'commonLine', false, { batchCmd }],
    ['Score', 'commonLine', false, { batchCmd }],
  ]);
});

it('stages the modal value until Save', () => {
  const { getByRole } = render(<CommonLineBlock type="modal" />);

  fireEvent.click(getByRole('switch'));
  expect(mockChange).toHaveBeenCalledWith({ commonLine: false });
  expect(mockEmit).not.toHaveBeenCalled();
  expect(mockWrite).not.toHaveBeenCalled();
  expect(mockAdd).not.toHaveBeenCalled();
});

it('suspends merging on a compensated layer and leaves its stored choice intact', () => {
  mockKerf.value = 0.2;

  const { getByRole } = render(<CommonLineBlock />);

  expect(getByRole('switch')).toBeDisabled();
  expect(getByRole('switch')).not.toBeChecked();
  expect(mockWrite).not.toHaveBeenCalled();
});
