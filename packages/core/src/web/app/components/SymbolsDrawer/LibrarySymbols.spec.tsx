import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

const mockGetPromptValue = jest.fn();
const mockSetDrawerMode = jest.fn();
const mockDeleteLibrarySymbol = jest.fn();
const mockExportSymbols = jest.fn();
const mockInsertLibrarySymbol = jest.fn();
const mockRenameLibrarySymbol = jest.fn();
const mockOpenLibrarySymbolEditor = jest.fn();
const mockImportDroppedSymbols = jest.fn();
const mockImportSymbols = jest.fn();
const mockIsWeb = jest.fn();
const mockList = jest.fn();
const mockUnsubscribe = jest.fn();
const mockSubscribe = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  getPromptValue: (...args: any[]) => mockGetPromptValue(...args),
}));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: any) => any) => selector({ setDrawerMode: mockSetDrawerMode }),
}));
jest.mock('@core/app/svgedit/symbolDef/library/actions', () => ({
  deleteLibrarySymbol: (...args: any[]) => mockDeleteLibrarySymbol(...args),
  exportSymbols: (...args: any[]) => mockExportSymbols(...args),
  insertLibrarySymbol: (...args: any[]) => mockInsertLibrarySymbol(...args),
  renameLibrarySymbol: (...args: any[]) => mockRenameLibrarySymbol(...args),
}));
jest.mock('@core/app/svgedit/symbolDef/library/editTab', () => ({
  openLibrarySymbolEditor: (...args: any[]) => mockOpenLibrarySymbolEditor(...args),
}));
jest.mock('@core/app/svgedit/symbolDef/library/importPicker', () => ({
  importDroppedSymbols: (...args: any[]) => mockImportDroppedSymbols(...args),
  importSymbols: (...args: any[]) => mockImportSymbols(...args),
}));
jest.mock('@core/helpers/is-web', () => () => mockIsWeb());
jest.mock('@core/implementations/symbolLibrary', () => ({
  list: (...args: any[]) => mockList(...args),
  subscribe: (...args: any[]) => mockSubscribe(...args),
}));
jest.mock('./SymbolGrid', () => ({ emptyAction, emptyText, getMenu, items, onItemClick, onOpen, selected }: any) => (
  <div>
    {!items.length && <div>{emptyText}</div>}
    {!items.length && emptyAction}
    {items.map((item: any) => (
      <div key={item.id}>
        <div
          data-selected={selected.has(item.id)}
          data-testid={`item-${item.id}`}
          onClick={(event) => onItemClick(item.id, event)}
          onDoubleClick={() => onOpen(item)}
        >
          {item.name}
        </div>
        {getMenu(item).map(({ key, onClick }: any) => (
          <button data-testid={`menu-${item.id}-${key}`} key={key} onClick={onClick} type="button">
            {key}
          </button>
        ))}
      </div>
    ))}
  </div>
));

import LibrarySymbols from './LibrarySymbols';

const t = i18n.lang.symbol;

const entries = () => [
  { id: 'l2', name: 'logo', thumbnail: 't2', updatedAt: 2 },
  { id: 'l1', name: 'Badge', thumbnail: 't1', updatedAt: 1 },
  { id: 'l3', name: 'Star badge', thumbnail: 't3', updatedAt: 3 },
];

const renderLibrary = async () => {
  render(<LibrarySymbols />);
  await screen.findByTestId('item-l1');
};

