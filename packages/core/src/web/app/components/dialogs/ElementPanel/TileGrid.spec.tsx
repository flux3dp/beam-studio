import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import TileGrid, { useTile } from './TileGrid';

const mockActivate = jest.fn();

const Tile = ({ id, ready = true }: { id: string; ready?: boolean }) => {
  const { onFocus, tabIndex } = useTile(id, ready);

  return (
    <div data-ready={String(ready)} data-tile-key={id} role="gridcell">
      {ready ? (
        <button aria-label={id} onClick={() => mockActivate(id)} onFocus={onFocus} tabIndex={tabIndex} type="button" />
      ) : (
        <div />
      )}
    </div>
  );
};

const renderGrid = (count: number, notReady: number[] = []) => {
  const items = Array.from({ length: count }, (_, i) => ({
    key: `t${i}`,
    node: <Tile id={`t${i}`} ready={!notReady.includes(i)} />,
  }));

  return render(<TileGrid items={items} label="Corner" />);
};

describe('TileGrid', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('is a named grid in rows of six with one tab stop', () => {
    const { container, getAllByRole, getByRole } = renderGrid(8);

    expect(getByRole('grid', { name: 'Corner' })).toBeInTheDocument();
    expect(getAllByRole('row')).toHaveLength(2);
    expect(container.querySelectorAll('button[tabindex="0"]')).toHaveLength(1);
    expect(getByRole('button', { name: 't0' })).toHaveAttribute('tabindex', '0');
  });

  test('the first ready tile is the tab stop', () => {
    const { getByRole } = renderGrid(3, [0]);

    expect(getByRole('button', { name: 't1' })).toHaveAttribute('tabindex', '0');
  });

  test('arrow keys move focus between tiles and stop at the ends', () => {
    const { getByRole } = renderGrid(8, [2]);
    const first = getByRole('button', { name: 't0' });

    first.focus();
    expect(fireEvent.keyDown(first, { key: 'ArrowLeft' })).toBe(false);
    expect(first).toHaveFocus();

    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(getByRole('button', { name: 't1' })).toHaveFocus();

    // the loading tile is skipped
    fireEvent.keyDown(getByRole('button', { name: 't1' }), { key: 'ArrowRight' });
    expect(getByRole('button', { name: 't3' })).toHaveFocus();
    expect(getByRole('button', { name: 't3' })).toHaveAttribute('tabindex', '0');
    expect(first).toHaveAttribute('tabindex', '-1');

    // down from column 4 to the short last row: its nearest tile
    fireEvent.keyDown(getByRole('button', { name: 't3' }), { key: 'ArrowDown' });
    expect(getByRole('button', { name: 't7' })).toHaveFocus();

    fireEvent.keyDown(getByRole('button', { name: 't7' }), { key: 'ArrowUp' });
    expect(getByRole('button', { name: 't1' })).toHaveFocus();

    fireEvent.keyDown(getByRole('button', { name: 't1' }), { key: 'ArrowUp' });
    expect(getByRole('button', { name: 't1' })).toHaveFocus();
    expect(mockActivate).not.toHaveBeenCalled();
  });

  test('keys handled by the grid do not reach the canvas shortcuts', () => {
    const onWindowKeyDown = jest.fn();
    const { getByRole } = renderGrid(2);
    const tile = getByRole('button', { name: 't0' });

    window.addEventListener('keydown', onWindowKeyDown);
    fireEvent.keyDown(tile, { key: 'ArrowRight' });
    // Enter and Space keep the native button activation
    expect(fireEvent.keyDown(tile, { key: ' ' })).toBe(true);
    expect(fireEvent.keyDown(tile, { key: 'Enter' })).toBe(true);
    window.removeEventListener('keydown', onWindowKeyDown);

    expect(onWindowKeyDown).not.toHaveBeenCalled();
  });

  test('a click activates once', () => {
    const { getByRole } = renderGrid(2);

    fireEvent.click(getByRole('button', { name: 't1' }));
    expect(mockActivate).toHaveBeenCalledTimes(1);
    expect(mockActivate).toHaveBeenCalledWith('t1');
  });
});
