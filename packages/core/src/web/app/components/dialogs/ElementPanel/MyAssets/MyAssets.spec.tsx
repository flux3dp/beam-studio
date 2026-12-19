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

jest.mock(
  '../Element/importIcon',
  () =>
    (...args: any[]) =>
      mockImportIcon(...args),
);

const mockImportElementToCanvas = jest.fn();

jest.mock('../utils/importElement', () => ({
  importElementToCanvas: (...args: any[]) => mockImportElementToCanvas(...args),
}));

const mockCheckSelection = jest.fn();
const mockCaptureSelection = jest.fn();

jest.mock('@core/helpers/myAssets/capture', () => ({
  captureSelection: (...args: any[]) => mockCaptureSelection(...args),
  checkSelection: (...args: any[]) => mockCheckSelection(...args),
  getSelectionMembers: (selected: Element | null) => (selected ? [selected] : []),
}));

const mockCanInsertIntoCurrentLayer = jest.fn();
const mockInsertArtwork = jest.fn();
const mockIsLargerThanWorkarea = jest.fn();

jest.mock('@core/helpers/myAssets/insertArtwork', () => ({
  canInsertIntoCurrentLayer: () => mockCanInsertIntoCurrentLayer(),
  insertArtwork: (...args: any[]) => mockInsertArtwork(...args),
  isLargerThanWorkarea: (...args: any[]) => mockIsLargerThanWorkarea(...args),
}));

jest.mock('@core/app/stores/selectedElementStore', () => {
  const { create } = jest.requireActual('zustand');

  return {
    useSelectedElementStore: create(() => ({ selectedElement: null, selectedElements: [] })),
  };
});

import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { getCurrentUser, getNPIconByID } from '@core/helpers/api/flux-id';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { readArtwork } from '@core/helpers/myAssets/libraryStorage';
import { getPrincipalBucket } from '@core/helpers/myAssets/principal';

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

let mockHistoryIcons: any[] = [];

