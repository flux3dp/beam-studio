import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useRequest } from '@core/app/components/CraftTools/store';
import { showCanvasComparison } from '@core/app/components/dialogs/CanvasComparison';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useScreenStore } from '@core/app/stores/screenStore';

const mockLeaveScope = jest.fn();
const mockEnterScope = jest.fn(() => mockLeaveScope);

jest.mock('@core/helpers/shortcuts', () => ({ enterScope: () => mockEnterScope() }));

const mockSwitchCanvas = jest.fn();
const mockAddCanvas = jest.fn();
const mockRenameCanvas = jest.fn();

const mockMoveCanvas = jest.fn();
const mockDeleteCanvas = jest.fn();
const mockDuplicateCanvas = jest.fn();

jest.mock('@core/app/components/dialogs/CanvasComparison', () => ({ showCanvasComparison: jest.fn() }));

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

const mockClearSelection = jest.fn();
const mockGetCanvasLayers = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: () => mockClearSelection() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCanvasLayers: (id: string) => mockGetCanvasLayers(id),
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

import ActiveCanvasChip from './CanvasChooser';
import CanvasesPanel from './CanvasesPanel';
import { useCanvasChooserStore } from './chooserStore';

describe('CanvasesPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSwitchCanvas.mockReturnValue(true);
    mockGetCanvasLayers.mockReturnValue([{ getGroup: () => document.createElement('g') }]);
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

  test('only consumes row commands before they reach canvas shortcuts', () => {
    const onKeyDown = jest.fn();

    render(
      <div onKeyDown={onKeyDown}>
        <CanvasesPanel />
      </div>,
    );

    const back = screen.getByRole('button', { current: true });

    fireEvent.keyDown(back, { key: 'ArrowUp' });
    fireEvent.keyDown(back, { altKey: true, key: 'ArrowUp' });
    expect(fireEvent.keyDown(back, { key: 'Backspace' })).toBe(false);
    expect(fireEvent.keyDown(back, { key: 'Delete' })).toBe(false);
    expect(fireEvent.keyDown(screen.getByRole('button', { name: 'New Canvas' }), { key: 'Delete' })).toBe(false);
    expect(onKeyDown).not.toHaveBeenCalled();
    fireEvent.keyDown(back, { key: 'Tab' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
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

    expect(mockEnterScope).toHaveBeenCalledTimes(1);
    expect(items.map((item) => item.textContent)).toEqual([
      'Rename Canvas',
      'Duplicate Canvas',
      'Compare with Current Canvas',
      'Resize slots & tabs',
      'Check cutouts',
      'Move Canvas Up',
      'Move Canvas Down',
      'Delete Canvas',
    ]);
    expect(items[5]).toHaveAttribute('aria-disabled', 'true');
    expect(items[6]).toHaveAttribute('aria-disabled', 'false');

    fireEvent.click(items[1]);
    expect(mockLeaveScope).toHaveBeenCalledTimes(1);
    expect(mockDuplicateCanvas).toHaveBeenCalledWith('c0');

    mockDeleteCanvas.mockResolvedValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for “Front”' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete Canvas' }));
    expect(mockDeleteCanvas).toHaveBeenCalledWith('c0');
  });

  test.each([
    ['Front', 'c0', 'Resize slots & tabs', 'slots'],
    ['Back', 'c-back', 'Check cutouts', 'inspect'],
  ])('opens a whole-canvas tool on %s and closes the chooser', async (name, id, action, tool) => {
    useCanvasChooserStore.setState({ isOpen: true });
    render(<CanvasesPanel compact />);
    expect(mockGetCanvasLayers).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: `Actions for “${name}”` }));
    fireEvent.click(await screen.findByRole('menuitem', { name: action }));
    expect(mockGetCanvasLayers).toHaveBeenCalledWith(id);
    expect(mockSwitchCanvas).toHaveBeenCalledWith(id);
    expect(mockClearSelection).toHaveBeenCalledTimes(1);
    expect(useCanvasChooserStore.getState().isOpen).toBe(false);
    expect(useRequest.getState().tool).toBe(tool);
  });

  test('disables both tools while a workshop draft is already open', async () => {
    useRequest.setState({ hidden: true, tool: 'slots' });
    render(<CanvasesPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for “Front”' }));
    expect(await screen.findByRole('menuitem', { name: 'Check cutouts' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('menuitem', { name: 'Resize slots & tabs' })).toHaveAttribute('aria-disabled', 'true');
  });

  test('a failed switch never applies the action to the previous canvas', async () => {
    mockSwitchCanvas.mockReturnValue(false);
    render(<CanvasesPanel compact />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for “Front”' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Resize slots & tabs' }));
    expect(mockClearSelection).not.toHaveBeenCalled();
    expect(useRequest.getState().tool).toBeNull();
  });

  test('omits drawing tools from a print-only canvas', async () => {
    const print = document.createElement('g');

    print.setAttribute('data-module', '5');
    mockGetCanvasLayers.mockReturnValue([{ getGroup: () => print }]);
    render(<CanvasesPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for “Back”' }));
    await screen.findByRole('menuitem', { name: 'Duplicate Canvas' });
    expect(screen.queryByRole('menuitem', { name: 'Resize slots & tabs' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Check cutouts' })).toBeNull();
  });

  test('comparing another canvas leaves the active canvas alone', async () => {
    render(<CanvasesPanel compact />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for “Front”' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Compare with Current Canvas' }));
    expect(showCanvasComparison).toHaveBeenCalledWith('c0');
    expect(mockSwitchCanvas).not.toHaveBeenCalled();
    expect(mockDuplicateCanvas).not.toHaveBeenCalled();
  });

  test('the active canvas has no comparison action', async () => {
    render(<CanvasesPanel compact />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for “Back”' }));
    await screen.findByRole('menuitem', { name: 'Duplicate Canvas' });
    expect(screen.queryByRole('menuitem', { name: 'Compare with Current Canvas' })).not.toBeInTheDocument();
  });

  test('the mobile chooser keeps the existing actions', async () => {
    useScreenStore.setState({ isMobile: true });
    render(<CanvasesPanel compact />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for “Front”' }));
    await screen.findByRole('menuitem', { name: 'Duplicate Canvas' });
    expect(screen.queryByRole('menuitem', { name: 'Compare with Current Canvas' })).not.toBeInTheDocument();
  });

  test('opening focuses the current canvas and Escape after rename returns to the chip', async () => {
    useScreenStore.setState({ isMobile: false });
    useCanvasChooserStore.setState({ isOpen: false });
    mockRenameCanvas.mockReturnValueOnce(null);
    render(<ActiveCanvasChip />);

    const chip = screen.getByRole('button', { name: 'Choose canvas: Back' });

    act(() => chip.focus());
    fireEvent.click(chip);

    const row = await screen.findByRole('button', { current: true });

    await waitFor(() => expect(row).toHaveFocus());
    fireEvent.keyDown(row, { key: 'F2' });

    const name = screen.getByRole('textbox', { name: 'Rename Canvas' });

    expect(fireEvent.keyDown(name, { key: 'Backspace' })).toBe(true);
    fireEvent.change(name, { target: { value: 'Rear' } });
    fireEvent.keyDown(name, { key: 'Enter' });
    expect(mockRenameCanvas).toHaveBeenCalledWith('c-back', 'Rear');
    expect(row).toHaveFocus();
    fireEvent.keyDown(row, { key: 'Escape' });
    expect(chip).toHaveAttribute('aria-expanded', 'false');
    expect(chip).toHaveFocus();
  });

  test('Tab from the opening chip enters the chooser before the animation completes', async () => {
    useScreenStore.setState({ isMobile: false });
    useCanvasChooserStore.setState({ isOpen: true });
    render(<ActiveCanvasChip />);

    const chip = screen.getByRole('button', { name: 'Choose canvas: Back' });
    const row = await screen.findByRole('button', { current: true });

    act(() => chip.focus());
    expect(fireEvent.keyDown(chip, { key: 'Tab', shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(chip, { key: 'Tab' })).toBe(false);
    expect(row).toHaveFocus();
    fireEvent.keyDown(row, { key: 'Escape' });
    expect(fireEvent.keyDown(chip, { key: 'Tab' })).toBe(true);
  });

  test('Escape on the open chooser dismisses it without clearing the canvas selection', () => {
    useCanvasChooserStore.setState({ isOpen: true });
    render(<ActiveCanvasChip />);

    const chip = screen.getByRole('button', { name: 'Choose canvas: Back' });
    const onCanvasKey = jest.fn();

    window.addEventListener('keydown', onCanvasKey);
    fireEvent.keyDown(chip, { key: 'Escape' });
    window.removeEventListener('keydown', onCanvasKey);
    expect(onCanvasKey).not.toHaveBeenCalled();
    expect(chip).toHaveAttribute('aria-expanded', 'false');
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
    expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false);
    expect(mockRenameCanvas).toHaveBeenLastCalledWith('c-back', 'Back side');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
