import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { sprintf } from 'sprintf-js';

import i18n from '@core/helpers/i18n';

const mockSetDrawerMode = jest.fn();
const mockAddCommandToHistory = jest.fn();
const mockSelectOnly = jest.fn();
const mockSelectInstanceParts = jest.fn();
const mockClearSelection = jest.fn();
const mockEnterSymbolEditMode = jest.fn();
const mockDeleteSymbolDef = jest.fn();
const mockInsertSymbolInstance = jest.fn();
const mockAddFileSymbolToLibrary = jest.fn();
const mockConfirm = jest.fn();
const mockExportSymbols = jest.fn();
const mockMakeSymbolThumbnail = jest.fn();
const mockUnlinkAllInstancesOf = jest.fn();
const mockCall = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: any) => any) => selector({ setDrawerMode: mockSetDrawerMode }),
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: (...args: any[]) => mockClearSelection(...args),
  selectOnly: (...args: any[]) => mockSelectOnly(...args),
}));
jest.mock('@core/app/svgedit/symbolDef/editMode/session', () => ({
  enterSymbolEditMode: (...args: any[]) => mockEnterSymbolEditMode(...args),
}));
jest.mock('@core/app/svgedit/symbolDef/fileSymbols', () => ({
  deleteSymbolDef: (...args: any[]) => mockDeleteSymbolDef(...args),
  insertSymbolInstance: (...args: any[]) => mockInsertSymbolInstance(...args),
  selectInstanceParts: (...args: any[]) => mockSelectInstanceParts(...args),
}));
// the getters read the document the spec lays out
jest.mock('@core/app/svgedit/symbolDef/getters', () => ({
  countInstances: (id: string) =>
    new Set(
      Array.from(document.querySelectorAll(`#svgcontent [data-symbol-ref="${id}"][data-symbol-instance]`)).map((g) =>
        g.getAttribute('data-symbol-instance'),
      ),
    ).size,
  getDefLayerGroups: () => [],
  getSymbolDefs: () => Array.from(document.querySelectorAll('#svg_defs symbol[data-symbol-def]')),
  getSymbolName: (def: Element) => def.getAttribute('data-symbol-name'),
}));
jest.mock('@core/app/svgedit/symbolDef/library/actions', () => ({
  addFileSymbolToLibrary: (...args: any[]) => mockAddFileSymbolToLibrary(...args),
  confirm: (...args: any[]) => mockConfirm(...args),
  exportSymbols: (...args: any[]) => mockExportSymbols(...args),
}));
jest.mock('@core/app/svgedit/symbolDef/library/symbolFile', () => ({
  collectReferencedDefs: () => [],
  makeSymbolThumbnail: (...args: any[]) => mockMakeSymbolThumbnail(...args),
}));
jest.mock('@core/app/svgedit/symbolDef/unlinkSymbol', () => ({
  unlinkAllInstancesOf: (...args: any[]) => mockUnlinkAllInstancesOf(...args),
}));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: any) => callback({ Canvas: { call: (...args: any[]) => mockCall(...args) } }),
}));
jest.mock('./SymbolGrid', () => ({ emptyHint, emptyText, getMenu, items, onItemClick, onOpen, selected }: any) => (
  <div>
    {!items.length && <div>{emptyText}</div>}
    {!items.length && <div>{emptyHint}</div>}
    {items.map((item: any) => (
      <div key={item.id}>
        <div
          data-selected={selected.has(item.id)}
          data-testid={`item-${item.id}`}
          onClick={(event) => onItemClick(item.id, event)}
          onDoubleClick={() => onOpen(item)}
        >
          {item.name} | {item.sub} | {item.thumbnail}
        </div>
        {getMenu(item).map(({ disabled, key, onClick }: any) => (
          <button data-testid={`menu-${item.id}-${key}`} disabled={disabled} key={key} onClick={onClick} type="button">
            {key}
          </button>
        ))}
      </div>
    ))}
  </div>
));

import FileSymbols from './FileSymbols';

const t = i18n.lang.symbol;

const layout = () => {
  document.body.innerHTML = `
    <svg id="svgcanvas">
      <svg id="svg_defs"><defs>
        <symbol id="s1" data-symbol-def="d1" data-symbol-name="Badge"></symbol>
        <symbol id="s2" data-symbol-def="d2" data-symbol-name="Logo"></symbol>
      </defs></svg>
      <g id="svgcontent">
        <g class="layer">
          <g id="i1" data-symbol-instance="inst-1" data-symbol-ref="d1"></g>
          <g id="i2" data-symbol-instance="inst-2" data-symbol-ref="d1"></g>
        </g>
      </g>
    </svg>`;
};

