import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

const mockFetch = jest.fn().mockResolvedValue({ blob: async () => 'mockBlob' });

jest.spyOn(global, 'fetch').mockImplementation(mockFetch);

const mockOnFocused = jest.fn();
const mockOffFocused = jest.fn();

jest.mock('@core/app/actions/tabController', () => ({
  isFocused: false,
  offFocused: mockOffFocused,
  onFocused: mockOnFocused,
}));

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  extractFileName: (filePath: string) => filePath,
}));

const mockReadBeamFileInfo = jest.fn().mockResolvedValue({ thumbnail: 'mockThumbnail', workarea: 'fbm2' });

const mockReadBvgFileInfo = jest.fn().mockResolvedValue({});

jest.mock('@core/helpers/beam-file-helper', () => ({
  readBeamFileInfo: mockReadBeamFileInfo,
  readBvgFileInfo: mockReadBvgFileInfo,
}));

const mockCommunicator = {};

jest.mock('@core/implementations/communicator', () => ({
  off: jest.fn(),
  on: (event, handler) => {
    mockCommunicator[event] = handler;
  },
}));

const mockExists = jest.fn().mockReturnValue(true);
const mockGetFileURL = jest.fn();
const mockStatSync = jest.fn().mockReturnValue({ mtime: '', size: 0 });

jest.mock('@core/implementations/fileSystem', () => ({
  exists: mockExists,
  getFileURL: mockGetFileURL,
  statSync: mockStatSync,
}));

const mockGet = jest.fn();
const mockSet = jest.fn();

jest.mock('@core/implementations/storage', () => ({
  get: mockGet,
  set: mockSet,
}));

const mockUpdateMenu = jest.fn();

jest.mock('@core/implementations/recentMenuUpdater', () => ({
  update: mockUpdateMenu,
}));

jest.mock('@core/app/components/welcome/GridFileLocal', () => ({
  __esModule: true,
  default: ({ file, onRemove }) =>
    React.createElement(
      'mock-grid-file',
      { status: file.status, uuid: file.uuid },
      <button data-recent-focus onClick={() => onRemove(file.uuid)} type="button">
        remove {file.uuid}
      </button>,
    ),
  RECENT_FOCUS_ATTR: 'data-recent-focus',
}));
jest.mock('@core/app/components/welcome/GridNew', () => 'mock-grid-new');
jest.mock('@core/app/components/welcome/GridPlaceholder', () => 'mock-grid-placeholder');

import TabRecentFiles from './TabRecentFiles';
import tabController from '@core/app/actions/tabController';
import { TabEvents } from '@core/app/constants/ipcEvents';

