const mockReview = jest.fn();

jest.mock('@core/app/components/dialogs/BugReportReview/openReview', () => ({
  openReview: (file: File) => mockReview(file),
}));

const mockHandleFile = jest.fn();
const mockClickSelect = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (globalSVG: unknown) => void) =>
    callback({
      Canvas: {},
      Editor: { clickSelect: (...args: unknown[]) => mockClickSelect(...args), handleFile: mockHandleFile },
    }),
}));
jest.mock('@core/app/actions/tabController', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/helpers/image-data', () => jest.fn());
jest.mock('@core/helpers/layer/layer-helper', () => ({}));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

const mockCheckFpm1UV = jest.fn();

jest.mock('@core/helpers/checkFeature', () => ({ checkFpm1UV: () => mockCheckFpm1UV() }));

const mockCheckTabCount = jest.fn();
const mockSetFileInAnotherTab = jest.fn();

jest.mock('@core/helpers/fileImportHelper', () => ({
  checkTabCount: () => mockCheckTabCount(),
  setFileInAnotherTab: (...args: unknown[]) => mockSetFileInAnotherTab(...args),
}));

const mockIsAtPage = jest.fn();
const mockCheckIsAtEditor = jest.fn();

jest.mock('@core/helpers/hashHelper', () => ({
  checkIsAtEditor: () => mockCheckIsAtEditor(),
  hashMap: { editor: '#/studio/beambox' },
  isAtPage: (...args: unknown[]) => mockIsAtPage(...args),
}));

const mockGetFileFromDialog = jest.fn();
const mockGetFilesFromDialog = jest.fn();
const mockImportMultiple = jest.fn();

jest.mock('@core/app/svgedit/operations/import/multiFile', () => ({
  importMultipleFiles: (...args: unknown[]) => mockImportMultiple(...args),
}));

jest.mock('@core/implementations/dialog', () => ({
  getFileFromDialog: (...args: unknown[]) => mockGetFileFromDialog(...args),
  getFilesFromDialog: (...args: unknown[]) => mockGetFilesFromDialog(...args),
}));

import funcs from './svgeditor-function-wrapper';

const getFilter = () => (mockGetFileFromDialog.mock.calls[0] ?? mockGetFilesFromDialog.mock.calls[0])[0].filters[0];

describe('svgeditor-function-wrapper file pickers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
    mockCheckIsAtEditor.mockReturnValue(true);
    mockCheckFpm1UV.mockReturnValue(true);
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockGetFileFromDialog.mockResolvedValue(null);
    mockGetFilesFromDialog.mockResolvedValue([]);
    mockImportMultiple.mockResolvedValue(true);
  });

  it.each(['importArtwork', 'importEditorImage'] as const)(
    'routes a mixed selection through %s exactly once',
    async (action) => {
      const files = [
        new File(['scene'], 'design.beam'),
        new File(['art'], 'logo.svg'),
        new File(['photo'], 'photo.png'),
      ];

      mockGetFilesFromDialog.mockResolvedValue(files);
      await funcs[action]();

      expect(mockImportMultiple).toHaveBeenCalledTimes(1);
      expect(mockImportMultiple).toHaveBeenCalledWith(files);
      expect(mockHandleFile).not.toHaveBeenCalled();
      expect(mockClickSelect).toHaveBeenCalledWith(false);
    },
  );

  it('does not replace the project or clear the selection on batch cancel', async () => {
    mockGetFilesFromDialog.mockResolvedValue([new File([], 'a.beam'), new File([], 'b.beam')]);
    mockImportMultiple.mockResolvedValue(false);
    await funcs.importEditorImage();
    expect(mockClickSelect).not.toHaveBeenCalled();
    expect(mockHandleFile).not.toHaveBeenCalled();
  });

  it('keeps a single BEAM additive under Import and on the regular loader under Image', async () => {
    const file = new File([], 'scene.beam');

    mockGetFilesFromDialog.mockResolvedValue([file]);
    await funcs.importArtwork();
    expect(mockImportMultiple).toHaveBeenCalledWith([file]);
    expect(mockHandleFile).not.toHaveBeenCalled();
    await funcs.importEditorImage();
    expect(mockHandleFile).toHaveBeenCalledWith(file);
  });

  describe('importArtwork (File > Import)', () => {
    it('offers BEAM artwork, bitmaps, SVG and 2D vector documents on a 2D canvas', async () => {
      await funcs.importArtwork();

      const { extensions, name } = getFilter();

      expect(name).toBe('Artwork for this canvas');
      expect(extensions).toEqual(expect.arrayContaining(['png', 'jpg', 'webp', 'svg', 'dxf', 'ai', 'pdf']));
      expect(extensions).not.toContain('stl');
      expect(extensions).toContain('beam');
      expect(extensions).not.toContain('bvg');
    });

    it('offers bitmaps, SVG and STL on an inner engraving canvas, but no PDF, AI or DXF', async () => {
      mockIsInnerEngravingActive.mockReturnValue(true);

      await funcs.importArtwork();

      const { extensions } = getFilter();

      expect(extensions).toEqual(expect.arrayContaining(['png', 'svg', 'stl']));
      expect(extensions).not.toContain('pdf');
      expect(extensions).not.toContain('ai');
      expect(extensions).not.toContain('dxf');
      expect(extensions).not.toContain('beam');
    });

    it('leaves STL out on an inner engraving canvas without the Promark UV check', async () => {
      mockIsInnerEngravingActive.mockReturnValue(true);
      mockCheckFpm1UV.mockReturnValue(false);

      await funcs.importArtwork();

      expect(getFilter().extensions).not.toContain('stl');
    });

    it('hands the picked file to handleFile as additive only', async () => {
      const file = new File(['a'], 'logo.svg');

      mockGetFilesFromDialog.mockResolvedValue([file]);

      await funcs.importArtwork();

      expect(mockHandleFile).toHaveBeenCalledWith(file, { additiveOnly: true });
      // back to the select tool without deselecting what the import just selected
      expect(mockClickSelect).toHaveBeenCalledWith(false);
    });

    it('does nothing outside the editor', async () => {
      mockIsAtPage.mockReturnValue(false);

      await funcs.importArtwork();

      expect(mockGetFilesFromDialog).not.toHaveBeenCalled();
      expect(mockHandleFile).not.toHaveBeenCalled();
    });

    it('does not touch the document when the picker is cancelled', async () => {
      await funcs.importArtwork();

      expect(mockHandleFile).not.toHaveBeenCalled();
    });
  });

  describe('importImage (File > Open)', () => {
    it('keeps offering scene files, vectors and bitmaps under the Supported files filter', async () => {
      await funcs.importImage();

      const { extensions, name } = getFilter();

      expect(name).toBe('Supported files');
      expect(extensions).toEqual(
        expect.arrayContaining(['beam', 'bvg', 'svg', 'dxf', 'ai', 'pdf', 'png', 'jpg', 'webp', 'stl']),
      );
    });

    it.each(['editor', 'welcome'])(
      'reviews TXT/ZIP in place from %s before dispatching to the canvas',
      async (page) => {
        mockIsAtPage.mockImplementation((target: string) => page === target);
        mockCheckTabCount.mockReturnValue(true);

        for (const name of ['report.txt', 'report.ZIP']) {
          const file = new File(['report'], name);

          mockGetFileFromDialog.mockResolvedValue(file);
          await funcs.importImage();

          expect(mockReview).toHaveBeenCalledWith(file);
        }

        expect(getFilter().extensions).toEqual(expect.arrayContaining(['txt', 'zip']));
        expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();
        expect(mockHandleFile).not.toHaveBeenCalled();
        expect(mockClickSelect).not.toHaveBeenCalled();
      },
    );

    it('hands the picked file to handleFile without restrictions', async () => {
      const file = new File(['a'], 'scene.beam');

      mockGetFileFromDialog.mockResolvedValue(file);

      await funcs.importImage();

      expect(mockHandleFile).toHaveBeenCalledWith(file);
      expect(mockClickSelect).toHaveBeenCalledWith(false);
    });

    it('preserves the selection when the editor picker is cancelled or fails to read', async () => {
      await funcs.importImage();

      expect(mockHandleFile).not.toHaveBeenCalled();
      expect(mockClickSelect).not.toHaveBeenCalled();
    });

    it('does not touch an editor when a Welcome picker is cancelled or the user has left Welcome', async () => {
      mockIsAtPage.mockImplementation((page: string) => page === 'welcome');
      mockCheckTabCount.mockReturnValue(true);
      await funcs.importImage();
      expect(mockClickSelect).not.toHaveBeenCalled();

      mockGetFileFromDialog.mockResolvedValue(new File(['a'], 'scene.beam'));

      const picking = funcs.importImage();

      mockIsAtPage.mockImplementation((page: string) => page === 'editor');
      await picking;
      expect(mockHandleFile).not.toHaveBeenCalled();
      expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();
      expect(mockClickSelect).not.toHaveBeenCalled();
    });

    it('opens the file in another tab from the welcome page', async () => {
      const file = new File(['a'], 'scene.beam');

      mockIsAtPage.mockImplementation((page: string) => page === 'welcome');
      mockCheckTabCount.mockReturnValue(true);
      mockGetFileFromDialog.mockResolvedValue(file);

      await funcs.importImage();

      expect(mockSetFileInAnotherTab).toHaveBeenCalledWith({ data: file, type: 'normal' });
      expect(mockHandleFile).not.toHaveBeenCalled();
    });
  });
});
