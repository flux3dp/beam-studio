import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockChange = jest.fn();
const mockWrite = jest.fn();
const mockAdd = jest.fn();
const mockBatch = jest.fn();
const mockInit = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: () => ({ change: mockChange, scoreOnly: { hasMultiValue: true, value: true } }),
}));
jest.mock('@core/app/svgedit/history/history', () => ({ BatchCommand: mockBatch }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: mockAdd }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getSelectedLayers: () => ['Cut', 'Score'] }));
jest.mock('@core/helpers/layer/layer-helper', () => ({ getLayerByName: (name: string) => name }));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({ writeDataLayer: mockWrite }));
jest.mock('./initState', () => mockInit);

import ScoreOnlyBlock from './ScoreOnlyBlock';

beforeEach(() => {
  jest.clearAllMocks();
});

it('groups the selected layer changes in one undoable edit', () => {
  const { getByRole } = render(<ScoreOnlyBlock />);
  const toggle = getByRole('switch');

  expect(toggle).toBeChecked();
  fireEvent.click(toggle);
  expect(mockChange).toHaveBeenCalledWith({ scoreOnly: false });
  expect(mockAdd).toHaveBeenCalledTimes(1);

  const batchCmd = mockAdd.mock.calls[0][0];

  expect(batchCmd.onAfter).toBe(mockInit);
  expect(mockWrite.mock.calls).toEqual([
    ['Cut', 'scoreOnly', false, { batchCmd }],
    ['Score', 'scoreOnly', false, { batchCmd }],
  ]);
});

it('stages the modal value until Save', () => {
  const { getByRole } = render(<ScoreOnlyBlock type="modal" />);

  fireEvent.click(getByRole('switch'));
  expect(mockChange).toHaveBeenCalledWith({ scoreOnly: false });
  expect(mockWrite).not.toHaveBeenCalled();
  expect(mockAdd).not.toHaveBeenCalled();
});