describe('test TabRecentFiles', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockExists.mockReturnValue(true);
    mockFetch.mockResolvedValue({ blob: async () => 'mockBlob', ok: true });
    mockGetFileURL.mockImplementation((path: string) => path);
    tabController.isFocused = false;
    mockReadBeamFileInfo.mockResolvedValue({ thumbnail: 'mockThumbnail', workarea: 'fbm2' });
    mockReadBvgFileInfo.mockResolvedValue({});
  });

  it('uses the native file URL for reads and the original path for card identity', async () => {
    const path = '/work/A%20B#1?.beam';
    const url = 'file:///work/A%2520B%231%3F.beam';

    mockGet.mockReturnValue([path]);
    mockGetFileURL.mockReturnValueOnce(url);

    const { container } = render(<TabRecentFiles />);

    await waitFor(() => expect(container.querySelector('mock-grid-file')).toHaveAttribute('uuid', path));
    expect(mockFetch).toHaveBeenCalledWith(url);
    expect(mockStatSync).toHaveBeenCalledWith(path);
  });

  it('shows an unavailable card on an unsuccessful response and skips the thumbnail reader', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      mockGet.mockReturnValue(['/offline.beam']);
      mockFetch.mockResolvedValueOnce({ blob: async () => 'error', ok: false });

      const { container } = render(<TabRecentFiles />);

      await waitFor(() => expect(container.querySelector('mock-grid-file')).toHaveAttribute('status', 'unavailable'));
      expect(mockReadBeamFileInfo).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it('refreshes immediately when a background open finishes after Welcome regained focus', async () => {
    tabController.isFocused = true;
    mockGet.mockReturnValue(['old.beam']);

    const { container } = render(<TabRecentFiles />);

    await waitFor(() => expect(container.querySelector('mock-grid-file')).toHaveAttribute('uuid', 'old.beam'));
    mockGet.mockReturnValue(['new.beam', 'old.beam']);
    await act(async () => mockCommunicator[TabEvents.UpdateRecentFiles]({}));
    expect(container.querySelector('mock-grid-file')).toHaveAttribute('uuid', 'new.beam');
  });

  it('newly restored file permissions should let its card reopen on focus', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    mockGet.mockReturnValue(['a.beam']);
    mockFetch.mockRejectedValueOnce(new Error('EACCES'));

    const { container } = render(<TabRecentFiles />);

    await waitFor(() => expect(container.querySelector('mock-grid-file')).toHaveAttribute('status', 'unavailable'));
    await act(async () => await mockOnFocused.mock.calls[0][0]());
    expect(container.querySelector('mock-grid-file')).toHaveAttribute('status', 'ok');
    log.mockRestore();
  });
  it('a slow older scan cannot drop a more recent card', async () => {
    let finish!: () => void;
    let paths = ['a.beam'];

    mockGet.mockImplementation(() => paths);
    mockFetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ blob: async () => 'slow', ok: true });
        }),
    );

    const { container } = render(<TabRecentFiles />);

    paths = ['b.beam', 'a.beam'];
    mockCommunicator[TabEvents.UpdateRecentFiles]({});
    await act(async () => await mockOnFocused.mock.calls[0][0]());
    expect(container.querySelectorAll('mock-grid-file')).toHaveLength(2);
    await act(async () => {
      finish();
    });
    await act(async () => await mockOnFocused.mock.calls[0][0]());
    expect(Array.from(container.querySelectorAll('mock-grid-file'), (el) => el.getAttribute('uuid'))).toEqual(paths);
  });
  it('should keep cards for files that are missing, unreadable or without a preview', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockGet.mockReturnValue(['gone.beam', 'broken.beam', 'plain.beam', 'fine.beam']);
    mockExists.mockImplementation((path) => path !== 'gone.beam');
    mockFetch.mockImplementation(async (path) => {
      if (path === 'broken.beam') throw new Error('EACCES');

      return { blob: async () => path, ok: true };
    });
    mockReadBeamFileInfo.mockImplementation(async (blob) =>
      blob === 'plain.beam' ? {} : { thumbnail: 'mockThumbnail', workarea: 'fbm2' },
    );

    const { container } = render(<TabRecentFiles />);

    await waitFor(() => {
      expect(container.querySelectorAll('mock-grid-file')).toHaveLength(4);
    });

    const statuses = [...container.querySelectorAll('mock-grid-file')].map((el) => [
      el.getAttribute('uuid'),
      el.getAttribute('status'),
    ]);

    expect(statuses).toEqual([
      ['gone.beam', 'missing'],
      ['broken.beam', 'unavailable'],
      ['plain.beam', 'no-preview'],
      ['fine.beam', 'ok'],
    ]);
    expect(container.querySelector('mock-grid-placeholder')).not.toBeInTheDocument();
  });

  it('should remove a card from the list and storage, then show the empty state', async () => {
    let stored = ['a.beam', 'b.beam'];

    mockGet.mockImplementation(() => stored);
    mockSet.mockImplementation((_, value) => {
      stored = value;
    });

    const { container, getByText } = render(<TabRecentFiles />);

    await waitFor(() => {
      expect(container.querySelectorAll('mock-grid-file')).toHaveLength(2);
    });

    fireEvent.click(getByText('remove a.beam'));
    expect(mockSet).toHaveBeenLastCalledWith('recent_files', ['b.beam']);
    expect(mockUpdateMenu).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('mock-grid-file')).toHaveLength(1);
    // focus moves to the card that took its place
    expect(getByText('remove b.beam')).toHaveFocus();

    fireEvent.click(getByText('remove b.beam'));
    expect(mockSet).toHaveBeenLastCalledWith('recent_files', []);
    expect(container.querySelectorAll('mock-grid-file')).toHaveLength(0);
    expect(container.querySelector('mock-grid-placeholder')).toBeInTheDocument();
  });

  it('should rescan on focus when a missing file comes back', async () => {
    mockGet.mockReturnValue(['usb.beam']);
    mockExists.mockReturnValue(false);

    const { container } = render(<TabRecentFiles />);

    await waitFor(() => {
      expect(container.querySelector('mock-grid-file')).toHaveAttribute('status', 'missing');
    });

    mockExists.mockReturnValue(true);
    mockOnFocused.mock.calls[0][0]();
    await waitFor(() => {
      expect(container.querySelector('mock-grid-file')).toHaveAttribute('status', 'ok');
    });
  });

  it('should say what the list is for when there is no recent file', async () => {
    mockGet.mockReturnValue([]);

    const { container } = render(<TabRecentFiles />);

    await waitFor(() => {
      expect(container.querySelector('mock-grid-placeholder')).toHaveAttribute(
        'placeholder',
        'Beam Studio files you open or save will show up here.',
      );
    });
    expect(container.querySelectorAll('mock-grid-file')).toHaveLength(0);
  });

  it('should keep files of the same name from different folders apart', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    mockGet.mockReturnValue(['a/final.beam', 'b/final.beam']);

    const { container } = render(<TabRecentFiles />);

    await waitFor(() => {
      expect(container.querySelectorAll('mock-grid-file')).toHaveLength(2);
    });
    // React reports two children with one key through console.error
    expect(consoleError).not.toHaveBeenCalled();
    expect(container.querySelector('mock-grid-placeholder')).not.toBeInTheDocument();
    consoleError.mockRestore();
  });

  it('should render correctly', async () => {
    mockGet.mockReturnValue(['file1.beam', 'file2.beam']);

    const { container } = render(<TabRecentFiles />);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenNthCalledWith(1, 'file1.beam');
      expect(mockFetch).toHaveBeenNthCalledWith(2, 'file2.beam');
    });

    await waitFor(() => {
      expect(container.querySelectorAll('mock-grid-file')).toHaveLength(2);
    });
    expect(container).toMatchSnapshot();

    mockGet.mockReturnValue(['file3.beam']);
    mockOnFocused.mock.calls[0][0]();
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    mockCommunicator[TabEvents.UpdateRecentFiles]({});
    mockOnFocused.mock.calls[0][0]();
    await waitFor(() => {
      expect(mockFetch).toHaveBeenNthCalledWith(3, 'file3.beam');
    });
    await waitFor(() => {
      expect(container.querySelectorAll('mock-grid-file')).toHaveLength(1);
    });
  });
});
