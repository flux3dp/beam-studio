import React from 'react';

import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { saveFile } from '@core/helpers/file/export';

import { getAvailability } from './availability';

jest.mock('@core/app/stores/globalPreferenceStore');
jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({}));
jest.mock('@core/app/svgedit/operations/clipboard', () => ({}));
jest.mock('@core/app/svgedit/operations/flip', () => ({}));
jest.mock('@core/app/svgedit/group/group', () => ({}));
jest.mock('@core/app/svgedit/operations/distribute', () => ({}));
jest.mock('@core/app/svgedit/operations/makeSameSize', () => ({}));
jest.mock('@core/app/svgedit/history/utils', () => ({}));
jest.mock('@core/helpers/file/export', () => ({ saveFile: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('../showWelcomePage', () => jest.fn());
jest.mock('./useToolbarState', () => ({
  useToolbarState: () => ({ available: mockAvailable, linkedCloudFile: mockCloud, single: true }),
}));

import StandardToolbar from './index';

let mockCloud = false;
const mockState = {
  canGroup: true,
  canPaste: true,
  canRedo: false,
  canUndo: false,
  canUngroup: false,
  drawing: true,
  element: document.createElement('rect'),
  innerEngraving: false,
  pathEditing: false,
};
let mockAvailable = getAvailability(mockState);

beforeEach(() => {
  jest.clearAllMocks();
  mockCloud = false;
  mockAvailable = getAvailability(mockState);
  useGlobalPreferenceStore.setState({ arrange_buttons: true });
});

test('one tab stop, wrapping arrow navigation and native disabled commands', () => {
  render(<StandardToolbar dirty={false} layout="desktop" webDocument={false} />);

  const row = screen.getByRole('toolbar');
  const open = within(row).getByRole('button', { name: 'Open' });
  const save = within(row).getByRole('button', { name: 'Save' });

  expect(row.querySelectorAll('button[tabindex="0"]')).toHaveLength(1);
  act(() => open.focus());
  fireEvent.keyDown(open, { key: 'ArrowRight' });
  expect(save).toHaveFocus();
  fireEvent.click(save);
  expect(saveFile).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(save, { key: 'ArrowRight' });
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
  expect(screen.getByRole('button', { name: 'Copy' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'Home' });
  fireEvent.keyDown(open, { key: 'ArrowLeft' });
  expect(screen.getByRole('button', { name: 'Align' })).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Distribute' })).toBeDisabled();
});

test('alignment states its reference, Escape returns focus, preview preserves the row', async () => {
  const props = { dirty: true, layout: 'desktop' as const, webDocument: false };
  const { rerender } = render(<StandardToolbar {...props} />);
  const align = screen.getByRole('button', { name: 'Align' });

  fireEvent.keyDown(align, { key: 'ArrowDown' });

  const menu = await screen.findByRole('menu', { name: 'Align' });

  expect(within(menu).getAllByRole('menuitem')).toHaveLength(6);
  expect(menu).toHaveTextContent('Align to work area');

  // Escape closes the menu only: the editor's shortcut on window, which deselects, must not hear it
  const editorShortcut = jest.fn();

  window.addEventListener('keydown', editorShortcut);
  fireEvent.keyDown(menu, { key: 'Escape' });
  window.removeEventListener('keydown', editorShortcut);
  expect(align).toHaveFocus();
  expect(editorShortcut).not.toHaveBeenCalled();
  mockAvailable = getAvailability({ ...mockState, drawing: false });
  rerender(<StandardToolbar {...props} />);
  within(screen.getByRole('toolbar'))
    .getAllByRole('button')
    .forEach((button) => expect(button).toBeDisabled());
});

test('collapsed web menus retain disabled commands and the save destination follows the document', async () => {
  const props = { dirty: false, layout: 'web' as const, level: 2, webDocument: true };
  const { rerender } = render(<StandardToolbar {...props} />);

  expect(screen.getByRole('button', { name: 'Download .beam file' })).toBeEnabled();
  mockCloud = true;
  mockAvailable = getAvailability({ ...mockState, canPaste: false, element: null });
  rerender(<StandardToolbar {...props} />);
  expect(screen.getByRole('button', { name: 'Save to cloud' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Align' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'More edit commands' }));

  const items = within(await screen.findByRole('menu')).getAllByRole('menuitem');

  expect(items.map((item) => item.textContent)).toEqual([
    expect.stringContaining('Copy'),
    expect.stringContaining('Cut'),
    expect.stringContaining('Paste'),
    expect.stringContaining('Delete'),
  ]);
  items.forEach((item) => expect(item).toHaveAttribute('aria-disabled', 'true'));
});

test('changing availability and collapsing a focused button preserves one reachable tab stop', () => {
  const props = { dirty: false, layout: 'web' as const, webDocument: true };
  const { rerender } = render(<StandardToolbar {...props} />);
  const copy = screen.getByRole('button', { name: 'Copy' });
  const home = screen.getByRole('button', { name: 'Welcome page' });

  act(() => copy.focus());
  mockAvailable = getAvailability({ ...mockState, element: null });
  rerender(<StandardToolbar {...props} />);
  expect(home).toHaveFocus();
  act(() => screen.getByRole('button', { name: 'Import' }).focus());
  rerender(<StandardToolbar {...props} level={2} />);
  expect(home).toHaveFocus();

  const save = screen.getByRole('button', { name: 'Download .beam file' });

  act(() => save.focus());
  rerender(<StandardToolbar {...props} level={0} />);
  expect(save).toHaveFocus();
  expect(screen.getByRole('toolbar').querySelectorAll('button[tabindex="0"]')).toHaveLength(1);
});
