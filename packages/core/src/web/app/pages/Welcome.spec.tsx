import React from 'react';

import { act, fireEvent, render, within } from '@testing-library/react';

import { queryRequired } from '@mocks/queryRequired';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useScreenStore } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import localeHelper from '@core/helpers/locale-helper';
import storage from '@core/implementations/storage';

jest.mock('@core/app/stores/globalPreferenceStore');
jest.mock('@core/app/components/Chat', () => 'mock-chat');
jest.mock('@core/app/components/beambox/TopBar/tabs/Tabs', () => 'mock-tabs');
jest.mock('@core/app/components/welcome/Banners', () => 'mock-banners');
jest.mock('@core/app/components/welcome/StartSection', () => 'mock-start-section');
jest.mock('@core/app/components/welcome/TabFlux101', () => 'mock-tab-flux-101');
jest.mock('@core/app/components/welcome/TabFollowUs', () => 'mock-tab-follow-us');
jest.mock('@core/app/components/welcome/TabHelpCenter', () => 'mock-tab-help-center');
jest.mock('@core/app/components/welcome/TabMyCloud', () => 'mock-tab-my-cloud');
jest.mock('@core/app/components/welcome/TabRecentFiles', () => 'mock-tab-recent-files');
jest.mock('@core/app/components/welcome/UserInfo', () => 'mock-user-info');
jest.mock('@core/app/components/browserCopies/RecentFilesPanel', () => 'mock-browser-recent-files');
jest.mock('@core/app/components/browserCopies/WelcomeNotice', () => ({ isRecentFilesOpen }: any) => (
  <div data-recent-open={String(isRecentFilesOpen)} data-testid="mock-welcome-notice" />
));
jest.mock('@core/app/components/welcome/MachineTemplates', () => ({ onShowAll }: { onShowAll: () => void }) => (
  <div data-testid="mock-machine-templates">
    <button onClick={onShowAll} type="button">
      mock-show-all
    </button>
  </div>
));
jest.mock('@core/app/components/ProjectTemplates/WelcomeTemplates', () => () => (
  <div data-testid="mock-welcome-templates" />
));

const mockUseWelcomeAudience = jest.fn();

jest.mock('@core/app/components/welcome/useWelcomeAudience', () => () => mockUseWelcomeAudience());

let mockLandingSelect: (() => void) | undefined;

jest.mock('@core/app/components/browserCopies/useBrowserCopiesLanding', () => (onSelect: () => void) => {
  mockLandingSelect = onSelect;
});

jest.mock('@core/app/actions/beambox/beambox-global-interaction', () => ({
  attach: jest.fn(),
  detach: jest.fn(),
}));

const mockClearScene = jest.fn();
const mockImportImage = jest.fn();

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({
  clearScene: mockClearScene,
  importImage: mockImportImage,
}));

const mockShowSettingsModal = jest.fn();

jest.mock('@core/app/components/settings/modal/SettingsModal', () => ({
  showSettingsModal: (...args) => mockShowSettingsModal(...args),
}));

const mockSetFileInAnotherTab = jest.fn();
const mockCheckTabCount = jest.fn();

jest.mock('@core/helpers/fileImportHelper', () => ({
  checkTabCount: (...args) => mockCheckTabCount(...args),
  setFileInAnotherTab: (...args) => mockSetFileInAnotherTab(...args),
}));

const mockGetIsWelcomeTab = jest.fn();
const mockAddNewTab = jest.fn();

jest.mock('@core/app/actions/tabController', () => ({
  addNewTab: mockAddNewTab,
  getIsWelcomeTab: mockGetIsWelcomeTab,
  offBlurred: jest.fn(),
  offFocused: jest.fn(),
  onBlurred: jest.fn(),
  onFocused: jest.fn(),
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => mockIsWeb);

jest.mock('@core/helpers/system-helper', () => ({
  isMac: () => true,
}));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: mockOpen,
}));

