import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import i18n from '@core/helpers/i18n';
import storage from '@core/implementations/storage';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));
jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: jest.fn(),
  isIdExist: jest.fn(),
  popDialogById: jest.fn(),
}));
jest.mock('@core/app/lang', () => ({ getLang: () => i18n.lang, supportedLangs: { en: 'English' } }));

const mockUseIsMobile = jest.fn();

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => mockUseIsMobile() }));
jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer, onCancel, title }: any) => (
  <div>
    <div data-testid="modal-title">{title}</div>
    <button onClick={onCancel} type="button">
      mock-modal-x
    </button>
    {children}
    {footer}
  </div>
));

const mockApplyDefaultConfig = jest.fn();
const mockSetAutoSaveConfig = jest.fn();

jest.mock('@core/helpers/auto-save-helper', () => ({
  applyDefaultConfig: (...args: any[]) => mockApplyDefaultConfig(...args),
  getConfig: () => ({}),
  setConfig: (...args: any[]) => mockSetAutoSaveConfig(...args),
}));

const mockIsWeb = jest.fn(() => false);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockEraseForReset = jest.fn();

jest.mock('@core/helpers/browserCopies/service', () => ({ eraseForReset: () => mockEraseForReset() }));

// The wording belongs to the language files; what is checked here is how it is laid out
const language = jest.replaceProperty(i18n, 'lang', {
  ...i18n.lang,
  browser_copies: {
    ...i18n.lang.browser_copies,
    clear_failed: "Couldn't clear copies. Try again.",
    reset_notice: 'Reset will also remove drafts and recent copies kept in this browser.',
    retry: 'Retry',
  },
  image_edit_panel: { ...i18n.lang.image_edit_panel, discard: 'Discard', keep_editing: 'Keep editing' },
  my_assets: { ...i18n.lang.my_assets, reset_consequence: 'Reset also removes the library.' },
  settings: {
    ...i18n.lang.settings,
    apply_failed: 'Couldn’t save all settings.',
    cancel: 'Cancel',
    caption: 'Settings',
    check_ip_addresses: 'Check the IP addresses in %(category)s.',
    confirm_reset: 'Reset Beam Studio?\nThis clears everything.\nThis cannot be undone.',
    discard_unapplied_changes: 'Discard unapplied changes?',
    done: 'Apply',
    groups: { ...i18n.lang.settings.groups, connection: 'Connection' },
    reset_now: 'Reset Beam Studio',
  },
  topbar: { ...i18n.lang.topbar, menu: { ...i18n.lang.topbar.menu, preferences: 'Preferences' } },
});

const mockGetActiveLang = jest.spyOn(i18n, 'getActiveLang');
const mockClearAllExceptIP = jest.spyOn(storage, 'clearAllExceptIP');

afterAll(() => {
  language.restore();
  mockGetActiveLang.mockRestore();
  mockClearAllExceptIP.mockRestore();
});

const mockHasChanges = jest.fn(() => false);
const mockResetChanges = jest.fn();
const mockSetPreference = jest.fn();
const mockUpdateToStorage = jest.fn(() => ({ failedKeys: [] as string[] }));
let mockStagedPreferences: Record<string, unknown> = {};

jest.mock('../shared', () => ({
  useSettingStore: () => ({
    beamboxPreferenceChanges: mockStagedPreferences,
    getConfig: jest.fn(),
    hasChanges: () => mockHasChanges(),
    resetChanges: () => mockResetChanges(),
    setPreference: (...args: any[]) => mockSetPreference(...args),
    updateToStorage: () => mockUpdateToStorage(),
  }),
}));

const mockConfirmRetentionChange = jest.fn();

jest.mock('@core/app/components/JobHistory/actions', () => ({
  confirmRetentionChange: (...args: any[]) => mockConfirmRetentionChange(...args),
}));

const mockDestroyJobHistory = jest.fn(async () => undefined);

jest.mock('@core/helpers/job-history/repository', () => ({
  destroyJobHistory: () => mockDestroyJobHistory(),
}));
jest.mock('./constants', () => ({ getCategoryConfigs: () => [] }));
jest.mock('./desktop/SettingsSidebar', () => () => <div>mock-sidebar</div>);
jest.mock('./mobile/MobileSettingsModal', () => ({ onReset }: any) => (
  <button onClick={onReset} type="button">
    mock-mobile-reset
  </button>
));
jest.mock('./SettingsContent', () => ({ commonProps }: any) => (
  <button onClick={() => commonProps.setWarnings({ 'ip-row': 'Invalid IP address format' })} type="button">
    mock-content
  </button>
));
jest.mock('./mobile/MobileCategoryTabs', () => () => <div>mock-mobile-tabs</div>);