describe('test LibrarySymbols', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
    mockList.mockImplementation(async () => entries());
    mockSubscribe.mockReturnValue(mockUnsubscribe);
  });

  test('lists the library sorted by name', async () => {
    await renderLibrary();

    expect(screen.getAllByTestId(/^item-/).map((el) => el.textContent)).toEqual(['Badge', 'logo', 'Star badge']);
  });

  test('shows the empty text for an empty library', async () => {
    mockList.mockResolvedValue([]);
    render(<LibrarySymbols />);

    expect(await screen.findByText(t.library_empty)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(t.search)).not.toBeInTheDocument();
    expect(screen.queryByText(t.export)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(t.import));
    expect(await screen.findByText(t.import_files)).toBeInTheDocument();
  });

  test('reloads when the library changes and unsubscribes on unmount', async () => {
    const { unmount } = render(<LibrarySymbols />);

    await screen.findByTestId('item-l1');
    mockList.mockResolvedValue([{ id: 'l9', name: 'Fresh', thumbnail: '', updatedAt: 9 }]);
    await act(async () => {
      mockSubscribe.mock.calls[0][0]();
    });

    expect(await screen.findByTestId('item-l9')).toBeInTheDocument();
    expect(screen.queryByTestId('item-l1')).not.toBeInTheDocument();

    unmount();
    expect(mockUnsubscribe).toHaveBeenCalled();
  });

  test('searches by name, ignoring case', async () => {
    await renderLibrary();

    fireEvent.change(screen.getByPlaceholderText(t.search), { target: { value: ' BADGE ' } });

    expect(screen.getAllByTestId(/^item-/).map((el) => el.textContent)).toEqual(['Badge', 'Star badge']);

    fireEvent.change(screen.getByPlaceholderText(t.search), { target: { value: 'nothing' } });
    expect(screen.getByText(t.no_match)).toBeInTheDocument();
  });

  test('insert closes the drawer when the symbol was placed', async () => {
    mockInsertLibrarySymbol.mockResolvedValue(true);
    await renderLibrary();

    fireEvent.click(screen.getByTestId('menu-l1-insert'));

    await waitFor(() => expect(mockSetDrawerMode).toHaveBeenCalledWith('none'));
    expect(mockInsertLibrarySymbol).toHaveBeenCalledWith('l1');
  });

  test('a double click inserts too', async () => {
    mockInsertLibrarySymbol.mockResolvedValue(true);
    await renderLibrary();

    fireEvent.doubleClick(screen.getByTestId('item-l2'));

    await waitFor(() => expect(mockSetDrawerMode).toHaveBeenCalledWith('none'));
    expect(mockInsertLibrarySymbol).toHaveBeenCalledWith('l2');
  });

  test('a cancelled insert keeps the drawer open', async () => {
    mockInsertLibrarySymbol.mockResolvedValue(false);
    await renderLibrary();

    fireEvent.click(screen.getByTestId('menu-l1-insert'));

    await waitFor(() => expect(mockInsertLibrarySymbol).toHaveBeenCalled());
    expect(mockSetDrawerMode).not.toHaveBeenCalled();
  });

  test('edit opens the library editor and keeps the drawer open', async () => {
    await renderLibrary();

    fireEvent.click(screen.getByTestId('menu-l3-edit'));

    expect(mockOpenLibrarySymbolEditor).toHaveBeenCalledWith('l3');
    expect(mockSetDrawerMode).not.toHaveBeenCalled();
  });

  test('rename asks for the name and renames', async () => {
    mockGetPromptValue.mockResolvedValue('New name');
    await renderLibrary();

    fireEvent.click(screen.getByTestId('menu-l1-rename'));

    await waitFor(() => expect(mockRenameLibrarySymbol).toHaveBeenCalledWith('l1', 'New name'));
    expect(mockGetPromptValue).toHaveBeenCalledWith({ caption: t.name_caption, defaultValue: 'Badge' });
  });

  test('a cancelled rename does nothing', async () => {
    mockGetPromptValue.mockResolvedValue(null);
    await renderLibrary();

    fireEvent.click(screen.getByTestId('menu-l1-rename'));

    await waitFor(() => expect(mockGetPromptValue).toHaveBeenCalled());
    expect(mockRenameLibrarySymbol).not.toHaveBeenCalled();
  });

  test('delete passes the id and the name', async () => {
    await renderLibrary();

    fireEvent.click(screen.getByTestId('menu-l2-delete'));

    expect(mockDeleteLibrarySymbol).toHaveBeenCalledWith('l2', 'logo');
  });

  test('export from the menu exports that item, or the selection when the item is in it', async () => {
    await renderLibrary();

    fireEvent.click(screen.getByTestId('menu-l2-export'));
    expect(mockExportSymbols).toHaveBeenLastCalledWith([{ id: 'l2', kind: 'library' }]);

    fireEvent.click(screen.getByTestId('item-l1'));
    fireEvent.click(screen.getByTestId('item-l3'), { metaKey: true });
    fireEvent.click(screen.getByTestId('menu-l3-export'));
    expect(mockExportSymbols).toHaveBeenLastCalledWith([
      { id: 'l1', kind: 'library' },
      { id: 'l3', kind: 'library' },
    ]);
  });

  test('select all and the toolbar export act on what the search shows', async () => {
    await renderLibrary();

    expect(screen.getByText(t.export).closest('button')).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText(t.search), { target: { value: 'badge' } });
    fireEvent.click(screen.getByText(t.select_all));
    fireEvent.click(screen.getByText(t.export));

    expect(mockExportSymbols).toHaveBeenCalledWith([
      { id: 'l1', kind: 'library' },
      { id: 'l3', kind: 'library' },
    ]);
  });

  test('desktop: no backup reminder', async () => {
    await renderLibrary();

    expect(screen.queryByText(t.web_backup_reminder)).not.toBeInTheDocument();
  });

  test.each([false, true])('imports files or a folder (web: %s)', async (web) => {
    mockIsWeb.mockReturnValue(web);
    await renderLibrary();

    expect(screen.queryByText(t.web_backup_reminder) !== null).toBe(web);

    fireEvent.mouseEnter(screen.getByText(t.import));
    fireEvent.click(await screen.findByText(t.import_folder));
    expect(mockImportSymbols).toHaveBeenLastCalledWith({ folder: true });

    fireEvent.click(await screen.findByText(t.import_files));
    expect(mockImportSymbols).toHaveBeenLastCalledWith();
  });

  test('dropping files imports them', async () => {
    await renderLibrary();

    const dataTransfer = { files: [], items: [], types: ['Files'] };

    fireEvent.drop(screen.getByTestId('symbol-library-drop'), { dataTransfer });

    expect(mockImportDroppedSymbols).toHaveBeenCalledWith(expect.objectContaining({ types: ['Files'] }));
  });
});
