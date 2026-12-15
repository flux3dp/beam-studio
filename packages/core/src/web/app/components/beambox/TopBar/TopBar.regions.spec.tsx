import React from 'react';

import { render } from '@testing-library/react';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useScreenStore } from '@core/app/stores/screenStore';
import { CanvasContext } from '@core/app/contexts/CanvasContext';

const mockGetIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockGetIsWeb());
jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { register: () => () => {} } }));
jest.mock('@core/helpers/check-software', () => () => true);
jest.mock('@core/app/components/beambox/RightPanel/contexts/ObjectPanelController', () => ({
  updateActiveKey: jest.fn(),
}));

jest.mock('@core/app/stores/globalPreferenceStore');
jest.mock('./StandardToolbar', () => ({ layout }: { layout: string }) => (
  <div aria-label="Standard Toolbar" data-layout={layout} role="toolbar" />
));
jest.mock('./SymbolEditControls', () => () => <div>SymbolEditControls</div>);
jest.mock('./AutoFocusButton', () => () => <button type="button">AutoFocus</button>);
jest.mock('./CommonTools', () => () => <div>CommonTools</div>);
jest.mock('./DocumentButton', () => () => <button type="button">Document</button>);
jest.mock('./DrawerMenu', () => () => <button type="button">DrawerMenu</button>);
jest.mock('./FileName', () => () => <div>FileName</div>);
jest.mock('./FrameButton', () => () => <button type="button">Frame</button>);
jest.mock('./GoButton', () => () => <button type="button">Go</button>);
jest.mock('./Menu', () => () => <button type="button">Menu</button>);
jest.mock('./PathPreviewButton', () => () => <button type="button">PathPreview</button>);
jest.mock('./SelectMachineButton', () => () => <button type="button">SelectMachine</button>);
jest.mock('./tabs/Tabs', () => () => <div>Tabs</div>);
jest.mock('./TopBarHints', () => () => <div>TopBarHints</div>);
jest.mock('./WelcomePageButton', () => () => <button type="button">Welcome</button>);

import TopBar from './TopBar';

const renderTopBar = () =>
  render(
    <CanvasContext value={{ currentUser: null, hasUnsavedChange: false, setSelectedDevice: jest.fn() } as any}>
      <TopBar />
    </CanvasContext>,
  );

describe('TopBar landmark', () => {
  it.each([
    [true, false, false],
    [true, false, true],
    [false, false, false],
    [true, true, true],
    [false, true, false],
    [false, false, true],
  ])('toolbar layout for enabled=%s, phone=%s, web=%s', (enabled, phone, web) => {
    mockGetIsWeb.mockReturnValue(web);
    useScreenStore.setState({ isMobile: phone });
    useGlobalPreferenceStore.setState({ standard_toolbar: enabled });

    const { queryByRole } = renderTopBar();

    if (enabled && !phone) expect(queryByRole('toolbar')).toHaveAttribute('data-layout', web ? 'web' : 'desktop');
    else expect(queryByRole('toolbar')).toBeNull();

    useScreenStore.setState({ isMobile: false });
    useGlobalPreferenceStore.setState({ standard_toolbar: false });
  });

  it('names the bar and the web menu trigger as the Editor banner', () => {
    mockGetIsWeb.mockReturnValue(true);

    const { getByRole } = renderTopBar();
    const banner = getByRole('banner', { name: 'Editor' });

    expect(banner.tagName).toBe('HEADER');
    // the wrapper draws no box, so the layout is the one before the landmark
    expect(banner).toHaveClass('banner');
    expect(banner).toContainElement(getByRole('button', { name: 'Menu' }));
    expect(banner).toContainElement(getByRole('button', { name: 'Go' }));
    expect(banner).not.toHaveTextContent('TopBarHints');
  });

  it('is the banner in the desktop app as well', () => {
    mockGetIsWeb.mockReturnValue(false);

    const { getByRole } = renderTopBar();

    expect(getByRole('banner', { name: 'Editor' })).toHaveTextContent('Tabs');
  });
});

// 92-43: the web main menu sits at the far left of the bar, so it comes first in the keyboard order
describe('TopBar main menu keyboard order', () => {
  afterEach(() => {
    useScreenStore.setState({ isMobile: false });
    useGlobalPreferenceStore.setState({ standard_toolbar: false });
  });

  const buttonNames = (banner: HTMLElement) =>
    Array.from(banner.querySelectorAll('button')).map((button) => button.textContent);

  it.each([
    ['web', false, false, 'Menu'],
    ['web with the compatibility toolbar', false, true, 'Menu'],
    ['phone web', true, false, 'DrawerMenu'],
  ])('%s: the menu trigger is the first button, before the bar', (_, phone, toolbar, trigger) => {
    mockGetIsWeb.mockReturnValue(true);
    useScreenStore.setState({ isMobile: phone });
    useGlobalPreferenceStore.setState({ standard_toolbar: toolbar });

    const { container, getByRole, getByTestId } = renderTopBar();
    const banner = getByRole('banner', { name: 'Editor' });

    expect(buttonNames(banner)[0]).toBe(trigger);

    const names = buttonNames(banner);
    const start = names.indexOf('PathPreview');

    expect(names.slice(start, start + 6)).toEqual([
      'PathPreview',
      'Document',
      'SelectMachine',
      'AutoFocus',
      'Frame',
      'Go',
    ]);
    // the bar itself keeps the same content, the menu container stays outside it
    expect(getByTestId('top-bar-menu').nextElementSibling).toBe(container.querySelector('.top-bar'));
    expect(container.querySelector('.top-bar')).not.toContainElement(getByTestId('top-bar-menu'));
  });

  it('the desktop app has no web menu, so the bar comes first', () => {
    mockGetIsWeb.mockReturnValue(false);

    const { container, queryByTestId } = renderTopBar();

    expect(queryByTestId('top-bar-menu')).toBeNull();
    expect(container.querySelector('header')!.firstElementChild).toBe(container.querySelector('.top-bar'));
  });
});