import { useApplyGuardStore } from '../shared/hooks/useApplyGuardStore';

import SettingsModal, { showSettingsModal, showVectorSpeedConstraintSetting } from './SettingsModal';

describe('test SettingsModal reset', () => {
  const mockOnClose = jest.fn();
  const confirmSpy = jest.spyOn(window, 'confirm');
  const clearSpy = jest.spyOn(Storage.prototype, 'clear');

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseIsMobile.mockReturnValue(false);
  });

  test.each([
    ['desktop', false, 'Reset Beam Studio'],
    ['mobile', true, 'mock-mobile-reset'],
  ])('asks in the app before wiping local data (%s)', async (_name, isMobile, label) => {
    mockUseIsMobile.mockReturnValue(isMobile);

    const { getByText } = render(<SettingsModal onClose={mockOnClose} />);

    fireEvent.click(getByText(label));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const alert = mockPopUp.mock.calls[0][0];

    // the question is the title, what is lost is the body, and the button says what it does
    expect(alert.caption).toBe('Reset Beam Studio?');
    // the Elements > My Assets library goes with it, and the alert says so
    expect(alert.message).toBe('This clears everything.\nThis cannot be undone.\nReset also removes the library.');
    expect(alert.buttonLabels).toEqual(['Reset Beam Studio']);
    expect(alert.buttonType).toBe('CUSTOM_CANCEL');
    // Cancel, the second button, is the default one
    expect(alert.primaryButtonIndex).toBe(1);

    // nothing is touched until the reset button of the alert is pressed
    localStorage.setItem('beam-studio-library/favorites', '[]');
    expect(mockClearAllExceptIP).not.toHaveBeenCalled();
    expect(clearSpy).not.toHaveBeenCalled();
    expect(mockOnClose).not.toHaveBeenCalled();

    // jsdom reports window.location.reload() as not implemented
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    await alert.callbacks();
    consoleError.mockRestore();
    expect(mockClearAllExceptIP).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    // local job history goes with the profile
    expect(mockDestroyJobHistory).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('beam-studio-library/favorites')).toBeNull();
    expect(mockApplyDefaultConfig).toHaveBeenCalledTimes(1);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });
});

describe('test SettingsModal reset on the web', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseIsMobile.mockReturnValue(false);
    mockIsWeb.mockReturnValue(true);
  });

  afterEach(() => mockIsWeb.mockReturnValue(false));

  test('names the browser copies among what goes, and erases them before anything else', async () => {
    mockEraseForReset.mockResolvedValue(true);

    const { getByText } = render(<SettingsModal onClose={jest.fn()} />);

    fireEvent.click(getByText('Reset Beam Studio'));

    const alert = mockPopUp.mock.calls[0][0];

    expect(alert.message).toBe(
      'This clears everything.\nThis cannot be undone.\nReset also removes the library.\nReset will also remove drafts and recent copies kept in this browser.',
    );

    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    await alert.callbacks();
    consoleError.mockRestore();
    expect(mockEraseForReset).toHaveBeenCalledTimes(1);
    expect(mockEraseForReset.mock.invocationCallOrder[0]).toBeLessThan(
      mockClearAllExceptIP.mock.invocationCallOrder[0],
    );
    // job history is cleared only after the browser copies are gone
    expect(mockDestroyJobHistory).toHaveBeenCalledTimes(1);
    expect(mockEraseForReset.mock.invocationCallOrder[0]).toBeLessThan(
      mockDestroyJobHistory.mock.invocationCallOrder[0],
    );
  });

  test('keeps Retry visible when the erasure fails, and resets nothing if the user gives up', async () => {
    mockEraseForReset.mockResolvedValue(false);

    const { getByText } = render(<SettingsModal onClose={jest.fn()} />);

    fireEvent.click(getByText('Reset Beam Studio'));

    const resetting = mockPopUp.mock.calls[0][0].callbacks();

    await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(2));

    const retry = mockPopUp.mock.calls[1][0];

    expect(retry).toMatchObject({ buttonLabels: ['Retry'], caption: "Couldn't clear copies. Try again." });
    retry.callbacks();
    await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(3));
    expect(mockEraseForReset).toHaveBeenCalledTimes(2);

    mockPopUp.mock.calls[2][0].onCancel();
    await resetting;
    expect(mockClearAllExceptIP).not.toHaveBeenCalled();
    expect(mockDestroyJobHistory).not.toHaveBeenCalled();
  });
});

