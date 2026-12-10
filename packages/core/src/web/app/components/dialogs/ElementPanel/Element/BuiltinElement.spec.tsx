import React, { act, useCallback, useState } from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

const mockAddToHistory = jest.fn();
const mockSelectElement = jest.fn();

jest.mock('@core/app/contexts/ElementPanelContext', () => ({
  ElementPanelContext: React.createContext({
    addToHistory: mockAddToHistory,
    selectElement: mockSelectElement,
  }),
}));

const mockForceUpdate = jest.fn();

jest.mock('@core/helpers/use-force-update', () => (): (() => void) => {
  const [, setVal] = useState(0);
  const forceUpdate = useCallback(() => {
    setVal((v) => v + 1);
    mockForceUpdate();
  }, []);

  return forceUpdate;
});

const MockIconComponent = () => 'svgr-url';
const mockImportIcon = jest.fn();

jest.mock('./importIcon', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockImportIcon(...args),
}));

import { ElementLibraryContext } from '../MyAssets/ElementLibraryContext';

import BuiltinElement from './BuiltinElement';

describe('test BuiltinElement', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockImportIcon.mockResolvedValue(MockIconComponent);
  });

  it('should render correctly', async () => {
    const { container } = render(<BuiltinElement mainType="basic" path="mock-icon" />);

    expect(container).toBeEmptyDOMElement();
    await waitFor(() => expect(mockForceUpdate).toHaveBeenCalled());
    expect(container).not.toBeEmptyDOMElement();
    expect(container).toMatchSnapshot();
    expect(mockSelectElement).not.toHaveBeenCalled();
  });

  it('should render correctly when mainType missing', async () => {
    const { container } = render(<BuiltinElement path="basic/mock-icon2" />);

    expect(container).toBeEmptyDOMElement();
    await waitFor(() => expect(mockForceUpdate).toHaveBeenCalled());
    expect(container).not.toBeEmptyDOMElement();
    expect(container).toMatchSnapshot();
    expect(mockSelectElement).not.toHaveBeenCalled();
  });

  it('should render null when icon not found', async () => {
    mockImportIcon.mockRejectedValueOnce(new Error("Cannot find module './basic/mock-null.svg'"));

    const errorLog = jest.spyOn(console, 'error');
    const { container } = render(<BuiltinElement mainType="basic" path="mock-null" />);

    await waitFor(() => {
      expect(errorLog).toHaveBeenCalledTimes(1);
      expect(errorLog).toHaveBeenCalledWith(
        "Fail to load icon from '@core/app/icons/shape/basic/mock-null.svg': Error: Cannot find module './basic/mock-null.svg'",
      );
    });
    expect(container).toBeEmptyDOMElement();
    expect(mockSelectElement).not.toHaveBeenCalled();
  });

  it('should select the element on click', async () => {
    const { container } = render(<BuiltinElement mainType="basic" path="mock-icon" />);

    await waitFor(() => expect(mockForceUpdate).toHaveBeenCalled());
    await act(async () => {
      fireEvent.click(container.querySelector('button')!);
    });
    expect(mockAddToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddToHistory).toHaveBeenCalledWith({
      path: { fileName: 'mock-icon', folder: 'basic' },
      type: 'builtin',
    });
    expect(mockSelectElement).toHaveBeenCalledTimes(1);
    expect(mockSelectElement).toHaveBeenCalledWith('basic/mock-icon');
  });

  it.each([
    ['basic', 'icon-square2', 'Rounded square'],
    ['basic', 'icon-circle', 'Circle'],
    ['decor', 'i_corner-3', 'Corner 3'],
  ])('names %s/%s "%s"', async (mainType, path, name) => {
    const { findByRole } = render(<BuiltinElement mainType={mainType} path={path} />);

    const button = await findByRole('button', { name });

    expect(button).toHaveAttribute('type', 'button');
  });

  it('gives a search result the same name as in browse', async () => {
    const { findByRole } = render(<BuiltinElement path="decor/i_corner-3" />);

    expect(await findByRole('button', { name: 'Corner 3' })).toBeInTheDocument();
  });

  describe('choosing favorites (canvas drawer only)', () => {
    const mockToggleFavorite = jest.fn();
    const renderInLibrary = (choosing: boolean, favoriteKeys: string[] = []) =>
      render(
        <ElementLibraryContext
          value={{ choosing, favoriteKeys: new Set(favoriteKeys), toggleFavorite: mockToggleFavorite } as any}
        >
          <BuiltinElement mainType="basic" path="icon-circle" />
        </ElementLibraryContext>,
      );

    it('turns the tile into a toggle that keeps the icon instead of inserting it', async () => {
      const { findByRole } = renderInLibrary(true);
      const button = await findByRole('button', { name: 'Circle' });

      expect(button).toHaveAttribute('aria-pressed', 'false');
      expect(button).toHaveTextContent('\u2606');

      await act(async () => {
        fireEvent.click(button);
      });

      expect(mockToggleFavorite).toHaveBeenCalledWith({ key: 'basic/icon-circle', kind: 'builtin' });
      // the drawing, the undo history and Recently Used stay as they were
      expect(mockSelectElement).not.toHaveBeenCalled();
      expect(mockAddToHistory).not.toHaveBeenCalled();
    });

    it('shows a kept icon as pressed, with a filled star', async () => {
      const { findByRole } = renderInLibrary(true, ['basic/icon-circle']);
      const button = await findByRole('button', { name: 'Circle' });

      expect(button).toHaveAttribute('aria-pressed', 'true');
      expect(button).toHaveTextContent('\u2605');
    });

    it('is an ordinary tile outside the mode: no pressed state, and it inserts', async () => {
      const { findByRole } = renderInLibrary(false, ['basic/icon-circle']);
      const button = await findByRole('button', { name: 'Circle' });

      expect(button).not.toHaveAttribute('aria-pressed');

      await act(async () => {
        fireEvent.click(button);
      });

      expect(mockToggleFavorite).not.toHaveBeenCalled();
      expect(mockSelectElement).toHaveBeenCalledWith('basic/icon-circle');
    });
  });
});
