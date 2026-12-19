import type { IFile } from '@core/interfaces/IMyCloud';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

const mockAddImage = jest.fn();

jest.mock('@core/app/actions/canvas/canvasEvents', () => ({ addImage: () => mockAddImage() }));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: unknown[]) => mockOpenNonstopProgress(...args),
  popById: (...args: unknown[]) => mockPopById(...args),
}));

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  setHasUnsavedChange: jest.fn(),
  updateTitle: jest.fn(),
}));
jest.mock('@core/helpers/auto-save-helper', () => ({ toggleAutoSave: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ resync: jest.fn() }));

const mockImportBitmap = jest.fn();
const mockImportBvg = jest.fn();
const mockImportDxf = jest.fn();
const mockImportStl = jest.fn();
const mockImportSvgFileAsStl = jest.fn();
const mockImportSvg = jest.fn();

jest.mock(
  '@core/app/svgedit/operations/import/importBitmap',
  () =>
    (...args: unknown[]) =>
      mockImportBitmap(...args),
);
jest.mock(
  '@core/app/svgedit/operations/import/importBvg',
  () =>
    (...args: unknown[]) =>
      mockImportBvg(...args),
);
jest.mock(
  '@core/app/svgedit/operations/import/importDxf',
  () =>
    (...args: unknown[]) =>
      mockImportDxf(...args),
);
jest.mock(
  '@core/app/svgedit/operations/import/importStl',
  () =>
    (...args: unknown[]) =>
      mockImportStl(...args),
);
jest.mock(
  '@core/app/svgedit/operations/import/importStl/importSvgFile',
  () =>
    (...args: unknown[]) =>
      mockImportSvgFileAsStl(...args),
);
jest.mock(
  '@core/app/svgedit/operations/import/importSvg',
  () =>
    (...args: unknown[]) =>
      mockImportSvg(...args),
);

const mockEnsureModeForImport = jest.fn();

jest.mock('@core/app/svgedit/operations/import/innerEngravingGate', () => ({
  ensureModeForImport: (...args: unknown[]) => mockEnsureModeForImport(...args),
}));

const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: () => mockClearSelection() }));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

const mockReadBeam = jest.fn();

jest.mock('@core/helpers/beam-file-helper', () => ({ readBeam: (...args: unknown[]) => mockReadBeam(...args) }));

const mockRecordLocalOpen = jest.fn().mockResolvedValue(undefined);

jest.mock('@core/helpers/browserCopies/localFiles', () => ({
  recordLocalOpen: (...args: unknown[]) => mockRecordLocalOpen(...args),
}));

const mockToggleUnsavedChangedDialog = jest.fn();

jest.mock('@core/helpers/file/export', () => ({
  toggleUnsavedChangedDialog: () => mockToggleUnsavedChangedDialog(),
}));

const mockUpdateRecentFiles = jest.fn();

jest.mock('@core/helpers/file/recentFiles', () => ({
  updateRecentFiles: (...args: unknown[]) => mockUpdateRecentFiles(...args),
}));

const mockMaterialBrowserActive = jest.fn();
const mockInitMaterialBrowser = jest.fn();
const mockImportMaterialLibrary = jest.fn();
const mockImportPresets = jest.fn();
const mockBlockedBySymbolEdit = jest.fn();

jest.mock('@core/app/svgedit/symbolDef/editMode/gate', () => ({
  blockedBySymbolEdit: () => mockBlockedBySymbolEdit(),
}));
jest.mock('@core/helpers/materials/isMaterialBrowserActive', () => ({
  isMaterialBrowserActive: () => mockMaterialBrowserActive(),
}));
jest.mock('@core/helpers/materials/material-apply', () => ({ initMaterialBrowser: () => mockInitMaterialBrowser() }));
jest.mock('@core/helpers/materials/material-import-export', () => ({
  importMaterialLibrary: (file: File) => mockImportMaterialLibrary(file),
}));
jest.mock('@core/helpers/presets/preset-helper', () => ({ importPresets: (file: File) => mockImportPresets(file) }));
jest.mock('@core/helpers/web-need-connection-helper', () => async (fn: () => Promise<void>) => fn());

