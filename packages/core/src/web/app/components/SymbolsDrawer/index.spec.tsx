import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import i18n from '@core/helpers/i18n';

jest.mock('./FileSymbols', () => () => <div data-testid="file-symbols" />);
jest.mock('./LibrarySymbols', () => () => <div data-testid="library-symbols" />);

import SymbolsDrawer, { openSymbolsDrawer } from './index';
import { useSymbolsDrawerStore } from './store';

const t = i18n.lang.symbol;

describe('test SymbolsDrawer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('opens on the file tab', () => {
    render(<SymbolsDrawer />);

    expect(screen.getByText(t.symbols)).toBeInTheDocument();
    expect(screen.getByTestId('file-symbols')).toBeInTheDocument();
    expect(screen.queryByTestId('library-symbols')).not.toBeInTheDocument();
  });

  test('the Segmented switches between the file and library tabs', () => {
    render(<SymbolsDrawer />);

    fireEvent.click(screen.getByText(t.library));
    expect(screen.getByTestId('library-symbols')).toBeInTheDocument();
    expect(screen.queryByTestId('file-symbols')).not.toBeInTheDocument();
    expect(useSymbolsDrawerStore.getState().tab).toBe('library');

    fireEvent.click(screen.getByText(t.this_file));
    expect(screen.getByTestId('file-symbols')).toBeInTheDocument();
    expect(useSymbolsDrawerStore.getState().tab).toBe('file');
  });

  test('keeps the tab of the store, so it reopens where it was left', () => {
    useSymbolsDrawerStore.setState({ tab: 'library' });
    render(<SymbolsDrawer />);

    expect(screen.getByTestId('library-symbols')).toBeInTheDocument();
  });

  test('the close button closes the drawer', () => {
    useCanvasStore.setState({ drawerMode: 'symbols' });
    render(<SymbolsDrawer />);

    fireEvent.click(screen.getByRole('button'));

    expect(useCanvasStore.getState().drawerMode).toBe('none');
  });

  test('openSymbolsDrawer opens the drawer on the given tab', () => {
    openSymbolsDrawer('library');

    expect(useSymbolsDrawerStore.getState().tab).toBe('library');
    expect(useCanvasStore.getState().drawerMode).toBe('symbols');
  });
});
