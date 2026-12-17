import { resolve } from 'path';
import { fileURLToPath } from 'url';

const mockShowOpenDialog = jest.fn();
const mockPopUpError = jest.fn();
const mockBeamFailure = jest.fn();

jest.mock('@electron/remote', () => ({ dialog: { showOpenDialog: mockShowOpenDialog } }));
jest.mock('electron', () => ({}));
jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: mockPopUpError }));
jest.mock('@core/helpers/file/showBeamOpenFailure', () => ({ showBeamOpenFailure: mockBeamFailure }));
jest.mock('@core/helpers/i18n', () => ({ lang: { welcome_page: { recent_file_unavailable: 'File unavailable' } } }));

import dialog from './dialog';
import fileSystem from './fileSystem';

describe('getFileFromDialog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('project'));
  });

  afterEach(() => jest.restoreAllMocks());

  it('reads the selected path literally and keeps its native path for Save', async () => {
    const path = resolve('/work/A%20B#1?.beam');

    mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: [path] });

    const file = await dialog.getFileFromDialog({});
    const source = new URL(String(jest.mocked(global.fetch).mock.calls[0][0]), 'file:///editor/index.html');

    expect(fileURLToPath(source)).toBe(path);
    expect(file).not.toBeNull();
    expect(fileSystem.getPathForFile(file!)).toBe(path);
  });

  it('reads a multiple selection in picker order and keeps native paths out of the displayed names', async () => {
    const paths = [resolve('/work/second.svg'), resolve('/work/first.beam')];

    mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: paths });
    jest.mocked(global.fetch).mockImplementation(async () => new Response('file'));

    const files = await dialog.getFilesFromDialog({ filters: [] });

    expect(mockShowOpenDialog).toHaveBeenCalledWith({ filters: [], properties: ['openFile', 'multiSelections'] });
    expect(files.map((file) => file.name)).toEqual(['second.svg', 'first.beam']);
    expect(files.map((file) => fileSystem.getPathForFile(file))).toEqual(paths);
  });

  it('never downgrades a partially readable batch to a single-file open', async () => {
    mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['/work/one.beam', '/work/two.svg'] });
    jest.mocked(global.fetch).mockResolvedValueOnce(new Response('one')).mockRejectedValueOnce(new Error('missing'));
    await expect(dialog.getFilesFromDialog({ filters: [] })).resolves.toEqual([]);
    expect(mockPopUpError).toHaveBeenCalledTimes(1);
  });

  it('does not read when the picker returns no path', async () => {
    mockShowOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] });
    await expect(dialog.getFileFromDialog({})).resolves.toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockPopUpError).not.toHaveBeenCalled();
    expect(mockBeamFailure).not.toHaveBeenCalled();
  });

  it('never hands error response bytes to the project reader', async () => {
    mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['/work/missing.beam'] });
    jest.mocked(global.fetch).mockResolvedValueOnce(new Response('error', { status: 404 }));
    await expect(dialog.getFileFromDialog({})).resolves.toBeNull();
    expect(mockBeamFailure).toHaveBeenCalledTimes(1);
    expect(mockBeamFailure).toHaveBeenCalledWith('unreadable');
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  it('keeps a file that vanished after selection out of the editor', async () => {
    mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['/work/missing.svg'] });
    jest.mocked(global.fetch).mockRejectedValueOnce(new Error('file not found'));
    await expect(dialog.getFileFromDialog({})).resolves.toBeNull();
    expect(mockPopUpError).toHaveBeenCalledWith({ message: 'File unavailable' });
  });
});
