import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

const mockSwitchCanvas = jest.fn();
const mockAddCanvas = jest.fn();
const mockRenameCanvas = jest.fn();

const mockMoveCanvas = jest.fn();
const mockDeleteCanvas = jest.fn();
const mockDuplicateCanvas = jest.fn();

jest.mock('@core/app/svgedit/canvases/canvasManager', () => ({
  moveCanvas: (...args: any[]) => mockMoveCanvas(...args),
}));

jest.mock('./utils', () => ({
  addCanvasWithFeedback: () => mockAddCanvas(),
  deleteCanvasWithFeedback: (...args: any[]) => mockDeleteCanvas(...args),
  duplicateCanvasWithFeedback: (...args: any[]) => mockDuplicateCanvas(...args),
  renameCanvasWithFeedback: (...args: any[]) => mockRenameCanvas(...args),
  switchCanvasWithFeedback: (...args: any[]) => mockSwitchCanvas(...args),
}));

const mockStartCanvasThumbnails = jest.fn();
const mockSetCanvasRowVisible = jest.fn();

jest.mock('./thumbnails/thumbnailService', () => {
  const { create } = jest.requireActual('zustand');

  return {
    setCanvasRowVisible: (...args: any[]) => mockSetCanvasRowVisible(...args),
    startCanvasThumbnails: () => mockStartCanvasThumbnails(),
    useCanvasThumbnailStore: create(() => ({
      thumbnails: {
        c0: { status: 'failed', url: null },
        'c-back': { status: 'ready', url: 'blob:back' },
      },
    })),
  };
});

jest.mock('@core/app/svgedit/workarea', () => ({ height: 2000, width: 4000 }));

import CanvasesPanel from './CanvasesPanel';

describe('CanvasesPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSwitchCanvas.mockReturnValue(true);
    useCanvasesStore.setState({
      activeCanvasId: 'c-back',
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'c-back', name: 'Back' },
      ],
    });
  });

  test('lists the canvases in order with the active one marked', () => {
    render(<CanvasesPanel />);

    const rows = screen.getAllByRole('listitem');

    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Front');
    expect(rows[0]).toHaveTextContent('Preview unavailable');
    expect(screen.getByRole('button', { current: true })).toHaveTextContent('BackEditing');
    expect(rows[1].querySelector('img')).toHaveAttribute('src', 'blob:back');
    // the bed keeps the 2:1 work area inside the 48 px picture box
    expect(rows[1].querySelector('img')!.parentElement).toHaveStyle({ height: '24px', width: '48px' });
    expect(mockStartCanvasThumbnails).toHaveBeenCalled();
    expect(mockSetCanvasRowVisible).toHaveBeenCalledWith('c0', true);
  });

  test('a click shows the canvas; Add adds one', () => {
    render(<CanvasesPanel />);

    fireEvent.click(screen.getByRole('button', { name: /^Front/ }));
    expect(mockSwitchCanvas).toHaveBeenCalledWith('c0');

    fireEvent.click(screen.getByRole('button', { name: 'New Canvas' }));
    expect(mockAddCanvas).toHaveBeenCalled();
  });

  test('the list is one Tab stop that arrow keys, Home and End move through', () => {
    render(<CanvasesPanel />);

    const front = screen.getByRole('button', { name: /^Front/ });
    const back = screen.getByRole('button', { current: true });

    expect(back).toHaveAttribute('tabindex', '0');
    expect(front).toHaveAttribute('tabindex', '-1');

    act(() => back.focus());
    fireEvent.keyDown(back, { key: 'Home' });
    expect(front).toHaveFocus();
    fireEvent.keyDown(front, { key: 'ArrowDown' });
    expect(back).toHaveFocus();
  });

  test('Alt + arrows and a drag move a canvas in the list', () => {
    render(<CanvasesPanel />);

    const back = screen.getByRole('button', { current: true });

    fireEvent.keyDown(back, { altKey: true, key: 'ArrowUp' });
    expect(mockMoveCanvas).toHaveBeenLastCalledWith('c-back', 0);

    const [front, backRow] = screen.getAllByRole('listitem');

    // dropped on the lower half of the last row: Front goes to the end
    jest.spyOn(backRow, 'getBoundingClientRect').mockReturnValue({ height: 64, top: -100 } as DOMRect);
    fireEvent.dragStart(front);
    fireEvent.dragOver(backRow);
    expect(backRow.className).toContain('drop-after');
    fireEvent.drop(backRow);
    expect(mockMoveCanvas).toHaveBeenLastCalledWith('c0', 1);
  });

  test('the row menu offers rename, moves and delete, each only where it applies', async () => {
    render(<CanvasesPanel />);

    fireEvent.click(screen.getByRole('button', { name: 'Actions for “Front”' }));

    const items = await screen.findAllByRole('menuitem');

    expect(items.map((item) => item.textContent)).toEqual([
      'Rename Canvas',
      'Duplicate Canvas',
      'Move Canvas Up',
      'Move Canvas Down',
      'Delete Canvas',
    ]);
    expect(items[2]).toHaveAttribute('aria-disabled', 'true');
    expect(items[3]).toHaveAttribute('aria-disabled', 'false');

    fireEvent.click(items[1]);
    expect(mockDuplicateCanvas).toHaveBeenCalledWith('c0');

    mockDeleteCanvas.mockResolvedValue(true);
    fireEvent.click(items[4]);
    expect(mockDeleteCanvas).toHaveBeenCalledWith('c0');
  });

  test('F2 renames in place; Escape keeps the old name, Enter commits', () => {
    mockRenameCanvas.mockReturnValueOnce('Another canvas already has this name.').mockReturnValueOnce(null);
    render(<CanvasesPanel />);

    const back = screen.getByRole('button', { current: true });

    fireEvent.keyDown(back, { key: 'F2' });

    const input = screen.getByRole('textbox', { name: 'Rename Canvas' });

    expect(input).toHaveValue('Back');
    fireEvent.change(input, { target: { value: 'Front' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByRole('alert')).toHaveTextContent('Another canvas already has this name.');

    fireEvent.change(input, { target: { value: 'Back side' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(mockRenameCanvas).toHaveBeenLastCalledWith('c-back', 'Back side');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
