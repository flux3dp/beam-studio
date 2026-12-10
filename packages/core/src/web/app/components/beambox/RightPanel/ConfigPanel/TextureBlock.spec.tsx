import React from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import MockNumberBlock from '@mocks/@core/app/components/beambox/RightPanel/ConfigPanel/NumberBlock';

jest.mock('./NumberBlock', () => MockNumberBlock);

const mockChange = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (selector: (state: any) => any) =>
    selector({
      change: mockChange,
      texture: { hasMultiValue: false, value: false },
      textureMode: { hasMultiValue: false, value: 1 },
    }),
}));

const mockWriteData = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  writeData: (...args: any[]) => mockWriteData(...args),
}));
jest.mock('@core/app/svgedit/history/history', () => ({ BatchCommand: jest.fn() }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getSelectedLayers: () => ['layer1'] }));
jest.mock('./initState', () => jest.fn());

import TextureBlock from './TextureBlock';

describe('test TextureBlock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('the help button explains texture and never toggles the switch', async () => {
    render(<TextureBlock />);

    const help = screen.getByRole('button', { name: 'About Texture' });

    expect(help.closest('label')).toBeNull();
    fireEvent.click(help);
    await waitFor(() =>
      expect(document.querySelector('[id$="-popover"]')).toHaveTextContent(
        'Adds a random pattern or stripes to engraved fills and images.',
      ),
    );
    fireEvent.keyDown(help, { key: 'Enter' });
    expect(mockChange).not.toHaveBeenCalled();
    expect(mockWriteData).not.toHaveBeenCalled();
    expect(screen.getByRole('switch')).not.toBeChecked();
  });

  test('the label still toggles the switch', () => {
    render(<TextureBlock />);

    fireEvent.click(screen.getByText('Texture'));
    expect(mockChange).toHaveBeenCalledWith({ texture: true });
  });
});
