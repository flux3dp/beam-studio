import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import { FAVORITES_STORAGE_KEY } from '@core/helpers/myAssets/constants';
import { readFavorites } from '@core/helpers/myAssets/libraryStorage';
import { useMyAssetsStore } from '@core/helpers/myAssets/store';
import type { FavoriteRecord } from '@core/helpers/myAssets/types';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

const mockImportIcon = jest.fn();

jest.mock('../Element/importIcon', () => (...args: any[]) => mockImportIcon(...args));

const mockImportElementToCanvas = jest.fn();

jest.mock('../utils/importElement', () => ({
  importElementToCanvas: (...args: any[]) => mockImportElementToCanvas(...args),
}));

import { ElementLibraryContext } from './ElementLibraryContext';
import MyAssets from './MyAssets';

const builtin = (key: string, addedAt = 1): FavoriteRecord => ({ addedAt, key, kind: 'builtin', version: 1 });

/** Answers the next confirmation with the button of that label */
const answerConfirm = (label: string) => {
  const { buttons } = mockPopUp.mock.calls.at(-1)[0];

  act(() => buttons.find((button: any) => button.label === label).onClick());
};

const mockAddToHistory = jest.fn();
const mockSelectElement = jest.fn(async (key: string, select: (key: string) => any) => (await select(key)) !== false);
const mockInsertAsset = jest.fn(async (place: (placement: any) => any) => Boolean(await place({ coveredBy: null })));

const renderMyAssets = () =>
  render(
    <ElementPanelContext value={{ addToHistory: mockAddToHistory, selectElement: mockSelectElement } as any}>
      <ElementLibraryContext value={{ insertAsset: mockInsertAsset } as any}>
        <MyAssets />
      </ElementLibraryContext>
    </ElementPanelContext>,
  );

