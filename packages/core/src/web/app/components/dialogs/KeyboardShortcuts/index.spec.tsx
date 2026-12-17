import React from 'react';

import { fireEvent, render, screen, within } from '@testing-library/react';

const mockIsMac = jest.fn(() => true);

jest.mock('@core/helpers/system-helper', () => ({ isMac: () => mockIsMac() }));

const mockIsWeb = jest.fn(() => true);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockEnterScope = jest.fn();

jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => () => mockEnterScope());

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: unknown[]) => mockOpen(...args) }));

const mockAddDialogComponent = jest.fn();
const mockIsIdExist = jest.fn(() => false);

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: () => mockIsIdExist(),
  popDialogById: jest.fn(),
}));

import i18n from '@core/helpers/i18n';

import { KeyboardShortcuts, showKeyboardShortcuts } from '.';
import { isKeyboardShortcutsOpen } from './openState';

/** What is on screen: without the names written out for screen readers */
const row = (id: string) => {
  const element = screen.getByTestId(`shortcut-${id}`).cloneNode(true) as HTMLElement;

  element.querySelectorAll('.visually-hidden').forEach((hidden) => hidden.remove());

  return element;
};

describe('KeyboardShortcuts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsMac.mockReturnValue(true);
    mockIsWeb.mockReturnValue(true);
  });

  test('five groups in menu order, headed like the menus', () => {
    render(<KeyboardShortcuts onClose={jest.fn()} />);

    const t = i18n.lang.topbar.menu;

    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      t.file,
      t.edit,
      t.view,
      t.tools.title,
      t.machines,
    ]);
  });

  test('macOS: symbols with spoken names; the other app shown where it differs', () => {
    render(<KeyboardShortcuts onClose={jest.fn()} />);

    expect(row('save_as')).toHaveTextContent('⇧⌘S');
    expect(within(screen.getByTestId('shortcut-save_as')).getByText('Command')).toBeInTheDocument();
    // web New is ⌥N, the desktop app's is ⌘N
    expect(row('new')).toHaveTextContent('⌥N');
    expect(row('new')).toHaveTextContent('Desktop app: ⌘N');
    // the same in both apps: one line
    expect(row('open')).not.toHaveTextContent('Desktop app');
    expect(row('zoom_in')).toHaveTextContent('⌘+ or ⌘=');
  });

  test('Windows and Linux: Ctrl and plus signs, no symbols', () => {
    mockIsMac.mockReturnValue(false);
    render(<KeyboardShortcuts onClose={jest.fn()} />);

    expect(row('save_as')).toHaveTextContent('Shift+Ctrl+S');
    expect(screen.queryByText('Command')).not.toBeInTheDocument();
    expect(row('delete')).toHaveTextContent('Backspace or Delete');
    expect(row('preferences')).toHaveTextContent('Ctrl+K');
    expect(row('preferences')).toHaveTextContent('Desktop app: Ctrl+,');
  });

  test('tabs only in the desktop app, which lists the web keys second', () => {
    render(<KeyboardShortcuts onClose={jest.fn()} />);
    expect(screen.queryByTestId('shortcut-new_tab')).not.toBeInTheDocument();
  });

  test('desktop app: its own keys first, tab rows included', () => {
    mockIsWeb.mockReturnValue(false);
    render(<KeyboardShortcuts onClose={jest.fn()} />);

    expect(row('new_tab')).toHaveTextContent('⌘T');
    expect(row('close_tab')).toHaveTextContent('⌘W');
    expect(row('machine_setup')).toHaveTextContent('⌘M');
    expect(row('machine_setup')).toHaveTextContent('Web app: ⌥M');
  });

  test('filters in place, clears without closing, and does not expose desktop-only actions', () => {
    const onClose = jest.fn();

    render(<KeyboardShortcuts onClose={onClose} />);

    const input = screen.getByRole('textbox', { name: 'Search by command or shortcut' });

    fireEvent.change(input, { target: { value: '  GrOuP  ' } });
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
    expect(screen.getByTestId('shortcut-group')).toBeInTheDocument();
    expect(screen.getByTestId('shortcut-ungroup')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('2 results');

    fireEvent.change(input, { target: { value: '⌘T' } });
    expect(screen.getByRole('status')).toHaveTextContent('No matching shortcuts');
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(input).toHaveFocus();
    expect(input).toHaveValue('');
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(5);
    expect(mockOpen).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  test.each([
    ['⌘G', 'group'],
    ['Command G', 'group'],
    ['cmd+shift+G', 'ungroup'],
    ['⇧⌘G', 'ungroup'],
    ['⌘+', 'zoom_in'],
    ['+', 'more_sides'],
    ['F1', 'framing'],
    ['⌘,', 'preferences'],
  ])('matches the complete key sequence %s without extra modifiers', (query, id) => {
    render(<KeyboardShortcuts onClose={jest.fn()} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: query } });
    expect(screen.getAllByRole('term')).toHaveLength(1);
    expect(screen.getByTestId('shortcut-' + id)).toBeInTheDocument();
  });

  test('uses the active OS and keeps all actions sharing Esc', () => {
    mockIsMac.mockReturnValue(false);
    render(<KeyboardShortcuts onClose={jest.fn()} />);

    const input = screen.getByRole('textbox');

    fireEvent.change(input, { target: { value: '⌘G' } });
    expect(screen.queryByTestId('shortcut-group')).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'Ctrl+G' } });
    expect(row('group')).toHaveTextContent('Ctrl+G');
    expect(screen.queryByTestId('shortcut-ungroup')).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'Escape' } });
    expect(screen.getByTestId('shortcut-end_path_preview')).toBeInTheDocument();
    expect(screen.getByTestId('shortcut-return_to_select')).toBeInTheDocument();
  });

  test('defers filtering until composition ends and keeps Ctrl distinct on Mac', () => {
    render(<KeyboardShortcuts onClose={jest.fn()} />);

    const input = screen.getByRole('textbox');

    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: 'Ctrl+G' } });
    expect(input).toHaveValue('Ctrl+G');
    expect(screen.getByTestId('shortcut-group')).toBeInTheDocument();
    fireEvent.compositionEnd(input);
    expect(screen.queryByTestId('shortcut-group')).not.toBeInTheDocument();
  });

  test('pauses the shortcuts and the menu commands while open', () => {
    const { unmount } = render(<KeyboardShortcuts onClose={jest.fn()} />);

    expect(mockEnterScope).toHaveBeenCalled();
    expect(isKeyboardShortcutsOpen()).toBe(true);

    unmount();
    expect(isKeyboardShortcutsOpen()).toBe(false);
  });

  test('the guide link opens the online article and leaves the dialog open', () => {
    const onClose = jest.fn();

    render(<KeyboardShortcuts onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open guide' }));

    expect(mockOpen).toHaveBeenCalledWith(i18n.lang.topbar.menu.link.shortcuts);
    expect(onClose).not.toHaveBeenCalled();
  });

  test('a second request focuses the open one instead of adding another', () => {
    showKeyboardShortcuts();
    expect(mockAddDialogComponent).toHaveBeenCalledTimes(1);

    mockIsIdExist.mockReturnValue(true);
    showKeyboardShortcuts();
    expect(mockAddDialogComponent).toHaveBeenCalledTimes(1);
  });
});
