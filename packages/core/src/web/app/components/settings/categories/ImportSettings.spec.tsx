import React from 'react';

import { act, fireEvent, render, screen, within } from '@testing-library/react';

import LayerColorConfigPanel from '@core/app/components/dialogs/LayerColorConfig';
import lang from '@core/app/lang/en';

import { useSettingStore } from '../shared/hooks/useSettingStore';

import ImportSettings from './ImportSettings';

const mockGet = jest.fn();
const mockSet = jest.fn();
const mockSetStorage = jest.fn();
const mockPopUp = jest.fn();

jest.mock('@core/helpers/useI18n', () => () => lang);
jest.mock('@core/app/widgets/Input', () => jest.requireActual('antd').Input);
jest.mock('@core/implementations/storage', () => ({
  get: (...args: unknown[]) => mockGet(...args),
  set: (...args: unknown[]) => mockSet(...args),
}));
jest.mock('@core/app/stores/storageStore', () => ({ setStorage: (...args: unknown[]) => mockSetStorage(...args) }));
jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ update: jest.fn() }) },
}));
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock(
  '@core/app/widgets/DraggableModal',
  () =>
    ({ children, footer }: React.PropsWithChildren<{ footer: React.ReactNode }>) => (
      <div role="dialog">
        {children}
        {footer}
      </div>
    ),
);
jest.mock('@core/app/components/dialogs/AddColorConfigModal', () => () => null);
jest.mock('../shared', () => jest.requireActual('../shared/hooks/useSettingStore'));

const key = 'layer-color-config';
const row = { color: '#FF0000', power: 0, repeat: 2, speed: 42 };
const green = { ...row, color: '#00FF00' };

const open = () => fireEvent.click(screen.getByText(lang.topbar.menu.edit));
const editor = () => within(screen.getByRole('dialog'));
const finish = () => fireEvent.click(editor().getByText(lang.buttons.done));
const edit = (value: string, enter = true) => {
  fireEvent.click(editor().getByText(row.color));

  const input = editor().getByRole('textbox');

  fireEvent.change(input, { target: { value } });

  if (enter) fireEvent.keyDown(input, { code: 'Enter', key: 'Enter', keyCode: 13 });
  else fireEvent.blur(input);
};

describe('Import color preferences', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSettingStore.getState().resetChanges();
    mockGet.mockReturnValue({ array: [row, green], dict: {} });
  });

  test('viewing and cancelling an empty palette never enables default parameters', () => {
    mockGet.mockReturnValue(undefined);
    render(<ImportSettings />);
    expect(screen.getByText(lang.support.import_colors.empty)).toBeInTheDocument();
    open();
    fireEvent.click(editor().getByText(lang.global.cancel));
    expect(useSettingStore.getState().hasChanges()).toBe(false);
    expect(mockSet).not.toHaveBeenCalled();
    expect(mockSetStorage).not.toHaveBeenCalled();
  });

  test('Enter stages a canonical key and the draft survives reopening until Apply', () => {
    const view = render(<ImportSettings />);

    open();
    edit('#c30');
    finish();
    expect(mockSet).not.toHaveBeenCalled();
    expect(mockSetStorage).not.toHaveBeenCalled();
    view.unmount();
    render(<ImportSettings />);
    expect(screen.getByText('#CC3300')).toBeInTheDocument();
    open();
    fireEvent.click(editor().getByText(lang.global.cancel));
    act(() => {
      useSettingStore.getState().updateToStorage();
    });
    expect(mockSetStorage).toHaveBeenCalledWith(key, {
      array: [{ ...row, color: '#CC3300' }, green],
      dict: { '#00FF00': 1, '#CC3300': 0 },
    });
  });

  test('Cancel in Preferences discards the staged palette', () => {
    render(<ImportSettings />);
    open();
    edit('#c30');
    finish();
    act(() => useSettingStore.getState().resetChanges());
    expect(screen.getByText(row.color)).toBeInTheDocument();
    expect(mockSetStorage).not.toHaveBeenCalled();
  });

  test.each(['Enter', ' '])('opens a color edit from the keyboard with %s', (key) => {
    render(<LayerColorConfigPanel onClose={jest.fn()} />);

    const cell = editor().getByText(row.color);

    expect(cell).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(cell, { key });
    expect(editor().getByDisplayValue(row.color)).toHaveFocus();
  });

  test('standalone Save persists an RGB value on blur', () => {
    render(<LayerColorConfigPanel onClose={jest.fn()} />);
    edit('rgb(204, 51, 0)', false);
    fireEvent.click(editor().getByText(lang.global.save));
    expect(mockSet).toHaveBeenCalledWith(key, {
      array: [{ ...row, color: '#CC3300' }, green],
      dict: { '#00FF00': 1, '#CC3300': 0 },
    });
  });

  test.each(['#0f0', '#00ff00', 'rgb(0,255,0)', '#g34'])('rejects a conflicting or invalid entry %s', (input) => {
    render(<ImportSettings />);
    open();
    edit(input);
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(editor().getByText(row.color)).toBeInTheDocument();
    expect(editor().getByText(green.color)).toBeInTheDocument();
  });

  test('an old duplicate must be fixed before saving and deleting it keeps the other row', () => {
    mockGet.mockReturnValue({
      array: [
        { ...row, key: 'same' },
        { ...row, key: 'same' },
      ],
      dict: {},
    });
    render(<ImportSettings />);
    open();
    finish();
    expect(mockPopUp).toHaveBeenCalledWith(
      expect.objectContaining({ message: lang.beambox.layer_color_config_panel.in_use }),
    );
    fireEvent.click(editor().getAllByRole('button', { name: /#FF0000/ })[0]);
    finish();
    expect(useSettingStore.getState().getConfig(key)).toEqual({ array: [row], dict: { '#FF0000': 0 } });
  });
});