/** renders and lets the thumbnails settle */
const renderFileSymbols = async () => {
  await act(async () => {
    render(<FileSymbols />);
  });
};

describe('test FileSymbols', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    layout();
    mockMakeSymbolThumbnail.mockImplementation(async (def: Element) => `thumb-${def.id}`);
  });

  test('lists the definitions with their instance counts and thumbnails', async () => {
    await renderFileSymbols();

    expect(screen.getByTestId('item-d1')).toHaveTextContent(`Badge | ${sprintf(t.instance_count, 2)}`);
    expect(screen.getByTestId('item-d2')).toHaveTextContent(`Logo | ${sprintf(t.instance_count, 0)}`);
    await waitFor(() => expect(screen.getByTestId('item-d1')).toHaveTextContent('thumb-s1'));
  });

  test('shows the empty text without definitions', async () => {
    document.querySelectorAll('symbol').forEach((s) => s.remove());
    await renderFileSymbols();

    expect(screen.getByText(t.no_symbols)).toBeInTheDocument();
    expect(screen.getByText(sprintf(t.create_hint, t.convert_to_symbol))).toBeInTheDocument();
    expect(screen.queryByText(t.select_all)).not.toBeInTheDocument();
  });

  test('insert places an instance, selects it and closes the drawer', async () => {
    const instance = document.getElementById('i1');

    mockInsertSymbolInstance.mockReturnValue({ cmd: 'insert-cmd', instance, parts: [instance] });
    await renderFileSymbols();

    fireEvent.click(screen.getByTestId('menu-d1-insert'));

    expect(mockInsertSymbolInstance).toHaveBeenCalledWith('d1');
    expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
    expect(mockAddCommandToHistory).toHaveBeenCalledWith('insert-cmd');
    expect(mockSelectInstanceParts).toHaveBeenCalledWith([instance]);
    expect(mockCall).toHaveBeenCalledWith('changed', [instance]);
  });

  test('a double click inserts too', async () => {
    mockInsertSymbolInstance.mockReturnValue({
      cmd: 'insert-cmd',
      instance: document.getElementById('i1'),
      parts: [document.getElementById('i1')],
    });
    await renderFileSymbols();

    fireEvent.doubleClick(screen.getByTestId('item-d2'));

    expect(mockInsertSymbolInstance).toHaveBeenCalledWith('d2');
    expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
  });

  test('an insert that places nothing keeps the drawer open', async () => {
    mockInsertSymbolInstance.mockReturnValue(null);
    await renderFileSymbols();

    fireEvent.click(screen.getByTestId('menu-d1-insert'));

    expect(mockSetDrawerMode).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('edit closes the drawer and enters the edit mode', async () => {
    await renderFileSymbols();

    fireEvent.click(screen.getByTestId('menu-d2-edit'));

    expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
    expect(mockEnterSymbolEditMode).toHaveBeenCalledWith('d2');
  });

  test('add to library adds the definition and keeps the drawer open', async () => {
    await renderFileSymbols();

    fireEvent.click(screen.getByTestId('menu-d1-library'));

    expect(mockAddFileSymbolToLibrary).toHaveBeenCalledWith('d1');
    expect(mockSetDrawerMode).not.toHaveBeenCalled();
  });

  test('export from the menu exports that item, or the selection when the item is in it', async () => {
    await renderFileSymbols();

    fireEvent.click(screen.getByTestId('menu-d1-export'));
    expect(mockExportSymbols).toHaveBeenLastCalledWith([{ id: 'd1', kind: 'file' }]);

    fireEvent.click(screen.getByText(t.select_all));
    fireEvent.click(screen.getByTestId('menu-d1-export'));
    expect(mockExportSymbols).toHaveBeenLastCalledWith([
      { id: 'd1', kind: 'file' },
      { id: 'd2', kind: 'file' },
    ]);
  });

  test('the toolbar exports and adds the selection to the library', async () => {
    await renderFileSymbols();

    expect(screen.getByText(t.export).closest('button')).toBeDisabled();

    fireEvent.click(screen.getByTestId('item-d2'));
    fireEvent.click(screen.getByText(t.export));
    expect(mockExportSymbols).toHaveBeenCalledWith([{ id: 'd2', kind: 'file' }]);

    fireEvent.click(screen.getByText(t.select_all));
    await act(async () => {
      fireEvent.click(screen.getByText(t.add_to_library));
    });
    expect(mockAddFileSymbolToLibrary.mock.calls).toEqual([['d1'], ['d2']]);
  });

  test('unlink all is disabled without instances', async () => {
    await renderFileSymbols();

    expect(screen.getByTestId('menu-d1-unlink')).not.toBeDisabled();
    expect(screen.getByTestId('menu-d2-unlink')).toBeDisabled();
  });

  test('unlink all asks with the count, then unlinks and records the step', async () => {
    const cmd = { isEmpty: () => false };

    mockConfirm.mockResolvedValue(true);
    mockUnlinkAllInstancesOf.mockReturnValue(cmd);
    await renderFileSymbols();

    fireEvent.click(screen.getByTestId('menu-d1-unlink'));

    await waitFor(() => expect(mockAddCommandToHistory).toHaveBeenCalledWith(cmd));
    expect(mockConfirm).toHaveBeenCalledWith(sprintf(t.unlink_all_confirm, 2, 'Badge'));
    expect(mockClearSelection).toHaveBeenCalled();
    expect(mockUnlinkAllInstancesOf).toHaveBeenCalledWith('d1');
  });

  test('a cancelled unlink all does nothing', async () => {
    mockConfirm.mockResolvedValue(false);
    await renderFileSymbols();

    fireEvent.click(screen.getByTestId('menu-d1-unlink'));

    await waitFor(() => expect(mockConfirm).toHaveBeenCalled());
    expect(mockUnlinkAllInstancesOf).not.toHaveBeenCalled();
  });

  test('delete asks with the count, then deletes and records the step', async () => {
    const cmd = { isEmpty: () => false };

    mockConfirm.mockResolvedValue(true);
    mockDeleteSymbolDef.mockReturnValue(cmd);
    await renderFileSymbols();

    fireEvent.click(screen.getByTestId('menu-d1-delete'));

    await waitFor(() => expect(mockAddCommandToHistory).toHaveBeenCalledWith(cmd));
    expect(mockConfirm).toHaveBeenCalledWith(sprintf(t.delete_confirm, 'Badge', 2));
    expect(mockDeleteSymbolDef).toHaveBeenCalledWith('d1');
  });

  test('a delete that changed nothing is not recorded', async () => {
    mockConfirm.mockResolvedValue(true);
    mockDeleteSymbolDef.mockReturnValue({ isEmpty: () => true });
    await renderFileSymbols();

    fireEvent.click(screen.getByTestId('menu-d2-delete'));

    await waitFor(() => expect(mockDeleteSymbolDef).toHaveBeenCalledWith('d2'));
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  describe('following the document', () => {
    test('refreshes the instance count when an instance is unlinked', async () => {
      await renderFileSymbols();

      document.getElementById('i2')!.removeAttribute('data-symbol-instance');

      await waitFor(() => expect(screen.getByTestId('item-d1')).toHaveTextContent(sprintf(t.instance_count, 1)));
    });

    test('refreshes the instance count when an instance is linked again', async () => {
      await renderFileSymbols();

      const g = document.getElementById('i1')!;

      g.removeAttribute('data-symbol-instance');
      await waitFor(() => expect(screen.getByTestId('item-d1')).toHaveTextContent(sprintf(t.instance_count, 1)));

      g.setAttribute('data-symbol-instance', 'inst-1');
      await waitFor(() => expect(screen.getByTestId('item-d1')).toHaveTextContent(sprintf(t.instance_count, 2)));
    });

    test('refreshes when an instance is added, and when a definition is added or renamed', async () => {
      await renderFileSymbols();

      const instance = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      instance.setAttribute('data-symbol-instance', 'inst-3');
      instance.setAttribute('data-symbol-ref', 'd2');
      document.querySelector('#svgcontent .layer')!.appendChild(instance);
      await waitFor(() => expect(screen.getByTestId('item-d2')).toHaveTextContent(sprintf(t.instance_count, 1)));

      document.getElementById('s1')!.setAttribute('data-symbol-name', 'Renamed');

      const def = document.createElementNS('http://www.w3.org/2000/svg', 'symbol');

      def.setAttribute('data-symbol-def', 'd3');
      def.setAttribute('data-symbol-name', 'New');
      document.querySelector('#svg_defs defs')!.appendChild(def);

      await waitFor(() => expect(screen.getByTestId('item-d3')).toHaveTextContent('New'));
      expect(screen.getByTestId('item-d1')).toHaveTextContent('Renamed');
    });
  });
});
