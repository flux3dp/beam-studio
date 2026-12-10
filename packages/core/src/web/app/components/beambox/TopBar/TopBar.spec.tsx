import React from 'react';

import { render } from '@testing-library/react';

import { CanvasContext } from '@core/app/contexts/CanvasContext';

const mockGetIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockGetIsWeb());
jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { register: () => () => {} } }));
jest.mock('@core/helpers/check-software', () => () => true);
jest.mock('@core/app/components/beambox/RightPanel/contexts/ObjectPanelController', () => ({
  updateActiveKey: jest.fn(),
}));
jest.mock('@core/app/contexts/TopBarHintsContext', () => ({
  TopBarHintsContextProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('./AutoFocusButton', () => () => <button type="button">AutoFocus</button>);
jest.mock('./CommonTools', () => () => <div>CommonTools</div>);
jest.mock('./DocumentButton', () => () => <button type="button">Document</button>);
jest.mock('./DrawerMenu', () => () => <button type="button">DrawerMenu</button>);
jest.mock('./FileName', () => () => <div>FileName</div>);
jest.mock('./FrameButton', () => () => <button type="button">Frame</button>);
jest.mock('./GoButton', () => () => <button type="button">Go</button>);
jest.mock('./MaintenanceButton', () => () => <button type="button">Maintenance</button>);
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
  it('names the bar, its hints and the web menu trigger as the Editor banner', () => {
    mockGetIsWeb.mockReturnValue(true);

    const { getByRole } = renderTopBar();
    const banner = getByRole('banner', { name: 'Editor' });

    expect(banner.tagName).toBe('HEADER');
    // the wrapper draws no box, so the layout is the one before the landmark
    expect(banner).toHaveClass('banner');
    expect(banner).toContainElement(getByRole('button', { name: 'Menu' }));
    expect(banner).toContainElement(getByRole('button', { name: 'Go' }));
    expect(banner).toHaveTextContent('TopBarHints');
  });

  it('is the banner in the desktop app as well', () => {
    mockGetIsWeb.mockReturnValue(false);

    const { getByRole } = renderTopBar();

    expect(getByRole('banner', { name: 'Editor' })).toHaveTextContent('Tabs');
  });
});