describe('My Assets: favorites', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    localStorage.clear();
    useMyAssetsStore.setState({ artwork: [], bucket: null, favorites: [], loaded: false, unavailable: false });
    mockImportIcon.mockResolvedValue(() => 'svg');
    mockImportElementToCanvas.mockResolvedValue(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
  });

  test('a fresh library explains where favorites come from and offers no Clear library', () => {
    const { getByText, queryByRole } = renderMyAssets();

    expect(getByText(/Kept on this device/)).toBeInTheDocument();
    expect(getByText('No favorites yet. Choose favorites in Icons.')).toBeInTheDocument();
    expect(queryByRole('button', { name: 'Clear library' })).toBeNull();
  });

  test('a kept icon opens with one activation, like inserting it from Icons, and joins Recently Used', async () => {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([builtin('basic/icon-circle')]));

    const { getByRole } = renderMyAssets();

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Insert Circle' }));
    });

    expect(mockSelectElement).toHaveBeenCalledWith('basic/icon-circle', expect.any(Function));
    expect(mockImportElementToCanvas).toHaveBeenCalledWith('basic/icon-circle', { coveredBy: null });
    expect(mockAddToHistory).toHaveBeenCalledWith({ path: { fileName: 'icon-circle', folder: 'basic' }, type: 'builtin' });
  });

  test('a failed insert keeps the row, says so, offers Retry and touches no history', async () => {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([builtin('basic/icon-circle')]));
    mockImportElementToCanvas.mockResolvedValue(null);

    const { getByRole } = renderMyAssets();

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Insert Circle' }));
    });

    expect(getByRole('alert')).toHaveTextContent("Couldn't load this item.");
    expect(mockAddToHistory).not.toHaveBeenCalled();

    mockImportElementToCanvas.mockResolvedValue(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Retry' }));
    });

    expect(mockAddToHistory).toHaveBeenCalledTimes(1);
  });

  test('Remove asks first; Cancel keeps the favorite, Remove lets it go and moves focus on', async () => {
    localStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify([builtin('basic/icon-circle', 2), builtin('basic/icon-triangle', 1)]),
    );

    const { getByRole, queryByRole } = renderMyAssets();

    fireEvent.click(getByRole('button', { name: 'Remove Circle' }));

    const alert = mockPopUp.mock.calls[0][0];

    expect(alert.message).toBe('Remove “Circle” from My Assets?');
    // Cancel comes first and has the focus
    expect(alert.buttons[0]).toMatchObject({ autoFocus: true, isDismiss: true, label: 'Cancel' });

    answerConfirm('Cancel');
    await waitFor(() => expect(readFavorites()).toHaveLength(2));

    fireEvent.click(getByRole('button', { name: 'Remove Circle' }));
    answerConfirm('Remove');

    await waitFor(() => expect(queryByRole('button', { name: 'Insert Circle' })).toBeNull());
    expect(readFavorites()).toEqual([builtin('basic/icon-triangle', 1)]);
    expect(getByRole('button', { name: 'Insert Triangle' })).toHaveFocus();
    expect(getByRole('status')).toHaveTextContent('Removed from favorites');

    fireEvent.click(getByRole('button', { name: 'Remove Triangle' }));
    answerConfirm('Remove');

    await waitFor(() => expect(getByRole('heading', { name: 'Favorites' })).toHaveFocus());
  });

  test('Clear library asks first and removes everything of this profile, hidden references included', async () => {
    localStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify([builtin('basic/icon-circle'), { addedAt: 1, bucket: 'someone-else', id: '7', kind: 'np', version: 1 }]),
    );
    localStorage.setItem('elements-history', '[]');

    const { getByRole, getByText } = renderMyAssets();

    fireEvent.click(getByRole('button', { name: 'Clear library' }));

    const alert = mockPopUp.mock.calls[0][0];

    expect(alert.caption).toBe("Clear this device's library?");
    expect(alert.message).toBe('This removes all favorites and saved artwork from this profile.');

    answerConfirm('Cancel');
    expect(readFavorites()).toHaveLength(2);

    fireEvent.click(getByRole('button', { name: 'Clear library' }));
    answerConfirm('Clear library');

    await waitFor(() => expect(getByText('No favorites yet. Choose favorites in Icons.')).toBeInTheDocument());
    expect(readFavorites()).toEqual([]);
    // Recently Used is not part of the library
    expect(localStorage.getItem('elements-history')).toBe('[]');
  });

  test('filters by the shown name, locally, and Clear filter brings everything back', () => {
    localStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify([builtin('basic/icon-circle', 2), builtin('basic/icon-triangle', 1)]),
    );

    const { getByRole, getByText, queryByRole } = renderMyAssets();
    const filter = getByRole('searchbox', { name: 'Filter my assets' });

    fireEvent.change(filter, { target: { value: '  TRI ' } });

    expect(queryByRole('button', { name: 'Insert Circle' })).toBeNull();
    expect(getByRole('button', { name: 'Insert Triangle' })).toBeInTheDocument();

    fireEvent.change(filter, { target: { value: 'hexagon' } });

    expect(getByText('No matching assets.')).toBeInTheDocument();

    fireEvent.click(getByRole('button', { name: 'Clear filter' }));

    expect(getByRole('button', { name: 'Insert Circle' })).toBeInTheDocument();
    expect(getByRole('button', { name: 'Insert Triangle' })).toBeInTheDocument();
  });

  test('a built-in this version no longer has stays as a named, removable row that cannot insert', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([builtin('basic/icon-retired')]));
    mockImportIcon.mockRejectedValue(new Error('Cannot find module'));

    const { findAllByText, getAllByRole } = renderMyAssets();

    expect(await findAllByText("Couldn't load this item.")).not.toHaveLength(0);

    const [insert] = getAllByRole('button', { name: /^Insert/ });

    expect(insert).toHaveAttribute('aria-disabled', 'true');
    expect(insert).toHaveAccessibleDescription("Couldn't load this item.");
    fireEvent.click(insert);
    expect(mockSelectElement).not.toHaveBeenCalled();
    expect(getAllByRole('button', { name: /^Remove/ })).toHaveLength(1);
  });

  test('blocked storage leaves the rest working and offers Retry', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    const { getByRole } = renderMyAssets();

    expect(getByRole('alert')).toHaveTextContent('Library storage is unavailable.');

    getItem.mockRestore();
    fireEvent.click(getByRole('button', { name: 'Retry' }));

    expect(getByRole('heading', { name: 'Favorites' })).toBeInTheDocument();
  });
});