import Welcome from './Welcome';

const setMachine = (hasMachine: boolean) =>
  useStorageStore
    .getState()
    .set('selected-device', hasMachine ? ({ model: 'fbb2', uuid: 'mock-uuid' } as any) : undefined);

describe('test Welcome', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    sessionStorage.clear();
    localeHelper.isNorthAmerica = true;
    localeHelper.isTw = false;
    useGlobalPreferenceStore.setState({ show_banners: false });
    useScreenStore.setState({ isMobile: false });
    mockGetIsWelcomeTab.mockReturnValue(true);
    mockUseWelcomeAudience.mockReturnValue({ hasMachine: false, isNewcomer: true });
    setMachine(false);
  });

  it('keeps the standard toolbar out of the welcome tab when enabled', () => {
    useGlobalPreferenceStore.setState({ standard_toolbar: true });

    const { queryByRole } = render(<Welcome />);

    expect(queryByRole('toolbar', { name: 'Standard Toolbar' })).toBeNull();
    useGlobalPreferenceStore.setState({ standard_toolbar: false });
  });

  it('groups the desktop navigation under three visible headings in reading order', () => {
    const { getByRole } = render(<Welcome />);
    const nav = within(getByRole('navigation'));

    expect(nav.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      'Documents',
      'Resources',
      'Community',
    ]);

    const destinations = (name: string) =>
      within(nav.getByRole('group', { name }))
        .getAllByRole('button')
        .map((button) => button.id);

    expect(destinations('Documents')).toEqual([
      'welcome-tab-recent-files',
      'welcome-tab-my-cloud',
      'welcome-tab-templates',
    ]);
    expect(destinations('Resources')).toEqual(['welcome-tab-flux-101', 'welcome-tab-help-center', 'welcome-tab-beamy']);
    expect(destinations('Community')).toEqual(['welcome-tab-follow', 'welcome-tab-dmkt']);
  });

  it('keeps a single current destination across groups and leaves it selected when opening external links', () => {
    localeHelper.isTw = true;
    localeHelper.isNorthAmerica = false;

    const { getByRole } = render(<Welcome />);
    const nav = within(getByRole('navigation'));

    expect(nav.getByRole('button', { current: 'page' })).toHaveAccessibleName('Recent Files');
    fireEvent.click(nav.getByRole('button', { name: 'Help Center' }));
    expect(nav.getByRole('button', { current: 'page' })).toHaveAccessibleName('Help Center');
    fireEvent.click(nav.getByRole('button', { name: 'Follow Us' }));
    fireEvent.click(nav.getByRole('button', { name: 'Design Market' }));
    fireEvent.click(getByRole('button', { name: 'Shop FLUX Products' }));

    expect(mockOpen).toHaveBeenNthCalledWith(1, 'https://dmkt.io');
    expect(mockOpen).toHaveBeenNthCalledWith(2, 'https://tw-shop.flux3dp.com/');
    expect(nav.getByRole('button', { current: 'page' })).toHaveAccessibleName('Follow Us');
    expect(sessionStorage.getItem('welcome-last-tab')).toBe('follow');
  });

  it('keeps Design Market available without a regional shop', () => {
    localeHelper.isNorthAmerica = false;

    const { getByRole, queryByText } = render(<Welcome />);

    expect(queryByText('Shop FLUX Products')).toBeNull();
    expect(getByRole('button', { name: 'Design Market' })).toBeInTheDocument();
  });

  it('preserves the current destination when switching between the sidebar and mobile tabs', () => {
    const { getByRole, getByText, queryByRole } = render(<Welcome />);

    fireEvent.click(getByText('Follow Us'));
    act(() => useScreenStore.setState({ isMobile: true }));
    expect(queryByRole('navigation')).toBeNull();
    expect(getByText('Follow Us').closest('button')).toHaveAttribute('aria-current', 'page');

    act(() => useScreenStore.setState({ isMobile: false }));

    const community = within(getByRole('group', { name: 'Community' }));

    expect(community.getByRole('button', { current: 'page' })).toHaveAccessibleName('Follow Us');
  });

  it('should render correctly', async () => {
    const { container, getByText } = render(<Welcome />);

    expect(container).toMatchSnapshot();
    expect(window.homePage).toBe('#/studio/welcome');

    fireEvent.click(getByText('Open'));
    expect(mockImportImage).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('New Project'));
    expect(mockClearScene).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Ask Beamy'));
    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Design Market'));
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenNthCalledWith(1, 'https://dmkt.io');

    fireEvent.click(getByText('Shop FLUX Products'));
    expect(mockOpen).toHaveBeenCalledTimes(2);
    expect(mockOpen).toHaveBeenNthCalledWith(2, 'https://shop.flux3dp.com/');
  });

  it('should render correctly in web', () => {
    mockIsWeb.mockReturnValue(true);

    const { container, getByText } = render(<Welcome />);

    expect(container).toMatchSnapshot();
    expect(window.homePage).toBe('#/studio/welcome');

    fireEvent.click(getByText('New Project'));
    expect(mockClearScene).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Ask Beamy'));
    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Design Market'));
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenNthCalledWith(1, 'https://dmkt.io');

    fireEvent.click(getByText('Shop FLUX Products'));
    expect(mockOpen).toHaveBeenCalledTimes(2);
    expect(mockOpen).toHaveBeenNthCalledWith(2, 'https://shop.flux3dp.com/');
  });

  it('should render correctly in mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const { container, getByRole, getByText } = render(<Welcome />);

    expect(container).toMatchSnapshot();
    // the header buttons are icon-only on mobile, so they carry their names as labels
    expect(getByRole('button', { name: 'Open' })).toHaveAttribute('title', 'Open');
    expect(getByRole('button', { name: 'New Project' })).toHaveAttribute('title', 'New Project');
    expect(window.homePage).toBe('#/studio/welcome');

    fireEvent.click(getByText('Ask Beamy'));
    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Design Market'));
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenNthCalledWith(1, 'https://dmkt.io');

    fireEvent.click(getByText('Shop'));
    expect(mockOpen).toHaveBeenCalledTimes(2);
    expect(mockOpen).toHaveBeenNthCalledWith(2, 'https://shop.flux3dp.com/');
  });

  it('should show the project templates in the Templates tab, after My Cloud', () => {
    const { container, getByText, queryByTestId } = render(<Welcome />);
    const menuItems = Array.from(container.querySelectorAll('nav button')).map(({ id }) => id);

    expect(menuItems.indexOf('welcome-tab-templates')).toBe(menuItems.indexOf('welcome-tab-my-cloud') + 1);
    expect(queryByTestId('mock-welcome-templates')).toBeNull();

    fireEvent.click(getByText('Templates'));

    expect(queryByTestId('mock-welcome-templates')).not.toBeNull();
    // the catalog starts at the top of the tab: Start and promotions stay on Recent Files
    expect(container.querySelector('mock-start-section')).toBeNull();
    expect(container.querySelector('mock-banners')).toBeNull();
  });

  describe('Recent Files, the home tab', () => {
    const blocksInOrder = (container: HTMLElement) =>
      Array.from(
        container.querySelectorAll(
          'mock-start-section, mock-tab-recent-files, [data-testid="mock-machine-templates"], mock-banners',
        ),
      ).map((element) => element.getAttribute('data-testid') ?? element.tagName.toLowerCase());

    it('greets someone new with Start above their (empty) files, and promotions last', () => {
      const { container } = render(<Welcome />);

      expect(blocksInOrder(container)).toEqual(['mock-start-section', 'mock-tab-recent-files', 'mock-banners']);
    });

    it('shows files first to someone with a machine, then templates for it, then promotions', () => {
      mockUseWelcomeAudience.mockReturnValue({ hasMachine: true, isNewcomer: false });

      const { container } = render(<Welcome />);

      expect(blocksInOrder(container)).toEqual(['mock-tab-recent-files', 'mock-machine-templates', 'mock-banners']);
    });

    it('drops Start for someone with files but no machine, with no machine to pick templates for', () => {
      mockUseWelcomeAudience.mockReturnValue({ hasMachine: false, isNewcomer: false });

      const { container } = render(<Welcome />);

      expect(blocksInOrder(container)).toEqual(['mock-tab-recent-files', 'mock-banners']);
    });

    it('keeps promotions at the end on mobile too', () => {
      useScreenStore.setState({ isMobile: true });

      const { container } = render(<Welcome />);

      expect(blocksInOrder(container)).toEqual(['mock-start-section', 'mock-tab-recent-files', 'mock-banners']);
    });

    it.each(['My Cloud', 'Templates', 'Help Center', 'Follow Us'])(
      'leaves Start, the machine templates and promotions out of %s',
      (tab) => {
        mockUseWelcomeAudience.mockReturnValue({ hasMachine: true, isNewcomer: false });

        const { container, getByText, queryByTestId } = render(<Welcome />);

        fireEvent.click(getByText(tab));
        expect(container.querySelector('mock-start-section')).toBeNull();
        expect(queryByTestId('mock-machine-templates')).toBeNull();
        expect(container.querySelector('mock-banners')).toBeNull();
      },
    );

    it('opens the whole catalog from Show all', () => {
      mockUseWelcomeAudience.mockReturnValue({ hasMachine: true, isNewcomer: false });

      const { container, getByTestId, getByText } = render(<Welcome />);

      fireEvent.click(getByText('mock-show-all'));
      expect(getByTestId('mock-welcome-templates')).toBeInTheDocument();
      expect(container.querySelector('#welcome-tab-templates')).toHaveClass('active');
      expect(sessionStorage.getItem('welcome-last-tab')).toBe('templates');
    });
  });

  it('should keep Beamy mounted but hidden after switching to another tab', () => {
    const { container, getByText } = render(<Welcome />);

    expect(container.querySelector('mock-chat')).toBeNull();

    fireEvent.click(getByText('Ask Beamy'));

    const chat = queryRequired(container, 'mock-chat');

    expect(chat).not.toBeNull();
    expect(chat.parentElement).not.toHaveAttribute('hidden');

    fireEvent.click(getByText('Help Center'));
    expect(container.querySelectorAll('mock-chat')).toHaveLength(1);
    expect(container.querySelector('mock-chat')).toBe(chat);
    expect(chat.parentElement).toHaveAttribute('hidden');
    expect(container.querySelector('mock-tab-help-center')).not.toBeNull();

    fireEvent.click(getByText('Ask Beamy'));
    expect(container.querySelector('mock-chat')).toBe(chat);
    expect(chat.parentElement).not.toHaveAttribute('hidden');
    expect(container.querySelector('mock-tab-help-center')).toBeNull();
  });

  describe('Recent Files on the web', () => {
    beforeEach(() => mockIsWeb.mockReturnValue(true));

    it('lists Recent Files first but lands on My Cloud with a machine, with the browser-copy notice on top', () => {
      setMachine(true);
      mockUseWelcomeAudience.mockReturnValue({ hasMachine: true, isNewcomer: false });

      const { container, getByTestId, getByText } = render(<Welcome />);

      expect(getByText('Recent Files')).toBeInTheDocument();
      expect(container.querySelector('#welcome-tab-recent-files')).toBe(container.querySelector('nav button'));
      expect(container.querySelector('mock-tab-my-cloud')).not.toBeNull();
      expect(container.querySelector('mock-browser-recent-files')).toBeNull();

      const notice = getByTestId('mock-welcome-notice');

      expect(notice.compareDocumentPosition(container.querySelector('mock-tab-my-cloud')!)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(notice).toHaveAttribute('data-recent-open', 'false');
      expect(container.querySelector('mock-start-section')).toBeNull();
    });

    it('lands someone without a machine on Recent Files, with the browser-copy notice above Start', () => {
      const { container, getByTestId } = render(<Welcome />);

      expect(container.querySelector('mock-browser-recent-files')).not.toBeNull();

      const notice = getByTestId('mock-welcome-notice');

      expect(notice.compareDocumentPosition(container.querySelector('mock-start-section')!)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(notice).toHaveAttribute('data-recent-open', 'true');
    });

    it('lands on Recent Files once there is a draft or copies are kept, unless another tab was picked', () => {
      setMachine(true);

      const { container, getByTestId, getByText } = render(<Welcome />);

      expect(container.querySelector('mock-tab-my-cloud')).not.toBeNull();

      act(() => mockLandingSelect!());
      expect(container.querySelector('mock-browser-recent-files')).not.toBeNull();
      expect(container.querySelector('mock-tab-recent-files')).toBeNull();
      expect(getByTestId('mock-welcome-notice')).toHaveAttribute('data-recent-open', 'true');

      fireEvent.click(getByText('Help Center'));
      act(() => mockLandingSelect!());
      expect(container.querySelector('mock-tab-help-center')).not.toBeNull();
    });
  });

  // 10-10: coming back to the page (the web reloads it on Home) restores the tab picked in this session
  describe('the last tab picked in this session', () => {
    it.each([
      ['web with a machine', true, true, 'mock-tab-my-cloud'],
      ['web without one', true, false, 'mock-browser-recent-files'],
      ['desktop', false, true, 'mock-tab-recent-files'],
    ])('%s: a first visit opens the default tab', (_, web, hasMachine, defaultTab) => {
      mockIsWeb.mockReturnValue(web);
      setMachine(hasMachine);

      const { container } = render(<Welcome />);

      expect(container.querySelector(defaultTab)).not.toBeNull();
    });

    it('comes back when the page is shown again, and the Recent Files landing does not override it', () => {
      mockIsWeb.mockReturnValue(true);

      const { getByText, unmount } = render(<Welcome />);

      fireEvent.click(getByText('Help Center'));
      unmount();

      const { container } = render(<Welcome />);

      expect(container.querySelector('mock-tab-help-center')).not.toBeNull();
      act(() => mockLandingSelect!());
      expect(container.querySelector('mock-tab-help-center')).not.toBeNull();
      expect(container.querySelector('mock-browser-recent-files')).toBeNull();
    });

    it('the default tab and the Recent Files landing are not remembered', () => {
      mockIsWeb.mockReturnValue(true);

      const { unmount } = render(<Welcome />);

      act(() => mockLandingSelect!());
      unmount();
      expect(sessionStorage.getItem('welcome-last-tab')).toBeNull();
    });

    it('a request to open a tab (Help > FLUX 101) wins and is remembered', () => {
      mockIsWeb.mockReturnValue(false);

      const { getByText, unmount } = render(<Welcome />);

      fireEvent.click(getByText('Help Center'));
      unmount();

      const { container } = render(<Welcome />);

      act(() => {
        eventEmitterFactory.createEventEmitter('welcome').emit('select-tab', 'flux-101');
      });
      expect(container.querySelector('mock-tab-flux-101')).not.toBeNull();
      expect(sessionStorage.getItem('welcome-last-tab')).toBe('flux-101');
    });

    it('ignores a stored value that is not a tab of the page', () => {
      sessionStorage.setItem('welcome-last-tab', 'dmkt');
      mockIsWeb.mockReturnValue(true);
      setMachine(true);

      const { container } = render(<Welcome />);

      expect(container.querySelector('mock-tab-my-cloud')).not.toBeNull();
    });
  });

  it('keeps the native Recent Files tab first and selected in the desktop app', () => {
    mockIsWeb.mockReturnValue(false);

    const { container, queryByTestId } = render(<Welcome />);

    expect(container.querySelector('mock-tab-recent-files')).not.toBeNull();
    expect(container.querySelector('mock-browser-recent-files')).toBeNull();
    expect(queryByTestId('mock-welcome-notice')).toBeNull();
  });

  it('should show a Preferences button before Open on the web', () => {
    mockIsWeb.mockReturnValue(true);

    const { getByRole } = render(<Welcome />);
    const preferences = getByRole('button', { name: 'Preferences' });

    expect(preferences).toHaveAttribute('aria-haspopup', 'dialog');
    expect(
      preferences.compareDocumentPosition(getByRole('button', { name: /Open/ })) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.click(preferences);
    expect(mockShowSettingsModal).toHaveBeenCalledTimes(1);

    // focus goes back to the button once the dialog closes
    jest.useFakeTimers();
    mockShowSettingsModal.mock.calls[0][2]();
    jest.runAllTimers();
    jest.useRealTimers();
    expect(preferences).toHaveFocus();
  });

  it('should not show a Preferences button in the desktop app', () => {
    mockIsWeb.mockReturnValue(false);

    const { queryByRole } = render(<Welcome />);

    expect(queryByRole('button', { name: 'Preferences' })).toBeNull();
  });

  it('should open a file dropped on the page', () => {
    const { container } = render(<Welcome />);
    const page = queryRequired(container, ':scope > *');
    const file = new File(['<svg />'], 'a.svg', { type: 'image/svg+xml' });

    expect(fireEvent.dragOver(page, { dataTransfer: { types: ['Files'] } })).toBe(false);

    expect(fireEvent.drop(page, { dataTransfer: { files: [file], types: ['Files'] } })).toBe(false);
    expect(mockSetFileInAnotherTab).toHaveBeenCalledTimes(1);
    expect(mockSetFileInAnotherTab).toHaveBeenCalledWith({ data: file, type: 'normal' });
  });

  it('should ignore drags without files', () => {
    const { container } = render(<Welcome />);
    const page = queryRequired(container, ':scope > *');

    expect(fireEvent.dragOver(page, { dataTransfer: { types: ['text/plain'] } })).toBe(true);
    expect(fireEvent.drop(page, { dataTransfer: { files: [], types: ['text/plain'] } })).toBe(true);
    expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();
  });

  describe('after first-run setup on desktop', () => {
    beforeEach(() => {
      storage.set('open-editor-after-setup', true);
      mockCheckTabCount.mockReturnValue(true);
    });

    afterEach(() => {
      storage.removeAt('open-editor-after-setup');
    });

    it('opens one editor tab and consumes the flag', () => {
      const { unmount } = render(<Welcome />);

      expect(mockAddNewTab).toHaveBeenCalledTimes(1);
      expect(storage.get('open-editor-after-setup')).toBeUndefined();

      unmount();
      render(<Welcome />);
      expect(mockAddNewTab).toHaveBeenCalledTimes(1);
    });

    it('opens no tab when the tab limit is reached', () => {
      mockCheckTabCount.mockReturnValue(false);
      render(<Welcome />);

      expect(mockCheckTabCount).toHaveBeenCalledTimes(1);
      expect(mockAddNewTab).not.toHaveBeenCalled();
      expect(storage.get('open-editor-after-setup')).toBeUndefined();
    });

    it('opens no tab on web', () => {
      mockIsWeb.mockReturnValue(true);
      render(<Welcome />);

      expect(mockAddNewTab).not.toHaveBeenCalled();
    });
  });

  it('opens no editor tab without the flag', () => {
    render(<Welcome />);

    expect(mockCheckTabCount).not.toHaveBeenCalled();
    expect(mockAddNewTab).not.toHaveBeenCalled();
  });

  it('should redirect to editor correctly', () => {
    mockGetIsWelcomeTab.mockReturnValue(false);
    render(<Welcome />);
    expect(window.location.hash).toBe('#/studio/beambox');
  });
});
