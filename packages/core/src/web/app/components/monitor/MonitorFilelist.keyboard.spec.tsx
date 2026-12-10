import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { ItemType } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';

import MonitorFilelist from './MonitorFilelist';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

jest.mock('./widgets/SelectedItemRow', () => () => null);
jest.mock('./MonitorTabExtraContent', () => () => null);

const mockLs = jest.fn();
const mockGo = jest.fn();
const mockGoFromFile = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  fileInfo: () => Promise.resolve(null),
  go: (...args: any[]) => mockGo(...args),
  goFromFile: (...args: any[]) => mockGoFromFile(...args),
  ls: (...args: any[]) => mockLs(...args),
}));

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: jest.fn() },
  MessageLevel: { ERROR: 2 },
}));

// a grid of 3 tiles per row, 150 px wide and 180 px high
const COLUMNS = 3;
const optionIndex = (el: HTMLElement) =>
  Array.from(el.parentElement?.querySelectorAll('[role="option"]') ?? []).indexOf(el);

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute('role') === 'option' ? Math.floor(optionIndex(this) / COLUMNS) * 180 : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute('role') === 'option' ? (optionIndex(this) % COLUMNS) * 150 : 0;
    },
  });
});

const mockOnHighlightItem = jest.fn();
const mockOnSelectFile = jest.fn();
const mockOnSelectFolder = jest.fn();

const renderList = async (highlightedItem: Record<string, unknown> = {}, path = 'SD') => {
  const fileListRef = React.createRef<HTMLDivElement>();
  const context = {
    currentPath: path ? path.split('/') : [],
    fileListRef,
    highlightedItem,
    onHighlightItem: mockOnHighlightItem,
    onSelectFile: mockOnSelectFile,
    onSelectFolder: mockOnSelectFolder,
    setListedFiles: jest.fn(),
    setShouldUpdateFileList: jest.fn(),
    shouldUpdateFileList: false,
  };
  const result = render(
    <MonitorContext value={context as any}>
      <MonitorFilelist path={path} />
    </MonitorContext>,
  );

  await waitFor(() => expect(screen.getAllByRole('option').length).toBeGreaterThan(0));

  return { ...result, context };
};

const option = (name: string) => screen.getByRole('option', { name });

describe('MonitorFilelist keyboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // 2 folders + 5 files: rows [d1 d2 f1] [f2 f3 f4] [f5]
    mockLs.mockResolvedValue({ directories: ['d1', 'd2'], files: ['f1', 'f2', 'f3', 'f4', 'f5'] });
    mockOnSelectFile.mockResolvedValue(undefined);
  });

  it('is a labelled listbox of named options', async () => {
    await renderList();

    expect(screen.getByRole('listbox', { name: 'Machine storage' })).toBeInTheDocument();
    expect(option('d1, folder')).toHaveAttribute('aria-selected', 'false');
    expect(option('f1, file')).toBeInTheDocument();
  });

  it('has one tab stop: the first tile, or the selected one', async () => {
    const { unmount } = await renderList();

    expect(screen.getAllByRole('option').filter((o) => o.tabIndex === 0)).toEqual([option('d1, folder')]);
    unmount();

    await renderList({ name: 'f3', type: ItemType.FILE });
    expect(screen.getAllByRole('option').filter((o) => o.tabIndex === 0)).toEqual([option('f3, file')]);
    expect(option('f3, file')).toHaveAttribute('aria-selected', 'true');
  });

  it('arrows move focus within rows and columns without selecting', async () => {
    await renderList();

    act(() => option('d1, folder').focus());

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(option('d2, folder')).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(option('f1, file')).toHaveFocus();
    // end of the row: stays
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(option('f1, file')).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(option('f4, file')).toHaveFocus();
    // shorter last row: clamps to its last tile
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(option('f5, file')).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(option('f5, file')).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(option('f5, file')).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(option('f2, file')).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(option('d1, folder')).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(option('f5, file')).toHaveFocus();

    expect(mockOnHighlightItem).not.toHaveBeenCalled();
    // the tab stop follows focus
    expect(option('f5, file').tabIndex).toBe(0);
    expect(option('d1, folder').tabIndex).toBe(-1);
  });

  it('Space toggles the selection of the focused tile', async () => {
    await renderList();

    act(() => option('f2, file').focus());
    fireEvent.keyDown(document.activeElement!, { key: ' ' });
    expect(mockOnHighlightItem).toHaveBeenCalledWith({ name: 'f2', type: ItemType.FILE });
  });

  it('Enter previews the focused file once and never starts it', async () => {
    await renderList({ name: 'f1', type: ItemType.FILE });

    act(() => option('f3, file').focus());
    await act(async () => {
      fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
      fireEvent.keyDown(document.activeElement!, { key: 'Enter', repeat: true });
    });
    expect(mockOnSelectFile).toHaveBeenCalledTimes(1);
    expect(mockOnSelectFile).toHaveBeenCalledWith('f3', undefined);
    expect(mockGo).not.toHaveBeenCalled();
    expect(mockGoFromFile).not.toHaveBeenCalled();
    expect(mockOnHighlightItem).not.toHaveBeenCalled();
  });

  it('Enter opens the focused folder', async () => {
    await renderList();

    act(() => option('d2, folder').focus());
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(mockOnSelectFolder).toHaveBeenCalledWith('d2');
  });

  it('Delete and Backspace do nothing', async () => {
    await renderList({ name: 'f1', type: ItemType.FILE });

    act(() => option('f1, file').focus());
    fireEvent.keyDown(document.activeElement!, { key: 'Delete' });
    fireEvent.keyDown(document.activeElement!, { key: 'Backspace' });
    expect(mockOnHighlightItem).not.toHaveBeenCalled();
    expect(mockOnSelectFile).not.toHaveBeenCalled();
    expect(option('f1, file')).toHaveFocus();
  });

  it('focuses the first tile after a folder change, or the empty list', async () => {
    const { context, rerender } = await renderList({}, 'SD');

    expect(document.body).toHaveFocus();

    mockLs.mockResolvedValue({ directories: [], files: ['g1', 'g2'] });
    rerender(
      <MonitorContext value={{ ...context, currentPath: ['SD', 'd1'] } as any}>
        <MonitorFilelist path="SD/d1" />
      </MonitorContext>,
    );
    await waitFor(() => expect(option('g1, file')).toHaveFocus());

    mockLs.mockResolvedValue({ directories: [], files: [] });
    rerender(
      <MonitorContext value={{ ...context, currentPath: ['SD', 'd1', 'empty'] } as any}>
        <MonitorFilelist path="SD/d1/empty" />
      </MonitorContext>,
    );
    await waitFor(() => expect(screen.getByRole('listbox')).toHaveFocus());
    expect(screen.getByRole('listbox').tabIndex).toBe(0);
  });
});
