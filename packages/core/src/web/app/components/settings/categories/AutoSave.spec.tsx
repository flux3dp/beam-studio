import React from 'react';
import { create } from 'zustand';
import { act, fireEvent, render } from '@testing-library/react';

jest.mock('@core/app/widgets/PathInput', () => ({
  __esModule: true,
  default: ({ buttonTitle, 'data-id': dataId, defaultValue, error, forceValidValue, getValue, type }: any) => (
    <div>
      mock-path-input id:{dataId}
      buttonTitle:{buttonTitle}
      type:{type}
      defaultValue:{defaultValue}
      forceValidValue:{forceValidValue ? 'true' : 'false'}
      error:{error ? 'true' : 'false'}
      <input
        className="path-input"
        onChange={(e) => {
          const [val, isValid]: any[] = e.target.value.split(',');

          getValue(val, isValid.includes('true'));
        }}
      />
    </div>
  ),
  InputType: {
    BOTH: 2,
    FILE: 0,
    FOLDER: 1,
  },
}));

const mockGetPreference = jest.fn();
const mockSetPreference = jest.fn();

const useSettingStore = create(() => ({
  getPreference: mockGetPreference,
  setPreference: mockSetPreference,
}));

jest.mock('@core/app/components/settings/shared/hooks/useSettingStore', () => ({
  useSettingStore,
}));

jest.mock('../shared/components/SettingSelect');
jest.mock('../shared/components/SettingFormItem');
jest.mock('../shared/components/SettingSwitch');

const mockGetConfig = jest.fn();

jest.mock('@core/helpers/auto-save-helper', () => ({
  getConfig: () => mockGetConfig(),
}));

const mockOpenFolder = jest.fn();

