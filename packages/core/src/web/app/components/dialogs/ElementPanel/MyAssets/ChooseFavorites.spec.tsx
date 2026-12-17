import React, { use } from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import { readFavorites } from '@core/helpers/myAssets/libraryStorage';
import { useMyAssetsStore } from '@core/helpers/myAssets/store';

import { getSectionPanelId, ICONS_SECTION_KEY } from '../sections';

import ChooseFavoritesBar from './ChooseFavoritesBar';
import { ElementLibraryContext } from './ElementLibraryContext';
import ElementLibraryProvider from './ElementLibraryProvider';

/** Stands in for a star tile of the Icons grid */
const TileProbe = ({ iconKey }: { iconKey: string }) => {
  const library = use(ElementLibraryContext)!;

  return (
    <button
      aria-pressed={library.choosing ? library.favoriteKeys.has(iconKey) : undefined}
      onClick={() => library.toggleFavorite({ key: iconKey, kind: 'builtin' })}
      type="button"
    >
      tile {iconKey}
    </button>
  );
};

const renderDrawer = (open = true) => {
  const tree = (isOpen: boolean) => (
    <ElementPanelContext value={{ open: isOpen } as any}>
      <ElementLibraryProvider insertAsset={jest.fn()}>
        <div id={getSectionPanelId(ICONS_SECTION_KEY)}>
          <ChooseFavoritesBar />
          <TileProbe iconKey="basic/icon-star" />
        </div>
        <button type="button">outside</button>
      </ElementLibraryProvider>
    </ElementPanelContext>
  );
  const result = render(tree(open));

  return { ...result, setOpen: (isOpen: boolean) => result.rerender(tree(isOpen)) };
};

describe('Choose favorites', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
    useMyAssetsStore.setState({ artwork: [], bucket: null, favorites: [], loaded: false, unavailable: false });
  });

  test('renders nothing in the generators picker, which has no library', () => {
    const { container } = render(<ChooseFavoritesBar />);

    expect(container).toBeEmptyDOMElement();
  });

  test('keeps deletion keys on a favorite tile away from the canvas', () => {
    const { getByRole, getByText } = renderDrawer();

    fireEvent.click(getByRole('button', { name: 'Choose favorites' }));

    const tile = getByText('tile basic/icon-star');

    expect(fireEvent.keyDown(tile, { key: 'Backspace' })).toBe(false);
    expect(fireEvent.keyDown(tile, { key: 'Delete' })).toBe(false);
    expect(fireEvent.keyDown(getByText('outside'), { key: 'Delete' })).toBe(true);
  });

  test('keeps an icon with one activation per toggle, says so, and Done ends the mode', () => {
    const { getByRole, getByText, queryByText } = renderDrawer();

    // before the first stored choice, the device-local disclosure sits beside the button
    expect(getByText(/Kept on this device/)).toBeInTheDocument();
    expect(getByRole('button', { name: 'tile basic/icon-star' })).not.toHaveAttribute('aria-pressed');

    fireEvent.click(getByRole('button', { name: 'Choose favorites' }));

    expect(getByText('Choose icons to keep.')).toBeInTheDocument();

    const tile = getByRole('button', { name: 'tile basic/icon-star' });

    expect(tile).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(tile);
    expect(tile).toHaveAttribute('aria-pressed', 'true');
    expect(getByRole('status')).toHaveTextContent('Added to favorites');
    expect(queryByText(/Kept on this device/)).toBeNull();

    fireEvent.click(tile);
    expect(tile).toHaveAttribute('aria-pressed', 'false');
    expect(getByRole('status')).toHaveTextContent('Removed from favorites');

    fireEvent.click(tile);
    expect(tile).toHaveAttribute('aria-pressed', 'true');
    expect(readFavorites()).toEqual([expect.objectContaining({ key: 'basic/icon-star', kind: 'builtin' })]);

    fireEvent.click(getByRole('button', { name: 'Done' }));

    expect(getByRole('button', { name: 'Choose favorites' })).toHaveFocus();
    expect(tile).not.toHaveAttribute('aria-pressed');
    // the choice made is kept
    expect(readFavorites()).toHaveLength(1);
  });

  test('Esc in the Icons grid ends the mode instead of closing the drawer', () => {
    const { getByRole } = renderDrawer();

    fireEvent.click(getByRole('button', { name: 'Choose favorites' }));

    const outside = jest.fn();

    document.addEventListener('keydown', outside);
    fireEvent.keyDown(getByRole('button', { name: 'tile basic/icon-star' }), { key: 'Escape' });

    expect(outside).not.toHaveBeenCalled();
    expect(getByRole('button', { name: 'Choose favorites' })).toBeInTheDocument();
    document.removeEventListener('keydown', outside);
  });

  test('Esc elsewhere is left to the drawer', () => {
    const { getByRole } = renderDrawer();

    fireEvent.click(getByRole('button', { name: 'Choose favorites' }));
    fireEvent.keyDown(getByRole('button', { name: 'outside' }), { key: 'Escape' });

    expect(getByRole('button', { name: 'Done' })).toBeInTheDocument();
  });

  test('closing the drawer ends the mode', () => {
    const { getByRole, setOpen } = renderDrawer();

    fireEvent.click(getByRole('button', { name: 'Choose favorites' }));
    setOpen(false);
    setOpen(true);

    expect(getByRole('button', { name: 'Choose favorites' })).toBeInTheDocument();
  });

  test('a failed write keeps the previous state and says the save failed', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const { getByRole } = renderDrawer();

    fireEvent.click(getByRole('button', { name: 'Choose favorites' }));
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    act(() => {
      fireEvent.click(getByRole('button', { name: 'tile basic/icon-star' }));
    });

    expect(getByRole('button', { name: 'tile basic/icon-star' })).toHaveAttribute('aria-pressed', 'false');
    expect(getByRole('status')).toHaveTextContent("Couldn't save. Try again.");
  });
});
