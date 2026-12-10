import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockChange = jest.fn();
const mockUseConfigPanelStore = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (...args: any[]) => mockUseConfigPanelStore(...args),
}));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: jest.fn(),
}));

jest.mock('@core/app/svgedit/history/history', () => ({ BatchCommand: jest.fn() }));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getSelectedLayers: () => [] }));

jest.mock('./initState', () => jest.fn());

jest.mock('./WhiteInkSettingsModal', () => () => <div>MockWhiteInkSettingsModal</div>);

jest.mock('../ObjectPanelItem', () => ({
  Divider: () => null,
  Item: () => null,
}));

import WhiteInkCheckbox from './WhiteInkCheckbox';

describe('test WhiteInkCheckbox', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('settings icon is a named button that opens the settings', () => {
    mockUseConfigPanelStore.mockReturnValue({ change: mockChange, wInk: { value: 1 } });

    const { getByRole, queryByText } = render(<WhiteInkCheckbox />);

    expect(queryByText('MockWhiteInkSettingsModal')).not.toBeInTheDocument();
    fireEvent.click(getByRole('button', { name: 'White Ink Settings' }));
    expect(queryByText('MockWhiteInkSettingsModal')).toBeInTheDocument();
  });

  test('no settings button while white ink is off', () => {
    mockUseConfigPanelStore.mockReturnValue({ change: mockChange, wInk: { value: -1 } });

    const { queryByRole } = render(<WhiteInkCheckbox />);

    expect(queryByRole('button', { name: 'White Ink Settings' })).not.toBeInTheDocument();
  });
});