jest.mock('@core/implementations/fileSystem', () => ({
  openFolder: (...args: unknown[]) => mockOpenFolder(...args),
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => mockIsWeb);

import AutoSave from './AutoSave';

describe('should render correctly', () => {
  afterEach(() => {
    jest.resetAllMocks();
  });

  test('initially no warning', () => {
    const setWarnings = jest.fn();
    const setEditingAutosaveConfig = jest.fn();
    const { container } = render(
      <AutoSave
        editingAutosaveConfig={{
          directory: '/MyDocuments',
          enabled: true,
          fileNumber: 5,
          timeInterval: 10,
        }}
        setEditingAutosaveConfig={setEditingAutosaveConfig}
        setWarnings={setWarnings}
        warnings={{}}
      />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.click(container.querySelector('.switch-control'));
    expect(setEditingAutosaveConfig).toHaveBeenCalledTimes(1);
    expect(setEditingAutosaveConfig).toHaveBeenNthCalledWith(1, {
      directory: '/MyDocuments',
      enabled: false,
      fileNumber: 5,
      timeInterval: 10,
    });

    fireEvent.change(container.querySelector('input.path-input'), {
      target: { value: '/FolderNotExist, false' },
    });
    expect(setEditingAutosaveConfig).toHaveBeenCalledTimes(2);
    expect(setEditingAutosaveConfig).toHaveBeenNthCalledWith(2, {
      directory: '/FolderNotExist',
      enabled: true,
      fileNumber: 5,
      timeInterval: 10,
    });

    expect(setWarnings).toHaveBeenCalledTimes(1);
    expect(setWarnings).toHaveBeenNthCalledWith(1, {
      autosave_directory: 'Specified path not found.',
    });

    fireEvent.change(container.querySelector('#save-every'), { target: { value: 5 } });
    expect(setEditingAutosaveConfig).toHaveBeenCalledTimes(3);
    expect(setEditingAutosaveConfig).toHaveBeenNthCalledWith(3, {
      directory: '/MyDocuments',
      enabled: true,
      fileNumber: 5,
      timeInterval: 5,
    });

    fireEvent.change(container.querySelector('#number-of-auto-save'), { target: { value: 10 } });
    expect(setEditingAutosaveConfig).toHaveBeenCalledTimes(4);
    expect(setEditingAutosaveConfig).toHaveBeenNthCalledWith(4, {
      directory: '/MyDocuments',
      enabled: true,
      fileNumber: 10,
      timeInterval: 10,
    });
  });

  test('initially with warning', () => {
    const setEditingAutosaveConfig = jest.fn();
    const setWarnings = jest.fn();
    const { container } = render(
      <AutoSave
        editingAutosaveConfig={{
          directory: '/MyDocuments',
          enabled: true,
          fileNumber: 5,
          timeInterval: 10,
        }}
        setEditingAutosaveConfig={setEditingAutosaveConfig}
        setWarnings={setWarnings}
        warnings={{
          autosave_directory: 'Specified path not found.',
        }}
      />,
    );

    expect(container).toMatchSnapshot();

    fireEvent.change(container.querySelector('input.path-input'), {
      target: { value: '/MyDocuments, true' },
    });
    expect(setEditingAutosaveConfig).toHaveBeenCalledTimes(1);
    expect(setEditingAutosaveConfig).toHaveBeenNthCalledWith(1, {
      directory: '/MyDocuments',
      enabled: true,
      fileNumber: 5,
      timeInterval: 10,
    });
  });

  test('hide in web', () => {
    const setEditingAutosaveConfig = jest.fn();
    const setWarnings = jest.fn();

    mockIsWeb.mockReturnValue(true);

    const { container } = render(
      <AutoSave
        editingAutosaveConfig={{
          directory: '/MyDocuments',
          enabled: false,
          fileNumber: 5,
          timeInterval: 10,
        }}
        setEditingAutosaveConfig={setEditingAutosaveConfig}
        setWarnings={setWarnings}
        warnings={{}}
      />,
    );

    expect(container).toMatchSnapshot();
  });

  describe('open current Auto Save folder', () => {
    const renderAutoSave = (enabled = true) =>
      render(
        <AutoSave
          editingAutosaveConfig={{ directory: '/MyDocuments', enabled, fileNumber: 5, timeInterval: 10 }}
          setEditingAutosaveConfig={jest.fn()}
          setWarnings={jest.fn()}
          warnings={{}}
        />,
      );

    beforeEach(() => {
      mockGetConfig.mockReturnValue({ directory: '/Applied', enabled: true, fileNumber: 5, timeInterval: 10 });
    });

    test('opens the applied folder, not the edited one, even when Auto Save is off', async () => {
      mockOpenFolder.mockResolvedValue(true);

      const { getByRole, queryByRole } = renderAutoSave(false);

      await act(async () => {
        fireEvent.click(getByRole('button', { name: 'Open current Auto Save folder' }));
      });

      expect(mockOpenFolder).toHaveBeenCalledTimes(1);
      expect(mockOpenFolder).toHaveBeenCalledWith('/Applied');
      expect(queryByRole('alert')).toBeNull();
    });

    test('shows an inline error when the folder cannot be opened', async () => {
      mockOpenFolder.mockResolvedValue(false);

      const { getByRole } = renderAutoSave();
      const button = getByRole('button', { name: 'Open current Auto Save folder' });

      button.focus();
      await act(async () => {
        fireEvent.click(button);
      });

      expect(getByRole('alert')).toHaveTextContent(
        "Couldn't open the Auto Save folder. Check its location and permissions.",
      );
      expect(document.activeElement).toBe(button);
    });

    test('ignores more clicks while the folder is opening', async () => {
      let resolveOpen: (value: boolean) => void = () => {};

      mockOpenFolder.mockReturnValue(new Promise<boolean>((resolve) => (resolveOpen = resolve)));

      const { getByRole } = renderAutoSave();
      const button = getByRole('button', { name: /Open current Auto Save folder/ });

      act(() => {
        fireEvent.click(button);
      });
      expect(button).toHaveClass('ant-btn-loading');
      fireEvent.click(button);
      expect(mockOpenFolder).toHaveBeenCalledTimes(1);

      await act(async () => resolveOpen(true));
      expect(button).not.toHaveClass('ant-btn-loading');
    });
  });
});
