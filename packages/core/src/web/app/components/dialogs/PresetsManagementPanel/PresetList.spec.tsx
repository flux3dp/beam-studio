import React from 'react';

import { fireEvent, render, within } from '@testing-library/react';

import PresetList from './PresetList';

jest.mock('@core/helpers/useI18n', () => () => ({
  beambox: {
    right_panel: {
      laser_panel: {
        preset_management: {
          preset: 'preset',
          toggle_visibility: 'Show/hide in the preset list',
        },
      },
    },
  },
}));

describe('test PresetList', () => {
  it('should be rendered correctly', () => {
    const presets = [
      {
        hide: false,
        isDefault: false,
        name: 'preset1',
      },
      {
        hide: false,
        isDefault: true,
        key: 'pre2',
        name: 'preset2',
      },
      {
        hide: true,
        isDefault: false,
        name: 'preset3',
      },
      {
        hide: true,
        isDefault: true,
        key: 'pre4',
        name: 'preset4',
      },
    ];
    const displayList = presets;
    const editingValues = {};
    const selected = presets[0];
    const setSelectedPreset = jest.fn();
    const toggleHidePreset = jest.fn();
    const onReorder = jest.fn();
    const outerRef = { current: document.createElement('div') };
    const { container, getByText, getByTitle } = render(
      <PresetList
        displayList={displayList}
        editingValues={editingValues}
        onReorder={onReorder}
        presets={presets}
        ref={outerRef}
        selected={selected}
        setSelectedPreset={setSelectedPreset}
        toggleHidePreset={toggleHidePreset}
      />,
      { container: document.body.appendChild(document.createElement('div')) },
    );

    expect(container).toMatchSnapshot();

    const preset1 = getByText('preset1');

    fireEvent.click(preset1);
    expect(setSelectedPreset).toHaveBeenCalledTimes(1);
    fireEvent.click(within(getByTitle('preset2')).getByRole('button', { name: 'Show/hide in the preset list' }));
    expect(toggleHidePreset).toHaveBeenCalledTimes(1);
    expect(toggleHidePreset).toHaveBeenCalledWith(presets[1]);
  });

  it('should expose the visibility toggle as a keyboard button', () => {
    const presets = [
      { hide: false, isDefault: false, name: 'preset1' },
      { hide: true, isDefault: true, key: 'pre2', name: 'preset2' },
    ];
    const setSelectedPreset = jest.fn();
    const toggleHidePreset = jest.fn();
    const { getAllByRole } = render(
      <PresetList
        displayList={presets}
        editingValues={{}}
        onReorder={jest.fn()}
        presets={presets}
        ref={{ current: document.createElement('div') }}
        selected={presets[0]}
        setSelectedPreset={setSelectedPreset}
        toggleHidePreset={toggleHidePreset}
      />,
    );
    const toggles = getAllByRole('button', { name: 'Show/hide in the preset list' });

    expect(toggles).toHaveLength(2);
    fireEvent.click(toggles[1]);
    expect(toggleHidePreset).toHaveBeenLastCalledWith(presets[1]);
    fireEvent.keyDown(toggles[0], { key: 'Enter' });
    expect(toggleHidePreset).toHaveBeenLastCalledWith(presets[0]);
    fireEvent.keyDown(toggles[1], { key: ' ' });
    expect(toggleHidePreset).toHaveBeenLastCalledWith(presets[1]);
    fireEvent.keyDown(toggles[1], { key: 'a' });
    expect(toggleHidePreset).toHaveBeenCalledTimes(3);
    expect(setSelectedPreset).not.toHaveBeenCalled();

    const row = toggles[1].closest('[data-key]')!;

    fireEvent.keyDown(row, { key: ' ' });
    expect(setSelectedPreset).not.toHaveBeenCalled();
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(setSelectedPreset).toHaveBeenCalledWith(presets[1]);
  });
});
