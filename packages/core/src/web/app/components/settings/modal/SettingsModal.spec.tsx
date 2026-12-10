import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));
jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: jest.fn(),
  isIdExist: jest.fn(),
  popDialogById: jest.fn(),
}));
jest.mock('@core/app/lang', () => ({ supportedLangs: { en: 'English' } }));

const mockUseIsMobile = jest.fn();

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => mockUseIsMobile() }));
jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer, title }: any) => (
  <div>
    <div data-testid="modal-title">{title}</div>
    {children}
    {footer}
  </div>
));

const mockApplyDefaultConfig = jest.fn();

jest.mock('@core/helpers/auto-save-helper', () => ({
  applyDefaultConfig: (...args: any[]) => mockApplyDefaultConfig(...args),
  getConfig: () => ({}),
  setConfig: jest.fn(),
}));

// The wording belongs to the language files; what is checked here is how it is laid out
const mockLang = {
  settings: {
    cancel: 'Cancel',
    caption: 'Settings',
    check_ip_addresses: 'Check the IP addresses in %(category)s.',
    confirm_reset: 'Reset Beam Studio?\nThis clears everything.\nThis cannot be undone.',
    done: 'Apply',
    groups: { connection: 'Connection' },
    reset_now: 'Reset Beam Studio',
  },
  topbar: { menu: { preferences: 'Preferences' } },
};

jest.mock('@core/helpers/i18n', () => ({
  getActiveLang: () => 'en',
  get lang() {
    return mockLang;
  },
  setActiveLang: jest.fn(),
}));

jest.mock('@core/helpers/useI18n', () => () => mockLang);

const mockClearAllExceptIP = jest.fn();

jest.mock('@core/implementations/storage', () => ({
  clearAllExceptIP: (...args: any[]) => mockClearAllExceptIP(...args),
}));

const mockSetIpDraft = jest.fn();

jest.mock('../shared', () => ({
  useSettingStore: () => ({
    getConfig: jest.fn(),
    resetChanges: jest.fn(),
    setIpDraft: mockSetIpDraft,
    updateToStorage: jest.fn(),
  }),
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

import SettingsModal from './SettingsModal';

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
    expect(alert.message).toBe('This clears everything.\nThis cannot be undone.');
    expect(alert.buttonLabels).toEqual(['Reset Beam Studio']);
    expect(alert.buttonType).toBe('CUSTOM_CANCEL');
    // Cancel, the second button, is the default one
    expect(alert.primaryButtonIndex).toBe(1);

    // nothing is touched until the reset button of the alert is pressed
    expect(mockClearAllExceptIP).not.toHaveBeenCalled();
    expect(clearSpy).not.toHaveBeenCalled();
    expect(mockOnClose).not.toHaveBeenCalled();

    // jsdom reports window.location.reload() as not implemented
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    await alert.callbacks();
    consoleError.mockRestore();
    expect(mockClearAllExceptIP).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(mockApplyDefaultConfig).toHaveBeenCalledTimes(1);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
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

  test('starts a fresh IP draft on open', () => {
    render(<SettingsModal onClose={jest.fn()} />);
    expect(mockSetIpDraft).toHaveBeenCalledWith(null);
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