describe('test SettingsModal job history limit', () => {
  const onClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseIsMobile.mockReturnValue(false);
    mockStagedPreferences = {};
  });

  afterAll(() => {
    mockStagedPreferences = {};
  });

  test('a lower limit is confirmed before Apply; Cancel keeps the limit, the jobs and Preferences open', async () => {
    let answer!: (confirmed: boolean) => void;

    mockConfirmRetentionChange.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mockStagedPreferences = { work_manager_max_files: 5 };

    const { getByText } = render(<SettingsModal onClose={onClose} />);

    fireEvent.click(getByText('Apply'));
    expect(mockConfirmRetentionChange).toHaveBeenCalledWith(5);
    expect(mockUpdateToStorage).not.toHaveBeenCalled();

    await act(async () => answer(false));
    expect(mockSetPreference).toHaveBeenCalledWith('work_manager_max_files', 30);
    expect(mockUpdateToStorage).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  test('once the removal is confirmed, everything staged is applied', async () => {
    mockConfirmRetentionChange.mockResolvedValue(true);
    mockStagedPreferences = { work_manager_max_files: 0 };

    const { getByText } = render(<SettingsModal onClose={onClose} />);

    await act(async () => fireEvent.click(getByText('Apply')));
    expect(mockUpdateToStorage).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('a higher limit applies straight away', () => {
    mockStagedPreferences = { work_manager_max_files: 100 };

    const { getByText } = render(<SettingsModal onClose={onClose} />);

    fireEvent.click(getByText('Apply'));
    expect(mockConfirmRetentionChange).not.toHaveBeenCalled();
    expect(mockUpdateToStorage).toHaveBeenCalledTimes(1);
  });
});

describe('test SettingsModal title', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('desktop and web use the name of the menu item that opens it', () => {
    mockUseIsMobile.mockReturnValue(false);

    const { getByTestId } = render(<SettingsModal onClose={jest.fn()} />);

    expect(getByTestId('modal-title')).toHaveTextContent('Preferences');
  });

  test('mobile keeps the name of the tab that opens it', () => {
    const { default: MobileSettingsPanel } = jest.requireActual('./mobile/MobileSettingsModal');
    const { getByTestId } = render(
      <MobileSettingsPanel
        categoryConfigs={[]}
        commonProps={{}}
        currentCategoryConfig={undefined}
        isAllValid
        onApply={jest.fn()}
        onCancel={jest.fn()}
        onReset={jest.fn()}
        selectedCategory="general"
        setSelectedCategory={jest.fn()}
      />,
    );

    expect(getByTestId('modal-title')).toHaveTextContent('Settings');
  });
});

describe('test SettingsModal invalid IP reminder', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseIsMobile.mockReturnValue(false);
  });

  test('says where the invalid IP is when another category is shown', () => {
    const { getByText } = render(<SettingsModal initialCategory={'general' as any} onClose={jest.fn()} />);

    fireEvent.click(getByText('mock-content'));
    expect(getByText('Check the IP addresses in Connection.')).toBeInTheDocument();
    expect(getByText('Apply').closest('button')).toBeDisabled();
  });

  test('no reminder inside the Connection category', () => {
    const { getByText, queryByText } = render(
      <SettingsModal initialCategory={'connection' as any} onClose={jest.fn()} />,
    );

    fireEvent.click(getByText('mock-content'));
    expect(queryByText('Check the IP addresses in Connection.')).toBeNull();
  });
});