const renderMyAssets = () =>
  render(
    <ElementPanelContext
      value={
        { addToHistory: mockAddToHistory, historyIcons: mockHistoryIcons, selectElement: mockSelectElement } as any
      }
    >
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
    mockCheckSelection.mockReturnValue('empty');
    mockCanInsertIntoCurrentLayer.mockReturnValue(true);
    mockIsLargerThanWorkarea.mockReturnValue(false);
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
    expect(mockAddToHistory).toHaveBeenCalledWith({
      path: { fileName: 'icon-circle', folder: 'basic' },
      type: 'builtin',
    });
  });

  test('keeps focus for repeated keyboard insertion if the drawer stays open', async () => {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([builtin('basic/icon-circle')]));

    const { getByRole } = renderMyAssets();
    const button = getByRole('button', { name: 'Insert Circle' });

    button.focus();
    mockSelectElement.mockImplementationOnce(async () => {
      button.blur();

      return true;
    });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(button).toHaveFocus();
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

    const trigger = getByRole('button', { name: 'Remove Circle' });

    trigger.focus();
    fireEvent.click(trigger);
    trigger.blur();

    const alert = mockPopUp.mock.calls[0][0];

    expect(alert.message).toBe('Remove “Circle” from My Assets?');
    // Cancel comes first and has the focus
    expect(alert.buttons[0]).toMatchObject({ autoFocus: true, isDismiss: true, label: 'Cancel' });

    answerConfirm('Cancel');
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(readFavorites()).toHaveLength(2);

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
      JSON.stringify([
        builtin('basic/icon-circle'),
        { addedAt: 1, bucket: 'someone-else', id: '7', kind: 'np', version: 1 },
      ]),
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
    expect(getByRole('status')).toHaveTextContent('Clear library — Done');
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
    expect(filter).toHaveFocus();
    fireEvent.change(filter, { target: { value: 'zzz' } });
    fireEvent.keyDown(filter, { key: 'Escape' });
    expect(filter).toHaveValue('');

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

describe('My Assets: saved artwork', () => {
  const SVG = 'http://www.w3.org/2000/svg';
  const snapshot = {
    bounds: { height: 180, width: 350, x: 100, y: 200 },
    markup: `<g xmlns="${SVG}"><path d="M0 0L10 10"/></g>`,
  };
  const group = document.createElementNS(SVG, 'g');

  const select = (element: Element | null) =>
    act(() =>
      useSelectedElementStore.setState({ selectedElement: element, selectedElements: element ? [element] : [] }),
    );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    localStorage.clear();
    useMyAssetsStore.setState({ artwork: [], bucket: null, favorites: [], loaded: false, unavailable: false });
    useSelectedElementStore.setState({ selectedElement: null, selectedElements: [] });
    mockCheckSelection.mockImplementation((members: Element[]) => (members.length ? null : 'empty'));
    mockCaptureSelection.mockReturnValue({ snapshot });
    mockCanInsertIntoCurrentLayer.mockReturnValue(true);
    mockIsLargerThanWorkarea.mockReturnValue(false);
    mockInsertArtwork.mockReturnValue(document.createElementNS(SVG, 'g'));
  });

  test('without a selection, Save selection is off and says what to do; a fresh library shows both instructions', () => {
    const { getAllByText, getByRole, getByText } = renderMyAssets();

    expect(getByRole('button', { name: 'Save selection' })).toBeDisabled();
    expect(getByRole('button', { name: 'Save selection' })).toHaveAccessibleDescription(
      'Select artwork on the canvas to save it here.',
    );
    expect(getAllByText('Select artwork on the canvas to save it here.')).toHaveLength(2);
    expect(getByText('No favorites yet. Choose favorites in Icons.')).toBeInTheDocument();
  });

  test.each([
    ['text', 'Convert a copy of your text to paths first.'],
    ['layer', 'Choose vector shapes from one laser layer.'],
    ['unsupported', 'Choose simple vector shapes without clipping, masks or filters.'],
    ['protected', 'This selection contains protected artwork. Save the icon in Favorites instead.'],
  ])('a %s selection cannot be saved and says why', (issue, reason) => {
    mockCheckSelection.mockReturnValue(issue);

    const { getByRole, getByText } = renderMyAssets();

    select(group);

    expect(getByRole('button', { name: 'Save selection' })).toBeDisabled();
    expect(getByText(reason)).toBeInTheDocument();
  });

  test('a supported group enables it; the next default name is offered, selected; Cancel saves nothing', () => {
    const { getByRole } = renderMyAssets();

    select(group);
    fireEvent.click(getByRole('button', { name: 'Save selection' }));

    // the selection is read again on activation
    expect(mockCaptureSelection).toHaveBeenCalledWith(group, [group]);

    const name = getByRole('textbox', { name: 'Name' }) as HTMLInputElement;

    expect(name).toHaveValue('Artwork 1');
    expect(name).toHaveFocus();
    expect([name.selectionStart, name.selectionEnd]).toEqual([0, 'Artwork 1'.length]);
    expect(getByRole('group', { name: 'Save selection' })).toHaveTextContent('35 × 18 mm');

    fireEvent.click(getByRole('button', { name: 'Cancel' }));

    expect(readArtwork()).toEqual([]);
    expect(getByRole('button', { name: 'Save selection' })).toHaveFocus();
  });

  test('Escape cancels the naming form without closing the library', () => {
    const { getByRole } = renderMyAssets();

    select(group);
    fireEvent.click(getByRole('button', { name: 'Save selection' }));
    fireEvent.keyDown(getByRole('textbox', { name: 'Name' }), { key: 'Escape' });
    expect(readArtwork()).toEqual([]);
    expect(getByRole('button', { name: 'Save selection' })).toHaveFocus();
  });

  test('a selection found too large on activation says so and opens no form', () => {
    mockCaptureSelection.mockReturnValue({ issue: 'too_large' });

    const { getByRole, getByText, queryByRole } = renderMyAssets();

    select(group);
    fireEvent.click(getByRole('button', { name: 'Save selection' }));

    expect(getByText('This selection exceeds 1 MiB. Choose a smaller selection.')).toBeInTheDocument();
    expect(queryByRole('textbox', { name: 'Name' })).toBeNull();
  });

  test('saves under a name typed with an input method only once composition is over', () => {
    const { getByRole, getByText } = renderMyAssets();

    select(group);
    fireEvent.click(getByRole('button', { name: 'Save selection' }));

    const name = getByRole('textbox', { name: 'Name' });

    fireEvent.compositionStart(name);
    fireEvent.change(name, { target: { value: '店章' } });
    fireEvent.keyDown(name, { isComposing: true, key: 'Enter', keyCode: 229 });

    expect(readArtwork()).toEqual([]);

    fireEvent.compositionEnd(name);
    fireEvent.keyDown(name, { key: 'Enter', keyCode: 13 });

    expect(readArtwork()).toEqual([expect.objectContaining({ ...snapshot, name: '店章' })]);
    expect(getByText('店章')).toBeInTheDocument();
    expect(getByRole('button', { name: 'Insert 店章' })).toHaveAccessibleDescription('35 × 18 mm');
    expect(getByRole('button', { name: 'Insert 店章' })).toHaveFocus();
    expect(getByRole('status')).toHaveTextContent('Asset saved');
  });

  test('a name in use is refused in the form, which keeps the first logo', () => {
    const { getByRole } = renderMyAssets();

    select(group);
    fireEvent.click(getByRole('button', { name: 'Save selection' }));
    fireEvent.change(getByRole('textbox', { name: 'Name' }), { target: { value: 'Shop seal' } });
    fireEvent.click(getByRole('button', { name: 'Save asset' }));
    fireEvent.click(getByRole('button', { name: 'Save selection' }));
    fireEvent.change(getByRole('textbox', { name: 'Name' }), { target: { value: 'shop SEAL ' } });
    fireEvent.click(getByRole('button', { name: 'Save asset' }));

    expect(getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription(
      'This name is in use. Choose another name.',
    );
    expect(readArtwork()).toHaveLength(1);

    fireEvent.change(getByRole('textbox', { name: 'Name' }), { target: { value: '   ' } });
    fireEvent.click(getByRole('button', { name: 'Save asset' }));

    expect(getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription('Enter a name of 1–60 characters.');
  });

  test('a storage failure keeps the form and the name; one retry after freeing space saves exactly one item', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const { getByRole } = renderMyAssets();

    select(group);
    fireEvent.click(getByRole('button', { name: 'Save selection' }));
    fireEvent.change(getByRole('textbox', { name: 'Name' }), { target: { value: 'Shop seal' } });

    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    fireEvent.click(getByRole('button', { name: 'Save asset' }));

    expect(getByRole('textbox', { name: 'Name' })).toHaveValue('Shop seal');
    expect(getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription("Couldn't save. Try again.");

    setItem.mockRestore();
    fireEvent.click(getByRole('button', { name: 'Save asset' }));

    expect(readArtwork()).toHaveLength(1);
  });

  describe('with a saved item', () => {
    const saved = {
      bounds: snapshot.bounds,
      createdAt: 1,
      id: 'seal-id',
      markup: snapshot.markup,
      name: 'Shop seal',
      nameKey: 'shop seal',
      version: 1,
    };

    beforeEach(() => {
      localStorage.setItem('beam-studio-library/artwork', JSON.stringify([saved]));
    });

    test('inserts at its saved size through its own inserter, not the icon importer, and adds no Recently Used entry', async () => {
      const { getByRole } = renderMyAssets();

      expect(getByRole('button', { name: 'Insert Shop seal' })).toHaveAccessibleDescription('35 × 18 mm');

      await act(async () => {
        fireEvent.click(getByRole('button', { name: 'Insert Shop seal' }));
      });

      expect(mockSelectElement).toHaveBeenCalledWith('asset/seal-id', expect.any(Function));
      expect(mockInsertArtwork).toHaveBeenCalledWith(saved, { coveredBy: null });
      expect(mockImportElementToCanvas).not.toHaveBeenCalled();
      expect(mockAddToHistory).not.toHaveBeenCalled();
    });

    test('refuses an unusable target layer before adding anything', async () => {
      mockCanInsertIntoCurrentLayer.mockReturnValue(false);

      const { getByRole } = renderMyAssets();

      await act(async () => {
        fireEvent.click(getByRole('button', { name: 'Insert Shop seal' }));
      });

      expect(getByRole('alert')).toHaveTextContent('Choose a visible, editable laser layer to insert here.');
      expect(mockInsertArtwork).not.toHaveBeenCalled();
    });

    test('shows the extra fraction that prevents insertion at the bed width', () => {
      mockIsLargerThanWorkarea.mockReturnValue(true);
      localStorage.setItem(
        'beam-studio-library/artwork',
        JSON.stringify([{ ...saved, bounds: { ...saved.bounds, width: 4000.4 } }]),
      );

      const { getByRole } = renderMyAssets();

      expect(getByRole('button', { name: 'Insert Shop seal' })).toHaveAccessibleDescription(
        '400.04 × 18 mm This artwork is larger than the work area.',
      );
    });

    test('artwork larger than the work area keeps its size and waits for a larger one', () => {
      mockIsLargerThanWorkarea.mockReturnValue(true);

      const { getByRole, getByText } = renderMyAssets();

      expect(getByText('This artwork is larger than the work area.')).toBeInTheDocument();
      expect(getByRole('button', { name: 'Insert Shop seal' })).toHaveAttribute('aria-disabled', 'true');

      fireEvent.click(getByRole('button', { name: 'Insert Shop seal' }));

      expect(mockSelectElement).not.toHaveBeenCalled();
    });

    test('filters by a part of the personal name, and Clear filter brings it back', () => {
      const { getByRole, getByText, queryByRole } = renderMyAssets();
      const filter = getByRole('searchbox', { name: 'Filter my assets' });

      fireEvent.change(filter, { target: { value: 'sea' } });
      expect(getByRole('button', { name: 'Insert Shop seal' })).toBeInTheDocument();

      fireEvent.change(filter, { target: { value: 'logo' } });
      expect(queryByRole('button', { name: 'Insert Shop seal' })).toBeNull();
      expect(getByText('No matching assets.')).toBeInTheDocument();

      fireEvent.click(getByRole('button', { name: 'Clear filter' }));
      expect(getByRole('button', { name: 'Insert Shop seal' })).toBeInTheDocument();
    });

    test('Remove asks first and leaves the documents alone', async () => {
      const { getByRole } = renderMyAssets();

      fireEvent.click(getByRole('button', { name: 'Remove Shop seal' }));
      answerConfirm('Remove');

      await waitFor(() => expect(readArtwork()).toEqual([]));
      expect(getByRole('heading', { name: 'Saved artwork' })).toHaveFocus();
      expect(getByRole('status')).toHaveTextContent('“Shop seal” removed');
    });
  });
});

describe('My Assets: online favorites', () => {
  // made-up accounts: no real identity belongs in a test
  const ACCOUNT_A = { email: 'account-a@example.test' };
  const ACCOUNT_B = { email: 'account-b@example.test' };
  const SVG = 'http://www.w3.org/2000/svg';

  const signIn = (user: null | typeof ACCOUNT_A) =>
    act(() => {
      (getCurrentUser as jest.Mock).mockReturnValue(user);
      eventEmitterFactory.createEventEmitter('flux-id').emit('update-user', user);
    });

  const setOnline = (onLine: boolean) =>
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: onLine });

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    useMyAssetsStore.setState({ artwork: [], bucket: null, favorites: [], loaded: false, unavailable: false });
    (getCurrentUser as jest.Mock).mockReturnValue(ACCOUNT_A);
    mockCheckSelection.mockReturnValue('empty');
    setOnline(true);
    localStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify([
        { addedAt: 2, bucket: getPrincipalBucket(ACCOUNT_A, { create: true }), id: '12345', kind: 'np', version: 1 },
        { addedAt: 1, bucket: getPrincipalBucket(ACCOUNT_B), id: '999', kind: 'np', version: 1 },
      ]),
    );
  });

  afterAll(() => {
    setOnline(true);
    (getCurrentUser as jest.Mock).mockReturnValue(null);
  });

  test("lists the signed-in account's references by id, downloading nothing to show them", () => {
    const { getByRole, queryByRole } = renderMyAssets();

    expect(getByRole('button', { name: 'Insert Online icon 12345' })).toBeInTheDocument();
    expect(queryByRole('button', { name: 'Insert Online icon 999' })).toBeNull();
    expect(getNPIconByID).not.toHaveBeenCalled();
    expect(mockImportElementToCanvas).not.toHaveBeenCalled();
  });

  test('inserts once through the authenticated import, with the account check', async () => {
    mockImportElementToCanvas.mockResolvedValue(document.createElementNS(SVG, 'path'));
    // Recently Used keeps online icons with a current preview: an existing entry moves up
    mockHistoryIcons = [{ npIcon: { id: '12345', thumbnail_url: 'current-preview' }, type: 'np' }];

    const { getByRole } = renderMyAssets();

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Insert Online icon 12345' }));
    });

    expect(mockImportElementToCanvas).toHaveBeenCalledTimes(1);
    expect(mockImportElementToCanvas).toHaveBeenCalledWith(
      'np/12345',
      { coveredBy: null },
      { authorize: expect.any(Function) },
    );
    expect(mockImportElementToCanvas.mock.calls[0][2].authorize()).toBe(true);
    expect(mockAddToHistory).toHaveBeenCalledWith(mockHistoryIcons[0]);
    mockHistoryIcons = [];
  });

  test('offline, it says to connect and asks nothing of the service; Retry on reconnect inserts', async () => {
    setOnline(false);
    mockImportElementToCanvas.mockResolvedValue(document.createElementNS(SVG, 'path'));

    const { getByRole } = renderMyAssets();

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Insert Online icon 12345' }));
    });

    expect(getByRole('alert')).toHaveTextContent('Connect to insert this online icon.');
    expect(mockImportElementToCanvas).not.toHaveBeenCalled();
    // the reference can still be removed offline
    expect(getByRole('button', { name: 'Remove Online icon 12345' })).toBeInTheDocument();

    setOnline(true);
    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Retry' }));
    });

    expect(mockImportElementToCanvas).toHaveBeenCalledTimes(1);
  });

  test('a denied or missing icon keeps a removable reference and reports the failure, not an insert', async () => {
    mockImportElementToCanvas.mockResolvedValue(null);

    const { getByRole } = renderMyAssets();

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Insert Online icon 12345' }));
    });

    expect(getByRole('alert')).toHaveTextContent('This icon is unavailable.');
    expect(getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(getByRole('button', { name: 'Remove Online icon 12345' })).toBeInTheDocument();
    expect(mockAddToHistory).not.toHaveBeenCalled();
  });

  test("switching account during a pending load drops A's references and the result", async () => {
    let finish: (value: null | SVGElement) => void = () => {};

    mockImportElementToCanvas.mockImplementation(
      (_key: string, _placement: unknown, { authorize }: { authorize: () => boolean }) =>
        new Promise((resolve) => {
          finish = (value) => resolve(authorize() ? value : null);
        }),
    );

    const { getByRole, queryByRole } = renderMyAssets();

    fireEvent.click(getByRole('button', { name: 'Insert Online icon 12345' }));
    signIn(ACCOUNT_B);

    expect(queryByRole('button', { name: 'Insert Online icon 12345' })).toBeNull();
    expect(getByRole('button', { name: 'Insert Online icon 999' })).toBeInTheDocument();

    await act(async () => finish(document.createElementNS(SVG, 'path')));

    expect(mockInsertAsset).toHaveBeenCalledTimes(1);
    await expect(mockInsertAsset.mock.results[0].value).resolves.toBe(false);
    expect(queryByRole('alert')).toBeNull();

    signIn(ACCOUNT_A);
    expect(getByRole('button', { name: 'Insert Online icon 12345' })).toBeInTheDocument();

    signIn(null);
    expect(queryByRole('button', { name: /Online icon/ })).toBeNull();
  });
});
