import { act, renderHook, waitFor } from '@testing-library/react';

const mockIsWeb = jest.fn(() => false);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockFlush = jest.fn();

jest.mock('@core/implementations/menu', () => ({ flushPendingChanges: () => mockFlush() }));

import { MenuEvents, TabEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';

import { useFindMenuSnapshotStore } from './menuSnapshotStore';
import { activateNativeMenuEntry, fetchNativeMenuEntries } from './nativeMenu';
import { useMenuEntries } from './useMenuEntries';

const mockInvoke = communicator.invoke as jest.Mock;
const mockOn = communicator.on as jest.Mock;

const snapshot = [
  { disabled: false, id: 'PREFERENCE', label: 'Preferences', path: ['Beam Studio'], shortcut: '⌘,', token: '1.0' },
  { disabled: true, id: 'OFFSET', label: 'Offset', path: ['Edit', 'Path'], token: '1.1' },
];

describe('native menu client', () => {
  beforeEach(() => jest.clearAllMocks());

  test('applies pending menu changes, then asks the main process for the snapshot', async () => {
    mockInvoke.mockResolvedValueOnce(snapshot);

    expect(await fetchNativeMenuEntries()).toEqual([
      { ...snapshot[0], order: 0 },
      { ...snapshot[1], order: 1 },
    ]);
    expect(mockFlush).toHaveBeenCalled();
    expect(mockInvoke).toHaveBeenCalledWith(MenuEvents.FindMenuSnapshot);
    expect(mockFlush.mock.invocationCallOrder[0]).toBeLessThan(mockInvoke.mock.invocationCallOrder[0]);
  });

  test('no snapshot (another tab has the focus) is an error', async () => {
    mockInvoke.mockResolvedValueOnce(null);

    await expect(fetchNativeMenuEntries()).rejects.toThrow();
  });

  test('activation sends the token only, and reports a refusal', async () => {
    mockInvoke.mockResolvedValueOnce(false);

    expect(await activateNativeMenuEntry('1.0')).toBe(false);
    expect(mockInvoke).toHaveBeenCalledWith(MenuEvents.FindMenuActivate, '1.0');
    expect(mockFlush).toHaveBeenCalled();
  });
});

describe('useMenuEntries', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
  });

  test('desktop: loading, then the snapshot; asked again when the menu is rebuilt or the tab is focused', async () => {
    mockInvoke.mockResolvedValue(snapshot);

    const { result, unmount } = renderHook(() => useMenuEntries());

    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.entries.map(({ id }) => id)).toEqual(['PREFERENCE', 'OFFSET']);

    const channels = mockOn.mock.calls.map(([channel]) => channel);

    expect(channels).toEqual(expect.arrayContaining([MenuEvents.UpdateMenu, TabEvents.TabFocused]));

    const [, reload] = mockOn.mock.calls.find(([channel]) => channel === MenuEvents.UpdateMenu)!;

    mockInvoke.mockResolvedValue([snapshot[0]]);
    await act(async () => reload());
    expect(result.current.entries).toHaveLength(1);

    unmount();
    expect(communicator.off).toHaveBeenCalledWith(MenuEvents.UpdateMenu, reload);
  });

  test('desktop: a failed snapshot can be retried', async () => {
    mockInvoke.mockRejectedValueOnce(new Error('no ipc'));

    const { result } = renderHook(() => useMenuEntries());

    await waitFor(() => expect(result.current.status).toBe('error'));

    mockInvoke.mockResolvedValueOnce(snapshot);
    await act(async () => result.current.retry());
    expect(result.current.status).toBe('ready');
    expect(result.current.entries).toHaveLength(2);
  });

  test('web: the published top bar tree, no request to anyone', () => {
    mockIsWeb.mockReturnValue(true);
    useFindMenuSnapshotStore.setState({
      nodes: [
        { children: [{ hotkey: 'preferences', id: 'PREFERENCE', type: 'item' }], label: 'File', type: 'submenu' },
      ],
    });

    const { result } = renderHook(() => useMenuEntries());

    expect(result.current.status).toBe('ready');
    expect(result.current.entries.map(({ id, path }) => [id, path])).toEqual([['PREFERENCE', ['File']]]);
    expect(mockInvoke).not.toHaveBeenCalled();
  });
});