const mockGetPathForFile = jest.fn();

jest.mock('@core/implementations/fileSystem', () => ({
  getPathForFile: (...args: unknown[]) => mockGetPathForFile(...args),
}));

const mockPdfToSvgBlob = jest.fn();

jest.mock('@core/implementations/pdfHelper', () => ({
  pdfHelper: { pdfToSvgBlob: (...args: unknown[]) => mockPdfToSvgBlob(...args) },
}));

import AlertConstants from '@core/app/constants/alert-constants';
import { isCanvasSwitchLocked } from '@core/app/svgedit/canvases/canvasLock';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { isFreshDocument } from '@core/app/svgedit/freshDocumentStore';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';

jest.mock('@core/helpers/is-web', () => jest.fn());

import { handleImportFile } from './handleImportFile';

const makeFile = (name: string, type = '') => new File(['content'], name, { type });

const expectNothingChanged = () => {
  expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
  expect(mockClearSelection).not.toHaveBeenCalled();
  expect(mockImportBvg).not.toHaveBeenCalled();
  expect(mockReadBeam).not.toHaveBeenCalled();
  expect(mockImportSvg).not.toHaveBeenCalled();
  expect(mockImportBitmap).not.toHaveBeenCalled();
  expect(mockImportDxf).not.toHaveBeenCalled();
  expect(mockImportStl).not.toHaveBeenCalled();
  expect(mockPdfToSvgBlob).not.toHaveBeenCalled();
  expect(mockAddImage).not.toHaveBeenCalled();
};

