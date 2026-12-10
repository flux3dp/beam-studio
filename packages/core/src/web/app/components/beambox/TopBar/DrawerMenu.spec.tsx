import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { MenuEvents } from '@core/app/constants/ipcEvents';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { MenuNode } from './useMenuData';

// the real menu data by default; the machine list tests feed their own tree
const mockUseMenuData = jest.fn();

jest.mock('./useMenuData', () => ({
  __esModule: true,
  default: (...args: any[]) => mockUseMenuData(...args),
}));

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: (selector: (state: Record<string, boolean>) => unknown) => selector({}),
}));

// a reactive store, the shared documentStore mock does not notify subscribers
jest.mock('@core/app/stores/documentStore', () => {
  const { create } = jest.requireActual('zustand');

  return { useDocumentStore: create(() => ({ workarea: 'fbb2' })) };
});

// the real config loads every generator dialog
jest.mock('@core/app/components/Generators/generators.config', () => {
  const all = [
    ['box', 'box_generator'],
    ['code', 'code_generator'],
    ['puzzle', 'puzzle_generator'],
    ['keychain', 'keychain_generator'],
    ['stamp', 'stamp_generator'],
    ['material-test', 'material_test_generator'],
  ].map(([id, titleKey]) => ({ id, titleKey }));

  return {
    getGeneratorMenuId: (id: string) => `GENERATOR_${id.toUpperCase().replaceAll('-', '_')}`,
    getGenerators: ({ isInnerEngraving }: { isInnerEngraving?: boolean }) => (isInnerEngraving ? all.slice(-1) : all),
  };
});

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => true }));
jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { register: () => jest.fn() } }));
jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/implementations/browser', () => ({ open: jest.fn() }));
jest.mock('@core/implementations/communicator', () => ({ send: jest.fn() }));

const mockEmit = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: () => ({ emit: mockEmit, on: jest.fn(), removeListener: jest.fn() }),
}));

import { useDocumentStore } from '@core/app/stores/documentStore';
import { useMenuItemStatusStore } from '@core/app/stores/menuItemStatusStore';
import { INITIALLY_DISABLED_MENU_ITEMS } from '@core/helpers/menubar/menuItemStatus';

import DrawerMenu from './DrawerMenu';

const { default: actualUseMenuData } = jest.requireActual('./useMenuData');

beforeEach(() => {
  mockUseMenuData.mockReset();
  mockUseMenuData.mockImplementation(actualUseMenuData);
});

const openDrawer = () => {
  const result = render(<DrawerMenu />);

  fireEvent.click(screen.getByTestId('drawer-menu-trigger'));

  return result;
};

describe('DrawerMenu', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useMenuItemStatusStore.getState().enable(INITIALLY_DISABLED_MENU_ITEMS);
    act(() => useDocumentStore.setState({ workarea: 'fbb2' }));
  });

  test('goes back to the nearest shown parent when the open branch is hidden', () => {
    openDrawer();
    fireEvent.click(screen.getByText('File'));
    fireEvent.click(screen.getByText('Examples'));
    fireEvent.click(screen.getByText('Material Test'));
    expect(screen.getByText('Material Line Test')).toBeInTheDocument();

    // Promark has no material test examples
    act(() => useDocumentStore.setState({ workarea: 'fpm1' }));
    expect(screen.queryByText('Material Line Test')).not.toBeInTheDocument();
    expect(screen.getByText('Example Files')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Examples' })).toBeInTheDocument();
  });

  test('an item emits its action after the drawer closes', async () => {
    openDrawer();
    fireEvent.click(screen.getByText('View'));
    fireEvent.click(screen.getByText('Zoom In'));

    await waitFor(() =>
      expect(mockEmit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, expect.objectContaining({ id: 'ZOOM_IN' })),
    );
  });
});

