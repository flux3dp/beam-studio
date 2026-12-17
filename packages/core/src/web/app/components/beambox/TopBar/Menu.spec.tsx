import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { MenuEvents } from '@core/app/constants/ipcEvents';
import { __setMockOS } from '@mocks/@core/helpers/getOS';

const defaultGlobalPreference = {
  'anti-aliasing': true,
  arrange_buttons: true,
  auto_align: true,
  'enable-uv-print-file': true,
  show_grids: true,
  show_rulers: true,
  snap_to_object_center: true,
  standard_toolbar: false,
  use_layer_color: true,
  zoom_with_window: true,
};
const mockGlobalPreference = { ...defaultGlobalPreference };
const mockUseGlobalPreferenceStore = jest.fn();

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: mockUseGlobalPreferenceStore,
}));

const open = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open,
}));

const mockRegister = jest.fn();
const mockUnregister = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    register: mockRegister,
  },
}));

const emit = jest.fn();
const on = jest.fn();
const removeListener = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: () => ({
    emit,
    on,
    removeListener,
  }),
}));

jest.mock('@core/helpers/system-helper', () => ({
  isMac: jest.fn(() => true),
}));

// a reactive store, the shared documentStore mock does not notify subscribers
jest.mock('@core/app/stores/documentStore', () => {
  const { create } = jest.requireActual('zustand');

  return { useDocumentStore: create(() => ({ workarea: 'fbb1b' })) };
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

const mockIsInnerEngraving = jest.fn(() => false);

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  useInnerEngravingActive: () => mockIsInnerEngraving(),
}));

const mockIsUvDev = jest.fn(() => false);

jest.mock('@core/helpers/is-dev', () => ({
  __esModule: true,
  ...jest.requireActual('@core/helpers/is-dev'),
  isUvDev: () => mockIsUvDev(),
}));

jest.mock('@core/app/stores/screenStore', () => ({
  useIsMobile: () => false,
}));

__setMockOS('MacOS');

import { useDocumentStore } from '@core/app/stores/documentStore';
import { useMenuItemStatusStore } from '@core/app/stores/menuItemStatusStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import { INITIALLY_DISABLED_MENU_ITEMS } from '@core/helpers/menubar/menuItemStatus';
import { isMac } from '@core/helpers/system-helper';

import Menu from './Menu';
import { hideExamples } from './useMenuData';

const getMenuRow = (label: HTMLElement) => {
  const row = label.closest('li');

  if (!row) throw new Error(`Missing menu row for "${label.textContent}"`);

  return row;
};

