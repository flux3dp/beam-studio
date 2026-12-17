import React from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

const mockAddDialogComponent = jest.fn();
const mockIsIdExist = jest.fn();
const mockPopDialogById = jest.fn();
const mockGetSymbolDefs = jest.fn();
const mockExportSymbols = jest.fn();
const mockList = jest.fn();
const mockUseNewShortcutsScope = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: any[]) => mockAddDialogComponent(...args),
  isIdExist: (...args: any[]) => mockIsIdExist(...args),
  popDialogById: (...args: any[]) => mockPopDialogById(...args),
}));
jest.mock('@core/app/svgedit/symbolDef/getters', () => ({
  getSymbolDefs: () => mockGetSymbolDefs(),
  getSymbolName: (def: Element) => def.getAttribute('data-symbol-name'),
}));
jest.mock('@core/app/svgedit/symbolDef/library/actions', () => ({
  exportSymbols: (...args: any[]) => mockExportSymbols(...args),
}));
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => () => mockUseNewShortcutsScope());
jest.mock('@core/implementations/symbolLibrary', () => ({ list: () => mockList() }));

import ExportSymbolsModal, { showExportSymbolsModal } from './index';

const t = i18n.lang.symbol;

const makeDef = (id: string, name: string) => {
  const def = document.createElementNS('http://www.w3.org/2000/svg', 'symbol');

  def.setAttribute('data-symbol-def', id);
  def.setAttribute('data-symbol-name', name);

  return def;
};

const getOk = () => screen.getByText(t.export).closest('button')!;

describe('test ExportSymbolsModal', () => {
  const onClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSymbolDefs.mockReturnValue([makeDef('d1', 'Badge'), makeDef('d2', 'Logo')]);
    mockList.mockResolvedValue([{ id: 'l1', name: 'Star', thumbnail: '', updatedAt: 0 }]);
  });

  test('checks every symbol of the file and of the library by default', async () => {
    render(<ExportSymbolsModal onClose={onClose} />);

    await screen.findByText('Star');

    ['Badge', 'Logo', 'Star'].forEach((name) => expect(screen.getByLabelText(name)).toBeChecked());
    expect(screen.getByText(t.this_file)).toBeInTheDocument();
    expect(screen.getByText(t.library)).toBeInTheDocument();
    expect(mockUseNewShortcutsScope).toHaveBeenCalled();
  });

  test('exports everything checked and closes', async () => {
    render(<ExportSymbolsModal onClose={onClose} />);
    await screen.findByText('Star');

    fireEvent.click(getOk());

    await waitFor(() =>
      expect(mockExportSymbols).toHaveBeenCalledWith([
        { id: 'd1', kind: 'file' },
        { id: 'd2', kind: 'file' },
        { id: 'l1', kind: 'library' },
      ]),
    );
    expect(onClose).toHaveBeenCalled();
  });

  test('exports one symbol when only one is left checked', async () => {
    render(<ExportSymbolsModal onClose={onClose} />);
    await screen.findByText('Star');

    fireEvent.click(screen.getByLabelText('Badge'));
    fireEvent.click(screen.getByLabelText('Star'));
    expect(screen.getByLabelText('Badge')).not.toBeChecked();

    fireEvent.click(getOk());

    await waitFor(() => expect(mockExportSymbols).toHaveBeenCalledWith([{ id: 'd2', kind: 'file' }]));
  });

  test('cannot export when nothing is checked', async () => {
    render(<ExportSymbolsModal onClose={onClose} />);
    await screen.findByText('Star');

    ['Badge', 'Logo', 'Star'].forEach((name) => fireEvent.click(screen.getByLabelText(name)));

    expect(getOk()).toBeDisabled();
  });

  test('says there is nothing to export when there are no symbols', async () => {
    mockGetSymbolDefs.mockReturnValue([]);
    mockList.mockResolvedValue([]);
    render(<ExportSymbolsModal onClose={onClose} />);

    await waitFor(() => expect(mockList).toHaveBeenCalled());
    expect(screen.getByText(t.no_symbols_to_export)).toBeInTheDocument();
    expect(getOk()).toBeDisabled();
    expect(screen.queryByText(t.this_file)).not.toBeInTheDocument();
  });

  test('cancel closes without exporting', async () => {
    render(<ExportSymbolsModal onClose={onClose} />);
    await screen.findByText('Star');

    fireEvent.click(screen.getByLabelText('Close'));

    expect(onClose).toHaveBeenCalled();
    expect(mockExportSymbols).not.toHaveBeenCalled();
  });

  describe('showExportSymbolsModal', () => {
    test('adds the dialog once', () => {
      mockIsIdExist.mockReturnValue(false);
      showExportSymbolsModal();

      expect(mockAddDialogComponent).toHaveBeenCalledWith('export-symbols-modal', expect.anything());

      mockAddDialogComponent.mockClear();
      mockIsIdExist.mockReturnValue(true);
      showExportSymbolsModal();

      expect(mockAddDialogComponent).not.toHaveBeenCalled();
    });

    test('closing the dialog pops it', () => {
      mockIsIdExist.mockReturnValue(false);
      showExportSymbolsModal();

      mockAddDialogComponent.mock.calls[0][1].props.onClose();

      expect(mockPopDialogById).toHaveBeenCalledWith('export-symbols-modal');
    });
  });
});
