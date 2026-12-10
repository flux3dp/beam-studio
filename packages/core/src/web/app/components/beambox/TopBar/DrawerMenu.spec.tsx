import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { MenuEvents } from '@core/app/constants/ipcEvents';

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