describe('test SettingsModal close and apply', () => {
  const onClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseIsMobile.mockReturnValue(false);
    mockHasChanges.mockReturnValue(false);
    mockGetActiveLang.mockReturnValue('en');
    mockUpdateToStorage.mockReturnValue({ failedKeys: [] });
  });

  test('each opening starts with nothing staged', () => {
    render(<SettingsModal onClose={onClose} />);
    expect(mockResetChanges).toHaveBeenCalledTimes(1);
  });

  test('keeps canvas shortcuts out of the preferences panel', () => {
    const onKeyDown = jest.fn();
    const { getByText } = render(
      <div onKeyDown={onKeyDown}>
        <SettingsModal onClose={onClose} />
      </div>,
    );

    fireEvent.keyDown(getByText('mock-content'), { key: 'ArrowDown' });
    fireEvent.keyDown(getByText('mock-content'), { key: 'Backspace' });
    expect(onKeyDown).not.toHaveBeenCalled();
    fireEvent.keyDown(getByText('mock-content'), { key: 'Escape' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  test('X or Esc without changes closes without asking', () => {
    const { getByText } = render(<SettingsModal onClose={onClose} />);

    fireEvent.click(getByText('mock-modal-x'));
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('X or Esc with changes asks first; Keep editing is the default', () => {
    mockHasChanges.mockReturnValue(true);

    const { getByText } = render(<SettingsModal onClose={onClose} />);

    fireEvent.click(getByText('mock-modal-x'));
    expect(onClose).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const alert = mockPopUp.mock.calls[0][0];

    expect(alert.caption).toBe('Discard unapplied changes?');
    expect(alert.message).toBe('');
    expect(alert.buttonLabels).toEqual(['Discard', 'Keep editing']);
    expect(alert.primaryButtonIndex).toBe(1);

    // Keep editing, or Esc on the question, leaves Preferences open
    alert.callbacks[1]();
    alert.onClose();
    expect(onClose).not.toHaveBeenCalled();

    // Discard throws the draft away and closes
    mockResetChanges.mockClear();
    alert.callbacks[0]();
    expect(mockResetChanges).toHaveBeenCalledTimes(1);
    expect(i18n.setActiveLang).toHaveBeenCalledWith('en');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('a language change alone counts as a change', () => {
    const { getByText } = render(<SettingsModal onClose={onClose} />);

    mockGetActiveLang.mockReturnValue('zh-tw');
    fireEvent.click(getByText('mock-modal-x'));
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });

  test('the Cancel button never asks', () => {
    mockHasChanges.mockReturnValue(true);

    const { getByText } = render(<SettingsModal onClose={onClose} />);

    fireEvent.click(getByText('Cancel'));
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('Apply closes only when everything was saved', () => {
    mockUpdateToStorage.mockReturnValueOnce({ failedKeys: ['auto_connect'] });

    const { getByRole, getByText, queryByRole } = render(<SettingsModal onClose={onClose} />);

    mockResetChanges.mockClear();
    fireEvent.click(getByText('Apply'));
    expect(onClose).not.toHaveBeenCalled();
    expect(mockResetChanges).not.toHaveBeenCalled();
    expect(getByRole('alert')).toHaveTextContent('Couldn’t save all settings.');
    expect(getByText('Apply').closest('button')).toBeEnabled();

    // the retry writes what is still staged and closes
    fireEvent.click(getByText('Apply'));
    expect(mockUpdateToStorage).toHaveBeenCalledTimes(2);
    expect(mockResetChanges).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(queryByRole('alert')).toBeNull();
  });

  test('Apply leaves an unchanged auto save config alone', () => {
    const { getByText } = render(<SettingsModal onClose={onClose} />);

    fireEvent.click(getByText('Apply'));
    expect(mockSetAutoSaveConfig).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  test('a value corrected by the press on Apply keeps Preferences open once', () => {
    const { getByRole } = render(<SettingsModal onClose={onClose} />);
    const apply = getByRole('button', { name: 'Apply' });

    // the press blurs the field being edited, which corrects its value
    fireEvent.pointerDown(apply);
    useApplyGuardStore.getState().reportCorrection();
    fireEvent.click(apply);
    expect(mockUpdateToStorage).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    // the next Apply saves
    fireEvent.pointerDown(apply);
    fireEvent.click(apply);
    expect(mockUpdateToStorage).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('a correction shown before Apply was pressed does not stop it', () => {
    const { getByRole } = render(<SettingsModal onClose={onClose} />);
    const apply = getByRole('button', { name: 'Apply' });

    // Enter or Tab corrected the field earlier; its note is already on screen
    useApplyGuardStore.getState().reportCorrection();
    fireEvent.pointerDown(apply);
    fireEvent.click(apply);
    expect(mockUpdateToStorage).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('test showSettingsModal', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('focuses a control after scrolling to it, without toggling it', () => {
    const { addDialogComponent } = jest.requireMock('@core/app/actions/dialog-controller');
    const row = document.createElement('div');
    const toggle = document.createElement('button');
    const onToggle = jest.fn();

    row.id = 'set-vector-speed-constraint-label';
    row.scrollIntoView = jest.fn();
    toggle.id = 'set-vector-speed-constraint';
    toggle.addEventListener('click', onToggle);
    row.appendChild(toggle);
    document.body.appendChild(row);

    showVectorSpeedConstraintSetting();
    expect(addDialogComponent).toHaveBeenCalledWith('settings-modal', expect.anything());
    expect(addDialogComponent.mock.calls.at(-1)[1].props.initialCategory).toBe('path');
    expect(toggle).not.toHaveFocus();

    jest.advanceTimersByTime(300);
    expect(row.scrollIntoView).toHaveBeenCalled();
    expect(toggle).toHaveFocus();
    expect(onToggle).not.toHaveBeenCalled();
  });

  test('without a focus target nothing is focused', () => {
    const target = document.createElement('button');

    target.id = 'set-enable-uv-print-file';
    target.scrollIntoView = jest.fn();
    document.body.appendChild(target);

    showSettingsModal(undefined, 'set-enable-uv-print-file');
    jest.advanceTimersByTime(300);
    expect(target.scrollIntoView).toHaveBeenCalled();
    expect(target).not.toHaveFocus();
  });
});