describe('DrawerMenu accessibility', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useMenuItemStatusStore.getState().enable(INITIALLY_DISABLED_MENU_ITEMS);
    act(() => useDocumentStore.setState({ workarea: 'fbb2' }));
  });

  test('the trigger is a named button that reports the drawer state', () => {
    render(<DrawerMenu />);

    const trigger = screen.getByRole('button', { name: 'Main menu' });

    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  test('the trigger keeps its test id and its logo is decorative', () => {
    render(<DrawerMenu />);

    const trigger = screen.getByRole('button', { name: 'Main menu' });

    expect(trigger).toBe(screen.getByTestId('drawer-menu-trigger'));
    expect(trigger.querySelector('.trigger-logo')).toHaveAttribute('aria-hidden', 'true');
  });

  test('rows are buttons, disabled ones are disabled, and the close button is named', () => {
    useMenuItemStatusStore.getState().disable(['DUPLICATE']);
    openDrawer();

    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('button', { name: 'Duplicate' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Paste' })).toBeEnabled();
  });

  test('checkbox rows expose their state', () => {
    openDrawer();
    fireEvent.click(screen.getByRole('button', { name: 'View' }));

    expect(screen.getByRole('button', { name: 'Show Rulers' })).toHaveAttribute('aria-pressed', 'false');
  });

  test('a submenu row is a focusable native button that navigates into the submenu', () => {
    openDrawer();

    const fileRow = screen.getByRole('button', { name: 'File' });

    // a native <button type="button"> gets Enter / Space activation from the browser
    expect(fileRow.tagName).toBe('BUTTON');
    expect(fileRow).toHaveAttribute('type', 'button');
    fileRow.focus();
    expect(fileRow).toHaveFocus();
    fireEvent.click(fileRow);
    expect(screen.getByRole('button', { name: 'Examples' })).toBeInTheDocument();
  });

  test('closing returns focus to the trigger', async () => {
    openDrawer();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Main menu' })).toHaveFocus());
  });
});

const makeMachine = (name: string, serial: string): MenuNode => {
  const device = { name, serial, uuid: `uuid-${serial}` } as IDeviceInfo;

  return {
    children: [{ device, id: 'DASHBOARD', label: 'Dashboard', type: 'item' }],
    device,
    id: serial,
    label: name,
    type: 'submenu',
  };
};

const makeMenu = (machines: MenuNode[]): MenuNode[] => [
  {
    children: [
      { id: 'ADD_NEW_MACHINE', label: 'Add Machine…', type: 'item' },
      { id: 'NETWORK_TESTING', label: 'Network Test', type: 'item' },
      ...(machines.length ? [{ type: 'divider' as const }] : []),
      ...machines,
    ],
    label: 'Machines',
    type: 'submenu',
  },
];

describe('DrawerMenu machine list', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('a reordered machine list keeps the machine being browsed', () => {
    const alpha = makeMachine('Alpha', 'SA');
    const beta = makeMachine('Beta', 'SB');

    mockUseMenuData.mockReturnValue(makeMenu([alpha, beta]));

    const { getByTestId, getByText, queryByText, rerender } = render(<DrawerMenu />);

    fireEvent.click(getByTestId('drawer-menu-trigger'));
    fireEvent.click(getByText('Machines'));
    fireEvent.click(getByText('Beta'));
    expect(getByText('Dashboard')).toBeInTheDocument();

    // Alpha disappears, Beta moves up to Alpha's former row
    mockUseMenuData.mockReturnValue(makeMenu([makeMachine('Beta', 'SB'), makeMachine('Gamma', 'SG')]));
    rerender(<DrawerMenu />);

    expect(getByText('Beta')).toBeInTheDocument();
    expect(getByText('Dashboard')).toBeInTheDocument();
    expect(queryByText('Gamma')).not.toBeInTheDocument();
  });

  test('the machine being browsed disappears: back to the machine list, nothing dispatched', () => {
    mockUseMenuData.mockReturnValue(makeMenu([makeMachine('Alpha', 'SA'), makeMachine('Beta', 'SB')]));

    const { getByTestId, getByText, queryByText, rerender } = render(<DrawerMenu />);

    fireEvent.click(getByTestId('drawer-menu-trigger'));
    fireEvent.click(getByText('Machines'));
    fireEvent.click(getByText('Beta'));
    expect(getByText('Dashboard')).toBeInTheDocument();

    mockUseMenuData.mockReturnValue(makeMenu([makeMachine('Alpha', 'SA')]));
    rerender(<DrawerMenu />);

    expect(queryByText('Dashboard')).not.toBeInTheDocument();
    expect(getByText('Alpha')).toBeInTheDocument();
    expect(getByText('Network Test')).toBeInTheDocument();
    expect(mockEmit).not.toHaveBeenCalled();
  });
});

describe('DrawerMenu external links', () => {
  test('rows that leave the app carry the mark and the description', () => {
    openDrawer();
    fireEvent.click(screen.getByRole('button', { name: 'Help' }));

    const helpCenter = screen.getByRole('button', { name: 'Help Center' });

    expect(helpCenter.querySelector('.anticon-export')).toBeInTheDocument();
    expect(helpCenter).toHaveAccessibleDescription('Opens in a new tab or window');

    const followUs = screen.getByRole('button', { name: 'Follow Us' });

    expect(followUs.querySelector('.anticon-export')).not.toBeInTheDocument();
    expect(followUs).not.toHaveAttribute('aria-describedby');
  });
});