describe('handleImportFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(isWeb).mockReturnValue(false);
    currentFileManager.clear();
    mockGetPathForFile.mockReturnValue(undefined);
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockEnsureModeForImport.mockResolvedValue(true);
    mockToggleUnsavedChangedDialog.mockResolvedValue(true);
    mockReadBeam.mockResolvedValue(true);
    mockImportBvg.mockResolvedValue(true);
  });

  it.each(['scene.beam', 'scene.bvg'])('keeps the document while editing a symbol when opening %s', async (name) => {
    mockBlockedBySymbolEdit.mockReturnValueOnce(true);
    await handleImportFile(makeFile(name));
    expect(mockToggleUnsavedChangedDialog).not.toHaveBeenCalled();
    expect(mockReadBeam).not.toHaveBeenCalled();
    expect(mockImportBvg).not.toHaveBeenCalled();
  });

  it.each([true, false])('routes preset files with the material browser active=%s', async (active) => {
    const file = makeFile('presets.json');

    mockMaterialBrowserActive.mockReturnValueOnce(active);
    await handleImportFile(file);
    expect(mockInitMaterialBrowser).toHaveBeenCalledTimes(active ? 1 : 0);
    expect(active ? mockImportMaterialLibrary : mockImportPresets).toHaveBeenCalledWith(file);
    expect(active ? mockImportPresets : mockImportMaterialLibrary).not.toHaveBeenCalled();
  });

  describe('opening a scene file (Open, drop, recent tab import)', () => {
    it('reports a zero-byte project before asking to discard work or starting a read', async () => {
      currentFileManager.setLocalFile('/work/original.beam');
      currentFileManager.setHasUnsavedChanges(true);

      const revision = currentFileManager.getRevision();

      await handleImportFile(new File([], 'empty.BEAM'));

      expectNothingChanged();
      expect(mockToggleUnsavedChangedDialog).not.toHaveBeenCalled();
      expect(currentFileManager.getRevision()).toBe(revision);
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenCalledWith(
        expect.objectContaining({
          caption: expect.stringContaining('0 bytes'),
          id: 'open_project_failed',
          message: i18n.lang.support.recover.save_copy,
        }),
      );
    });

    it.each([
      ['', 'This project file is empty (0 bytes).'],
      ['Beam', "Couldn't open this project."],
    ])('shows one warning without desktop actions for web bytes "%s"', async (bytes, message) => {
      jest.mocked(isWeb).mockReturnValue(true);
      mockReadBeam.mockResolvedValue(false);
      await handleImportFile(new File([bytes], 'project.beam'));

      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenCalledWith({
        id: 'open_project_failed',
        message,
        type: AlertConstants.SHOW_POPUP_WARNING,
      });
      expect(mockRecordLocalOpen).not.toHaveBeenCalled();
    });

    it('keeps edits made while the progress dialog mounts without opening the file', async () => {
      mockOpenNonstopProgress.mockImplementationOnce(() => currentFileManager.setHasUnsavedChanges(true));
      await handleImportFile(makeFile('scene.beam'));

      expect(mockReadBeam).not.toHaveBeenCalled();
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('loading_image');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    });

    it('does not report a read failure for an open superseded by a new edit', async () => {
      mockReadBeam.mockImplementationOnce(async () => {
        currentFileManager.setHasUnsavedChanges(true);

        return false;
      });
      await handleImportFile(makeFile('scene.beam'));

      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('loading_image');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    });

    it('stops before anything changes when the unsaved changes prompt is cancelled', async () => {
      currentFileManager.setFileName('my work');
      currentFileManager.setHasUnsavedChanges(true);
      mockToggleUnsavedChangedDialog.mockResolvedValue(false);

      await handleImportFile(makeFile('scene.beam'));
      await handleImportFile(makeFile('scene.bvg'));

      expect(mockToggleUnsavedChangedDialog).toHaveBeenCalledTimes(2);
      expect(mockPopUp).not.toHaveBeenCalled();
      expectNothingChanged();
      expect(currentFileManager.getName()).toBe('my work');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    });

    it('asks before showing progress and opens the file once confirmed', async () => {
      const file = makeFile('scene.beam');

      await handleImportFile(file);

      expect(mockToggleUnsavedChangedDialog).toHaveBeenCalledTimes(1);
      expect(mockToggleUnsavedChangedDialog.mock.invocationCallOrder[0]).toBeLessThan(
        mockOpenNonstopProgress.mock.invocationCallOrder[0],
      );
      expect(mockReadBeam).toHaveBeenCalledWith(file);
      expect(currentFileManager.getName()).toBe('scene');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
    });

    it('drops the identity of a previous cloud file when the opened file has no path', async () => {
      currentFileManager.setCloudFile({ name: 'cloud design', uuid: 'cloud-uuid' } as IFile);

      await handleImportFile(makeFile('local.bvg'));

      expect(mockImportBvg).toHaveBeenCalledTimes(1);
      expect(currentFileManager.isCloudFile).toBe(false);
      expect(currentFileManager.getPath()).toBeNull();
      expect(currentFileManager.getName()).toBe('local');
    });

    it('takes the path as the document when the file has one', async () => {
      mockGetPathForFile.mockReturnValue('/designs/coaster.beam');

      await handleImportFile(makeFile('coaster.beam'));

      expect(currentFileManager.getPath()).toBe('/designs/coaster.beam');
      expect(mockUpdateRecentFiles).toHaveBeenCalledWith('/designs/coaster.beam');
      // a disk file keeps its native recent entry; no browser copy is made of it
      expect(mockRecordLocalOpen).not.toHaveBeenCalled();
    });

    it('waits for the whole .beam scene before the document turns clean', async () => {
      let finishLoading: (value: boolean) => void = () => {};

      mockReadBeam.mockReturnValue(new Promise<boolean>((resolve) => (finishLoading = resolve)));
      currentFileManager.setFileName('previous');

      const opening = handleImportFile(makeFile('scene.beam'));

      await new Promise((resolve) => setTimeout(resolve));
      expect(mockReadBeam).toHaveBeenCalled();
      expect(currentFileManager.getName()).toBe('previous');

      finishLoading(true);
      await opening;

      expect(currentFileManager.getName()).toBe('scene');
    });

    it('hands a completed local open (no path) to the browser copies', async () => {
      const beam = makeFile('Tags.beam');
      const bvg = makeFile('Tags.bvg');

      await handleImportFile(beam);
      expect(mockRecordLocalOpen).toHaveBeenLastCalledWith({ file: beam, isBvg: false, name: 'Tags' });

      await handleImportFile(bvg);
      expect(mockRecordLocalOpen).toHaveBeenLastCalledWith({ file: bvg, isBvg: true, name: 'Tags' });
    });

    it('keeps a failed load out of the browser copies', async () => {
      currentFileManager.setCloudFile({ name: 'Original', uuid: 'cloud-id' } as IFile);
      currentFileManager.setHasUnsavedChanges(true);
      mockReadBeam.mockResolvedValueOnce(false);
      await handleImportFile(makeFile('broken.beam'));
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenCalledWith(
        expect.objectContaining({
          caption: i18n.lang.project_templates.open_failed,
          message: i18n.lang.support.recover.save_copy,
        }),
      );

      mockReadBeam.mockRejectedValueOnce(new Error('malformed'));
      await handleImportFile(makeFile('malformed.beam'));

      mockImportBvg.mockResolvedValueOnce(false);
      await handleImportFile(makeFile('broken.bvg'));
      expect(mockPopUp).toHaveBeenCalledTimes(2);

      expect(currentFileManager.getPath()).toBe('cloud-id');
      expect(currentFileManager.getName()).toBe('Original');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
      expect(mockRecordLocalOpen).not.toHaveBeenCalled();
      expect(mockClearSelection).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ id: 'open_project_failed' }));
      // a thrown read still closes the spinner
      expect(mockPopById).toHaveBeenCalledWith('loading_image');
    });

    it('makes no browser copy for a cancelled open or added artwork', async () => {
      mockToggleUnsavedChangedDialog.mockResolvedValue(false);
      await handleImportFile(makeFile('scene.beam'));

      mockToggleUnsavedChangedDialog.mockResolvedValue(true);
      mockImportSvg.mockResolvedValue([document.createElement('g')]);
      await handleImportFile(makeFile('art.svg', 'image/svg+xml'));

      expect(mockRecordLocalOpen).not.toHaveBeenCalled();
    });
  });

  it('keeps the canvas being edited until the artwork is in', async () => {
    let finish: (elements: Element[]) => void = () => {};

    mockImportSvg.mockImplementation(() => new Promise((resolve) => (finish = resolve)));

    const importing = handleImportFile(makeFile('art.svg', 'image/svg+xml'));

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(isCanvasSwitchLocked()).toBe(true);

    finish([document.createElement('g')]);
    await importing;
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  it.each(['drawing.pdf', 'drawing.ai'])('discards a converted %s when another project opened', async (name) => {
    document.body.innerHTML = '<svg id="svgcontent"><g class="layer"><title>Cut</title></g></svg>';
    mockPdfToSvgBlob.mockImplementationOnce(async () => {
      // A local open can replace the entire drawing without changing its first canvas ID or layer titles.
      document.body.innerHTML = '<svg id="svgcontent"><g class="layer"><title>Cut</title></g></svg>';
      currentFileManager.setLocalFile('/work/Next.beam');

      return { blob: new Blob(['<svg/>']) };
    });
    mockImportSvg.mockResolvedValue([document.createElementNS('http://www.w3.org/2000/svg', 'use')]);

    await handleImportFile(makeFile(name));

    expect(mockImportSvg).not.toHaveBeenCalled();
    expect(mockPopById).toHaveBeenCalledWith('loading_image');
    expect(mockAddImage).not.toHaveBeenCalled();
    expect(currentFileManager.getName()).toBe('Next');
    expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  it('does not name a new blank document after a late SVG result', async () => {
    mockImportSvg.mockImplementationOnce(async () => {
      currentFileManager.clear();

      return [document.createElementNS('http://www.w3.org/2000/svg', 'use')];
    });

    await handleImportFile(makeFile('logo.svg'));

    expect(currentFileManager.getName()).toBeNull();
    expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
    expect(mockAddImage).not.toHaveBeenCalled();
    expect(isCanvasSwitchLocked()).toBe(false);
  });

  describe('adding artwork without options (Open, drop, paste)', () => {
    it.each([
      ['corrupt.png', mockImportBitmap],
      ['broken.dxf', mockImportDxf],
      ['failed.svg', mockImportSvg],
      ['invalid.pdf', mockPdfToSvgBlob],
    ] as const)(
      'handles an unexpected rejection for %s and releases progress and the canvas lock',
      async (name, load) => {
        load.mockRejectedValueOnce(new Error('could not decode'));

        const error = jest.spyOn(console, 'error').mockImplementation(() => {});

        try {
          await handleImportFile(makeFile(name, name.endsWith('.png') ? 'image/png' : ''));

          expect(mockClearSelection).not.toHaveBeenCalled();
          expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ type: AlertConstants.SHOW_POPUP_ERROR }));
          expect(mockPopById).toHaveBeenCalledWith('loading_image');
          expect(mockAddImage).not.toHaveBeenCalled();
          expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
          expect(currentFileManager.getName()).toBeNull();
          expect(isCanvasSwitchLocked()).toBe(false);
        } finally {
          error.mockRestore();
        }
      },
    );

    it('imports a bitmap without the unsaved changes prompt', async () => {
      currentFileManager.setHasUnsavedChanges(true);

      const file = makeFile('photo.png', 'image/png');

      await handleImportFile(file);

      expect(mockToggleUnsavedChangedDialog).not.toHaveBeenCalled();
      expect(mockImportBitmap).toHaveBeenCalledWith(file);
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    });

    it('still offers the mode switch for a file of the other mode', async () => {
      mockEnsureModeForImport.mockResolvedValue(false);

      await handleImportFile(makeFile('model.stl'));

      expect(mockEnsureModeForImport).toHaveBeenCalledWith(true);
      expect(mockImportStl).not.toHaveBeenCalled();
    });
  });

  describe('naming the document after the added artwork', () => {
    const useElement = () => document.createElementNS('http://www.w3.org/2000/svg', 'use');

    it.each([
      ['the SVG layering dialog is cancelled', 'logo.svg', () => mockImportSvg.mockResolvedValue(undefined)],
      ['the SVG import adds no element', 'logo.svg', () => mockImportSvg.mockResolvedValue([])],
      ['the DXF unit dialog is cancelled', 'plan.dxf', () => mockImportDxf.mockResolvedValue('cancelled')],
      ['the DXF cannot be read', 'plan.dxf', () => mockImportDxf.mockResolvedValue('failed')],
      [
        'the PDF layering dialog is cancelled',
        'drawing.pdf',
        () => {
          mockPdfToSvgBlob.mockResolvedValue({ blob: new Blob(['<svg/>']) });
          mockImportSvg.mockResolvedValue(undefined);
        },
      ],
      [
        'the AI file cannot be converted',
        'drawing.ai',
        () => mockPdfToSvgBlob.mockResolvedValue({ blob: null, errorMessage: 'failed' }),
      ],
    ])('leaves a fresh document as it was when %s', async (_, name, arrange) => {
      arrange();

      await handleImportFile(makeFile(name, name.endsWith('.svg') ? 'image/svg+xml' : ''));

      expect(mockClearSelection).not.toHaveBeenCalled();
      expect(mockAddImage).not.toHaveBeenCalled();
      expect(currentFileManager.getName()).toBeNull();
      expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
      expect(isFreshDocument()).toBe(true);
    });

    it('leaves a named document clean when the SVG as 3D import adds nothing', async () => {
      mockIsInnerEngravingActive.mockReturnValue(true);
      mockImportSvgFileAsStl.mockResolvedValue(false);
      currentFileManager.setFileName('my work');

      await handleImportFile(makeFile('logo.svg', 'image/svg+xml'));

      expect(mockImportSvgFileAsStl).toHaveBeenCalledTimes(1);
      expect(currentFileManager.getName()).toBe('my work');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
    });

    it.each([
      ['plan.dxf', 'plan', () => mockImportDxf.mockResolvedValue('imported')],
      ['logo.svg', 'logo', () => mockImportSvg.mockResolvedValue([useElement()])],
      [
        'drawing.pdf',
        'drawing',
        () => {
          mockPdfToSvgBlob.mockResolvedValue({ blob: new Blob(['<svg/>']) });
          mockImportSvg.mockResolvedValue([useElement()]);
        },
      ],
      [
        'drawing.ai',
        'drawing',
        () => {
          mockPdfToSvgBlob.mockResolvedValue({ blob: new Blob(['<svg/>']) });
          mockImportSvg.mockResolvedValue([useElement()]);
        },
      ],
    ])('names an unnamed document after %s once its artwork is added', async (fileName, expected, arrange) => {
      arrange();

      await handleImportFile(makeFile(fileName, fileName.endsWith('.svg') ? 'image/svg+xml' : ''));

      expect(currentFileManager.getName()).toBe(expected);
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
      expect(isFreshDocument()).toBe(false);
    });
  });

  describe('File > Import (additiveOnly)', () => {
    const expectUseOpenAlert = () => {
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "This file can't be added to the current canvas. Use File > Open to open it.",
          type: AlertConstants.SHOW_POPUP_WARNING,
        }),
      );
    };

    it.each(['scene.beam', 'scene.bvg', 'presets.json'])('turns %s away with the Open instruction', async (name) => {
      currentFileManager.setFileName('my work');
      currentFileManager.setHasUnsavedChanges(true);

      await handleImportFile(makeFile(name), { additiveOnly: true });

      expectUseOpenAlert();
      expect(mockToggleUnsavedChangedDialog).not.toHaveBeenCalled();
      expect(mockEnsureModeForImport).not.toHaveBeenCalled();
      expectNothingChanged();
      expect(currentFileManager.getName()).toBe('my work');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    });

    it('turns an STL away on a 2D canvas without offering the mode switch', async () => {
      await handleImportFile(makeFile('model.stl'), { additiveOnly: true });

      expectUseOpenAlert();
      expect(mockEnsureModeForImport).not.toHaveBeenCalled();
      expectNothingChanged();
    });

    it.each(['drawing.pdf', 'drawing.ai', 'drawing.dxf'])(
      'turns %s away on an inner engraving canvas without offering the mode switch',
      async (name) => {
        mockIsInnerEngravingActive.mockReturnValue(true);

        await handleImportFile(makeFile(name), { additiveOnly: true });

        expectUseOpenAlert();
        expect(mockEnsureModeForImport).not.toHaveBeenCalled();
        expectNothingChanged();
      },
    );

    it('adds an SVG to the current canvas', async () => {
      currentFileManager.setFileName('my work');
      mockImportSvg.mockResolvedValue([document.createElementNS('http://www.w3.org/2000/svg', 'use')]);

      const file = makeFile('logo.svg', 'image/svg+xml');

      await handleImportFile(file, { additiveOnly: true });

      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockToggleUnsavedChangedDialog).not.toHaveBeenCalled();
      expect(mockImportSvg).toHaveBeenCalledWith(file);
      expect(currentFileManager.getName()).toBe('my work');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    });

    it('adds an STL to an inner engraving canvas', async () => {
      mockIsInnerEngravingActive.mockReturnValue(true);

      const file = makeFile('model.stl');

      await handleImportFile(file, { additiveOnly: true });

      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockImportStl).toHaveBeenCalledWith(file);
    });

    it('keeps the unsupported format alert for an unknown file', async () => {
      await handleImportFile(makeFile('notes.txt'), { additiveOnly: true });

      expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ id: 'import_unknown' }));
    });
  });
});
