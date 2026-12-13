import { resolve } from 'path';
import { fileURLToPath } from 'url';

const mockPath = jest.fn();
const mockRevision = jest.fn(() => 0);
const mockDirty = jest.fn();
const mockRead = jest.fn();
const mockBvg = jest.fn();
const mockUpdate = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popById: jest.fn(), popUp: jest.fn() }));
jest.mock('@core/app/constants/alert-constants', () => ({}));
jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getRevision: mockRevision,
  setHasUnsavedChanges: mockDirty,
  setLocalFile: mockPath,
}));
jest.mock('@core/app/svgedit/operations/import/importBvg', () => mockBvg);
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/helpers/beam-file-helper', () => ({ readBeam: mockRead }));
jest.mock('@core/helpers/file/export', () => ({ toggleUnsavedChangedDialog: async () => true }));
jest.mock('@core/helpers/file/recentFiles', () => ({ updateRecentFiles: mockUpdate }));
jest.mock('@core/helpers/fileImportHelper', () => ({ setFileInAnotherTab: jest.fn() }));
jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: () => false }));
jest.mock('@core/helpers/i18n', () => ({
  lang: { beambox: { popup: { loading_image: 'wait' } }, project_templates: { open_failed: 'Failed' } },
}));
jest.mock('./communicator', () => ({ on: jest.fn() }));
jest.mock('@electron/remote', () => ({}));
jest.mock('electron', () => ({}));
jest.mock('./storage', () => ({}));
import fileSystem from './fileSystem';
import recentMenuUpdater from './recentMenuUpdater';

describe('opening recent files', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(fileSystem, 'exists').mockReturnValue(true);
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('test'));
  });

  afterEach(() => jest.restoreAllMocks());

  test.each(['/work/A%20B.beam', '/work/A B.beam', '/work/總圖#1.beam?draft.beam'])(
    'reads the same literal path that becomes the save target for %s',
    async (input) => {
      const filePath = resolve(input);

      mockRead.mockResolvedValue(true);
      await recentMenuUpdater.openRecentFiles(filePath);

      const url = new URL(String(jest.mocked(global.fetch).mock.calls[0][0]), 'file:///editor/index.html');

      expect(fileURLToPath(url)).toBe(filePath);
      expect(mockPath).toHaveBeenCalledWith(filePath);
      expect(mockUpdate).toHaveBeenCalledWith(filePath);
    },
  );

  it('ignores a late file response after the user edits or replaces the document', async () => {
    mockRevision.mockReturnValueOnce(7).mockReturnValueOnce(8);
    await recentMenuUpdater.openRecentFiles('delayed.beam');
    expect(mockRead).not.toHaveBeenCalled();
    expect(mockPath).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test.each(['invalid.beam', 'invalid.BEAM', 'invalid.BVG'])(
    'keeps the original identity on rejected %s',
    async (name) => {
      mockRead.mockResolvedValue(false);
      mockBvg.mockResolvedValue(false);

      await recentMenuUpdater.openRecentFiles(name);
      expect(mockPath).not.toHaveBeenCalled();
      expect(mockDirty).not.toHaveBeenCalled();
      expect(mockUpdate).not.toHaveBeenCalled();
    },
  );

  it('awaits the reader before switching the save target', async () => {
    mockBvg.mockImplementation(async () => {
      expect(mockPath).not.toHaveBeenCalled();
      expect(mockDirty).not.toHaveBeenCalled();

      return true;
    });
    await recentMenuUpdater.openRecentFiles('uppercase.BVG');
    expect(mockBvg).toHaveBeenCalledTimes(1);
    expect(mockPath).toHaveBeenCalledWith('uppercase.BVG');
    expect(mockDirty).toHaveBeenCalledWith(false);
    expect(mockUpdate).toHaveBeenCalledWith('uppercase.BVG');
  });

  it('uses the BEAM reader for an uppercase extension', async () => {
    mockRead.mockResolvedValue(true);
    await recentMenuUpdater.openRecentFiles('valid.BEAM', { shouldUpdate: false });
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(mockPath).toHaveBeenCalledWith('valid.BEAM');
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