describe('should render correctly', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(isMac).mockReturnValue(true);
    Object.assign(mockGlobalPreference, defaultGlobalPreference);
    mockUseGlobalPreferenceStore.mockImplementation((selector) => selector(mockGlobalPreference));
    mockRegister.mockReturnValue(mockUnregister);
  });

  test('the menu trigger is a named button', () => {
    const { getByRole, getByText } = render(<Menu email={undefined} />);
    const button = getByRole('button', { name: 'Main menu' });

    expect(button).toHaveAttribute('aria-haspopup', 'true');
    fireEvent.click(button);
    expect(getByText('Help')).toBeInTheDocument();
  });

  test('open the browser and reach the correct page', () => {
    mockUseGlobalPreferenceStore.mockReturnValue(true);

    const { container, getByRole, getByText } = render(<Menu email={undefined} />);

    expect(container).toMatchSnapshot();

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Help'));
    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Help Center'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenNthCalledWith(1, 'https://helpcenter.flux3dp.com/');
  });

  test('Help opens Contact and community with Bug Report, which sends the BUG_REPORT action', () => {
    const { getByRole, getByText } = render(<Menu email={undefined} />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('Help'));

    const bugReport = getByText('Bug Report');

    expect(bugReport.previousElementSibling).toHaveClass('szh-menu__divider');

    fireEvent.click(bugReport);
    expect(open).not.toHaveBeenCalled();
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, { id: 'BUG_REPORT' });
  });

  test('Help > Keyboard Shortcuts opens the in-app reference instead of the browser', () => {
    const { getByRole, getByText } = render(<Menu email={undefined} />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('Help'));
    fireEvent.click(getByText('Keyboard shortcuts'));

    expect(open).not.toHaveBeenCalled();
    expect(emit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, { id: 'KEYBOARD_SHORTCUTS' });
  });

  test('links that leave the app are marked and described, other items are not', () => {
    const { getByRole, getByText } = render(<Menu email={undefined} />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('Help'));

    const helpCenter = getByRole('menuitem', { name: 'Help Center' });

    expect(helpCenter.querySelector('.anticon-export')).toBeInTheDocument();
    expect(helpCenter).toHaveAccessibleDescription('Opens in a new tab or window');

    const followUs = getByRole('menuitem', { name: 'Follow Us' });

    expect(followUs.querySelector('.anticon-export')).not.toBeInTheDocument();
    expect(followUs).not.toHaveAttribute('aria-describedby');
  });

  test('test checkbox menu item', () => {
    const keys = Object.keys(mockGlobalPreference);

    for (const key of keys) {
      mockGlobalPreference[key] = false;
    }

    // as if the editor page had attached the menu, otherwise the items are disabled
    useMenuItemStatusStore.getState().enable(INITIALLY_DISABLED_MENU_ITEMS);

    const { container, getByRole, getByText, rerender } = render(<Menu />);

    expect(container).toMatchSnapshot();

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('View'));
    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Show Rulers'));
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenNthCalledWith(1, MenuEvents.MenuClick, null, {
      id: 'SHOW_RULERS',
    });
    mockGlobalPreference.show_rulers = true;
    rerender(<Menu />);
    expect(container).toMatchSnapshot();
  });

  test('zoom actions are plain items, separated from the toggles', () => {
    useMenuItemStatusStore.getState().enable(INITIALLY_DISABLED_MENU_ITEMS);

    const { getByRole, getByText } = render(<Menu />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('View'));

    ['Zoom In', 'Zoom Out', 'Fit to Window', 'Zoom to Selection'].forEach((label) => {
      const item = getByText(label).closest('li');

      expect(item).toHaveAttribute('role', 'menuitem');
      expect(item).not.toHaveAttribute('aria-checked');
    });

    const autoFit = getMenuRow(getByText('Auto-fit on Resize'));

    expect(autoFit).toHaveAttribute('role', 'menuitemcheckbox');
    expect(autoFit.previousElementSibling).toHaveAttribute('role', 'separator');
    expect(getMenuRow(getByText('Fit to Window')).nextElementSibling).toBe(getMenuRow(getByText('Zoom to Selection')));
    expect(getMenuRow(getByText('Zoom to Selection')).nextElementSibling).toBe(autoFit.previousElementSibling);

    fireEvent.click(getByText('Zoom In'));
    expect(emit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, { id: 'ZOOM_IN' });
    fireEvent.click(getByText('Zoom to Selection'));
    expect(emit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, { id: 'ZOOM_TO_SELECTION' });
  });

  test('Edit has Delete right after Duplicate, following the selection status', () => {
    mockUseGlobalPreferenceStore.mockReturnValue(true);

    const { getByRole, getByText } = render(<Menu />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('Edit'));

    const deleteItem = getByText('Delete').closest('[role="menuitem"]');

    expect(getMenuRow(getByText('Duplicate')).nextElementSibling).toBe(deleteItem);
    // disabled until something is selected
    expect(deleteItem).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(getByText('Delete'));
    expect(emit).not.toHaveBeenCalled();

    act(() => useMenuItemStatusStore.getState().enable(['DELETE']));
    expect(deleteItem).not.toHaveAttribute('aria-disabled');
    fireEvent.click(getByText('Delete'));
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenNthCalledWith(1, MenuEvents.MenuClick, null, { id: 'DELETE' });
  });

  test('Edit has Select All after Delete, with display-only shortcut hints', () => {
    useMenuItemStatusStore.getState().disable(['SELECT_ALL']);

    const { getByRole, getByText } = render(<Menu />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('Edit'));

    const deleteItem = getMenuRow(getByText('Delete'));
    const selectAllItem = getMenuRow(getByText('Select All'));

    expect(deleteItem.nextElementSibling).toBe(selectAllItem);
    expect(selectAllItem.nextElementSibling).toHaveAttribute('role', 'separator');
    expect(selectAllItem.nextElementSibling?.nextElementSibling).toHaveTextContent('Group');
    expect(deleteItem).toHaveTextContent('Delete⌫');
    expect(selectAllItem).toHaveTextContent('Select All⌘A');

    // disabled until the editor attaches the menu
    expect(selectAllItem).toHaveAttribute('aria-disabled', 'true');
    act(() => useMenuItemStatusStore.getState().enable(['SELECT_ALL']));
    expect(selectAllItem).not.toHaveAttribute('aria-disabled');
    fireEvent.click(getByText('Select All'));
    expect(emit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, { id: 'SELECT_ALL' });

    fireEvent.click(getByText('View'));
    expect(getMenuRow(getByText('Fit to Window'))).toHaveTextContent('Fit to Window⌘0');
  });

  test('shortcut hints use Ctrl and Delete off macOS', () => {
    jest.mocked(isMac).mockReturnValue(false);

    const { getByRole, getByText } = render(<Menu />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('Edit'));
    expect(getMenuRow(getByText('Select All'))).toHaveTextContent('Select AllCtrl+A');
    expect(getMenuRow(getByText('Select All')).previousElementSibling).toHaveTextContent('DeleteDelete');

    fireEvent.click(getByText('View'));
    expect(getMenuRow(getByText('Fit to Window'))).toHaveTextContent('Fit to WindowCtrl+0');
  });

  test('disabled status follows menu item status store', () => {
    mockUseGlobalPreferenceStore.mockReturnValue(true);

    const { getByRole, getByText } = render(<Menu />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('Edit'));

    // DUPLICATE starts disabled, like `enabled: false` in the electron menu template
    expect(getByText('Duplicate').closest('[role="menuitem"]')).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(getByText('Duplicate'));
    expect(emit).not.toHaveBeenCalled();

    act(() => useMenuItemStatusStore.getState().enable(['DUPLICATE']));
    expect(getByText('Duplicate').closest('[role="menuitem"]')).not.toHaveAttribute('aria-disabled');

    fireEvent.click(getByText('Duplicate'));
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenNthCalledWith(1, MenuEvents.MenuClick, null, { id: 'DUPLICATE' });
  });

  test('submenu disabled status follows menu item status store', () => {
    mockUseGlobalPreferenceStore.mockReturnValue(true);

    const { getByRole, getByText } = render(<Menu />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('Edit'));

    expect(getByText('Image').closest('[role="menuitem"]')).toHaveAttribute('aria-disabled', 'true');

    act(() => useMenuItemStatusStore.getState().enable(['PHOTO_EDIT']));
    expect(getByText('Image').closest('[role="menuitem"]')).not.toHaveAttribute('aria-disabled');
  });

  test('Undo and Redo follow the canvas history', () => {
    useMenuItemStatusStore.getState().enable(INITIALLY_DISABLED_MENU_ITEMS);
    useHistoryStore.setState({ canRedo: false, canUndo: false });

    const { getByRole, getByText } = render(<Menu />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('Edit'));

    const undoItem = () => getByText('Undo').closest('[role="menuitem"]');
    const redoItem = () => getByText('Redo').closest('[role="menuitem"]');

    expect(undoItem()).toHaveAttribute('aria-disabled', 'true');
    expect(redoItem()).toHaveAttribute('aria-disabled', 'true');

    act(() => useHistoryStore.setState({ canRedo: true, canUndo: true }));
    expect(undoItem()).not.toHaveAttribute('aria-disabled');
    expect(redoItem()).not.toHaveAttribute('aria-disabled');

    // the menu item status rules (Welcome tab, ...) still win
    act(() => useMenuItemStatusStore.getState().disable(['UNDO']));
    expect(undoItem()).toHaveAttribute('aria-disabled', 'true');
    expect(redoItem()).not.toHaveAttribute('aria-disabled');

    act(() => useMenuItemStatusStore.getState().enable(['UNDO']));
    useHistoryStore.setState({ canRedo: false, canUndo: false });
  });

  describe('Examples follow the document work area', () => {
    const initialWorkarea = useDocumentStore.getState().workarea;

    afterEach(() => act(() => useDocumentStore.setState({ workarea: initialWorkarea })));

    const openExamples = () => {
      useMenuItemStatusStore.getState().enable(INITIALLY_DISABLED_MENU_ITEMS);

      const result = render(<Menu />);

      fireEvent.click(result.getByRole('button', { name: 'Main menu' }));
      fireEvent.click(result.getByText('File'));
      fireEvent.click(result.getByText('Examples'));

      return result;
    };

    test('Ador shows its own material tests and no line test', () => {
      act(() => useDocumentStore.setState({ workarea: 'ado1' }));

      const { getByText, queryByText } = openExamples();

      fireEvent.click(getByText('Material Test'));
      expect(getByText('Material Engraving Test')).toBeInTheDocument();
      expect(getByText('Material Cutting Test - Simple')).toBeInTheDocument();
      expect(queryByText('Material Line Test')).not.toBeInTheDocument();
    });

    test('Beambox II shows the line test', () => {
      act(() => useDocumentStore.setState({ workarea: 'fbb2' }));

      const { getByText } = openExamples();

      fireEvent.click(getByText('Material Test'));
      expect(getByText('Material Line Test')).toBeInTheDocument();
    });

    test('a work area change re-renders the mounted menu', () => {
      act(() => useDocumentStore.setState({ workarea: 'fbb2' }));
      useMenuItemStatusStore.getState().enable(INITIALLY_DISABLED_MENU_ITEMS);

      const { getByRole, getByText, queryByText } = render(<Menu />);

      act(() => useDocumentStore.setState({ workarea: 'ado1' }));
      fireEvent.click(getByRole('button', { name: 'Main menu' }));
      fireEvent.click(getByText('File'));
      fireEvent.click(getByText('Examples'));
      fireEvent.click(getByText('Material Test'));
      expect(getByText('Material Engraving Test - Classic')).toBeInTheDocument();
      expect(queryByText('Material Line Test')).not.toBeInTheDocument();
    });

    test('a submenu left without visible items is hidden', () => {
      const nodes = hideExamples(
        [
          {
            children: [
              { id: 'A', type: 'item' },
              { type: 'divider' },
              { children: [{ id: 'B', type: 'item' }], label: 'Nested', type: 'submenu' },
            ],
            label: 'Parent',
            type: 'submenu',
          },
        ],
        new Set(['B']),
      );

      expect(nodes[0].visible).toBeUndefined();
      expect(nodes[0].children?.[2].visible).toBe(false);
      expect(nodes[0].children?.[2].children?.[0].visible).toBe(false);
      expect(hideExamples(nodes, new Set(['A', 'B']))[0].visible).toBe(false);
    });

    test('Promark has no Material Test submenu', () => {
      act(() => useDocumentStore.setState({ workarea: 'fpm1' }));

      const { getByText, queryByText } = openExamples();

      expect(getByText('Example Files')).toBeInTheDocument();
      expect(queryByText('Material Test')).not.toBeInTheDocument();
    });
  });

  describe('Tools > Generators', () => {
    const openTools = () => {
      const result = render(<Menu />);

      fireEvent.click(result.getByRole('button', { name: 'Main menu' }));
      fireEvent.click(result.getByText('Tools'));

      return result;
    };

    afterEach(() => {
      mockIsInnerEngraving.mockReturnValue(false);
      mockIsUvDev.mockReturnValue(false);
    });

    test('lists the six generators after Print and Cut, each sending its own action', () => {
      useMenuItemStatusStore.getState().enable(INITIALLY_DISABLED_MENU_ITEMS);

      const { getByRole, getByText } = openTools();
      const generatorsSubmenu = getMenuRow(getByText('Generators'));

      expect(getMenuRow(getByText('Print and Cut')).nextElementSibling).toBe(generatorsSubmenu);
      fireEvent.click(getByText('Generators'));

      const labels = Array.from(getByRole('menu', { name: 'Generators' }).querySelectorAll('[role="menuitem"]')).map(
        (item) => item.textContent,
      );

      expect(labels).toEqual([
        'Box Generator',
        'QR & Barcode Generator',
        'Puzzle Generator',
        'Keychain Generator',
        'Stamp Generator',
        'Material Test Generator',
      ]);

      fireEvent.click(getByText('Material Test Generator'));
      expect(emit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, { id: 'GENERATOR_MATERIAL_TEST' });
    });

    test('the items are disabled outside the editor', () => {
      useMenuItemStatusStore.getState().disable(['GENERATOR_BOX']);

      const { getByText } = openTools();

      fireEvent.click(getByText('Generators'));
      expect(getByText('Box Generator').closest('[role="menuitem"]')).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(getByText('Box Generator'));
      expect(emit).not.toHaveBeenCalled();
      useMenuItemStatusStore.getState().enable(['GENERATOR_BOX']);
    });

    test('inner engraving offers only the material test, and only with uvDev', () => {
      mockIsInnerEngraving.mockReturnValue(true);
      mockIsUvDev.mockReturnValue(true);

      const first = openTools();

      fireEvent.click(first.getByText('Generators'));
      expect(first.getByText('Material Test Generator')).toBeInTheDocument();
      expect(first.queryByText('Box Generator')).not.toBeInTheDocument();
      first.unmount();

      mockIsUvDev.mockReturnValue(false);

      const second = openTools();

      expect(second.queryByText('Generators')).not.toBeInTheDocument();
    });
  });

  test('already signed in', () => {
    mockUseGlobalPreferenceStore.mockReturnValue(true);

    const { container, getByRole, getByText } = render(<Menu email="tester@flux3dp.com" />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('Account'));
    expect(container).toMatchSnapshot();
  });

  test('View > Toolbars carries the layer colour bar switch, checked until the bar is turned off', () => {
    const { getByRole, getByText, rerender } = render(<Menu />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('View'));
    fireEvent.click(getByText('Toolbars'));

    const colorBar = getByRole('menuitemcheckbox', { name: 'Layer Color Bar' });

    // not in the stored preferences yet: on
    expect(colorBar).toHaveAttribute('aria-checked', 'true');
    expect(colorBar).not.toHaveAttribute('aria-disabled');
    fireEvent.click(colorBar);
    expect(emit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, { id: 'LAYER_COLOR_BAR' });

    Object.assign(mockGlobalPreference, { layer_color_bar: false });
    rerender(<Menu />);
    expect(colorBar).toHaveAttribute('aria-checked', 'false');
    Object.assign(mockGlobalPreference, { layer_color_bar: true });
    rerender(<Menu />);
    expect(colorBar).toHaveAttribute('aria-checked', 'true');
    // leave the shared fixture as the other tests expect it
    delete (mockGlobalPreference as Record<string, unknown>).layer_color_bar;
  });

  test('View > Toolbars reflects the preference and Edit exposes both size actions', () => {
    const { getByRole, getByText, rerender } = render(<Menu />);

    fireEvent.click(getByRole('button', { name: 'Main menu' }));
    fireEvent.click(getByText('View'));
    fireEvent.click(getByText('Toolbars'));

    const standard = getByRole('menuitemcheckbox', { name: 'Standard Toolbar' });
    const arrange = getByRole('menuitemcheckbox', { name: 'Arrange Buttons' });

    expect(standard).toHaveAttribute('aria-checked', 'false');
    expect(arrange).toHaveAttribute('aria-checked', 'true');
    expect(arrange).toHaveAttribute('aria-disabled', 'true');
    mockGlobalPreference.standard_toolbar = true;
    rerender(<Menu />);
    expect(standard).toHaveAttribute('aria-checked', 'true');
    expect(arrange).not.toHaveAttribute('aria-disabled');
    fireEvent.click(arrange);
    expect(emit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, { id: 'ARRANGE_BUTTONS' });

    fireEvent.click(getByText('Edit'));
    act(() => useMenuItemStatusStore.getState().enable(['SAME_WIDTH', 'SAME_HEIGHT']));
    for (const [label, id] of [
      ['Make Same Width', 'SAME_WIDTH'],
      ['Make Same Height', 'SAME_HEIGHT'],
    ]) {
      fireEvent.click(getByText(label));
      expect(emit).toHaveBeenCalledWith(MenuEvents.MenuClick, null, { id });
    }
  });

  test('returns focus to the trigger before opening Find from a transient menu item', () => {
    act(() => useMenuItemStatusStore.getState().enable(['FIND_IN_BEAM_STUDIO']));

    const { getByRole, getByText } = render(<Menu />);
    const button = getByRole('button', { name: 'Main menu' });

    fireEvent.click(button);
    fireEvent.click(getByText(/Find in Beam Studio/));
    expect(button).toHaveFocus();
  });
});
