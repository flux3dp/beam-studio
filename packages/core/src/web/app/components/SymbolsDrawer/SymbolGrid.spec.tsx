import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import SymbolGrid from './SymbolGrid';
import type { SymbolGridItem } from './SymbolGrid';

const mockOnItemClick = jest.fn();
const mockSelectAll = jest.fn();
const mockOnOpen = jest.fn();
const mockMenuClick = jest.fn();

const items: SymbolGridItem[] = [
  { id: 'a', name: 'Badge', sub: '2 instances', thumbnail: 'data:image/png;base64,AAA' },
  { id: 'b', name: 'Logo', thumbnail: '' },
];

const getMenu = (item: SymbolGridItem) => [
  { key: 'insert', label: `insert ${item.name}`, onClick: () => mockMenuClick(item.id) },
];

const renderGrid = (selected: string[] = [], list = items) =>
  render(
    <SymbolGrid
      emptyText="nothing here"
      getMenu={getMenu}
      items={list}
      onItemClick={mockOnItemClick}
      onOpen={mockOnOpen}
      onSelectAll={mockSelectAll}
      selected={new Set(selected)}
    />,
  );

describe('test SymbolGrid', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('select all and deletion shortcuts stay in the grid while a tile is focused', () => {
    renderGrid();

    const tile = screen.getByTestId('symbol-item-b');
    const listener = jest.fn();

    window.addEventListener('keydown', listener);
    try {
      expect(fireEvent.keyDown(tile, { ctrlKey: true, key: 'a' })).toBe(false);
      expect(fireEvent.keyDown(tile, { key: 'a', metaKey: true })).toBe(false);
      expect(fireEvent.keyDown(tile, { key: 'a', metaKey: true, repeat: true })).toBe(false);
      expect(mockSelectAll).toHaveBeenCalledTimes(2);
      expect(fireEvent.keyDown(tile, { key: 'Backspace' })).toBe(false);
      expect(fireEvent.keyDown(tile, { key: 'Delete' })).toBe(false);
      expect(listener).not.toHaveBeenCalled();
      expect(fireEvent.keyDown(tile, { key: 'Escape' })).toBe(true);
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('keydown', listener);
    }
  });

  test('shows the empty text when there are no items', () => {
    renderGrid([], []);

    expect(screen.getByText('nothing here')).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  test('shows each item with its name, thumbnail or placeholder, sub text and selection', () => {
    renderGrid(['a']);

    const badge = screen.getByTestId('symbol-item-a');
    const logo = screen.getByTestId('symbol-item-b');

    expect(badge).toHaveAttribute('aria-selected', 'true');
    expect(logo).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByAltText('Badge')).toHaveAttribute('src', items[0].thumbnail);
    expect(screen.queryByAltText('Logo')).not.toBeInTheDocument();
    expect(badge).toHaveTextContent('2 instances');
  });

  test('a click passes the item id and the event', () => {
    renderGrid();

    fireEvent.click(screen.getByTestId('symbol-item-b'), { ctrlKey: true });

    expect(mockOnItemClick).toHaveBeenCalledTimes(1);
    expect(mockOnItemClick).toHaveBeenCalledWith('b', expect.objectContaining({ ctrlKey: true }));
    expect(mockOnOpen).not.toHaveBeenCalled();
  });

  test('a double click opens the item', () => {
    renderGrid();

    fireEvent.doubleClick(screen.getByTestId('symbol-item-a'));

    expect(mockOnOpen).toHaveBeenCalledWith(items[0]);
  });

  test('Space selects with modifiers, Enter inserts once and the item menu handles its own keys', () => {
    renderGrid();

    const badge = screen.getByRole('option', { name: 'Badge, 2 instances' });

    fireEvent.keyDown(badge, { key: ' ', shiftKey: true });
    expect(mockOnItemClick).toHaveBeenCalledWith('a', expect.objectContaining({ shiftKey: true }));
    expect(mockOnOpen).not.toHaveBeenCalled();

    fireEvent.keyDown(badge, { key: 'Enter' });
    fireEvent.keyDown(badge, { key: 'Enter', repeat: true });
    fireEvent.keyDown(screen.getByTestId('symbol-more-a'), { key: 'Enter' });
    expect(mockOnOpen).toHaveBeenCalledTimes(1);
    expect(mockOnOpen).toHaveBeenCalledWith(items[0]);
  });

  test('the "…" button selects an unselected item and opens its menu without the click reaching the item', async () => {
    renderGrid();

    fireEvent.click(screen.getByTestId('symbol-more-a'));

    // once, from the button: the item's own onClick would make it twice
    expect(mockOnItemClick).toHaveBeenCalledTimes(1);
    expect(mockOnItemClick).toHaveBeenCalledWith('a');

    fireEvent.click(await screen.findByText('insert Badge'));
    expect(mockMenuClick).toHaveBeenCalledWith('a');
    expect(mockOnItemClick).toHaveBeenCalledTimes(1);
  });

  test('the "…" button and the right click ignore modifier keys: an unselected item becomes the only selection', () => {
    renderGrid(['a']);

    fireEvent.click(screen.getByTestId('symbol-more-b'), { ctrlKey: true, metaKey: true, shiftKey: true });
    fireEvent.contextMenu(screen.getByTestId('symbol-item-b'), { ctrlKey: true, shiftKey: true });

    expect(mockOnItemClick.mock.calls).toEqual([['b'], ['b']]);
  });

  test('the "…" button keeps the selection of a selected item', async () => {
    renderGrid(['a', 'b']);

    fireEvent.click(screen.getByTestId('symbol-more-b'));

    expect(await screen.findByText('insert Logo')).toBeInTheDocument();
    expect(mockOnItemClick).not.toHaveBeenCalled();
  });

  test('a double click on the "…" button does not open the item', () => {
    renderGrid();

    fireEvent.doubleClick(screen.getByTestId('symbol-more-a'));

    expect(mockOnOpen).not.toHaveBeenCalled();
  });

  test('a right click selects an unselected item and opens its menu', async () => {
    renderGrid();

    fireEvent.contextMenu(screen.getByTestId('symbol-item-b'));

    expect(mockOnItemClick).toHaveBeenCalledWith('b');
    expect(await screen.findByText('insert Logo')).toBeInTheDocument();
  });

  test('a right click on a selected item keeps the selection', () => {
    renderGrid(['a', 'b']);

    fireEvent.contextMenu(screen.getByTestId('symbol-item-a'));

    expect(mockOnItemClick).not.toHaveBeenCalled();
  });
});
