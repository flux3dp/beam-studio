const mockSetLocalFile = jest.fn();
const mockSetHasUnsavedChanges = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  setHasUnsavedChanges: (...args: unknown[]) => mockSetHasUnsavedChanges(...args),
  setLocalFile: (...args: unknown[]) => mockSetLocalFile(...args),
}));
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/app/svgedit/workarea', () => ({}));

const mockUpdateRecentFiles = jest.fn();

jest.mock('@core/helpers/file/recentFiles', () => ({
  updateRecentFiles: (...args: unknown[]) => mockUpdateRecentFiles(...args),
}));
jest.mock('@core/helpers/image/svgStringToCanvas', () => jest.fn());
jest.mock('@core/helpers/image/webFontFaceCss', () => ({}));
jest.mock('@core/helpers/layer/layersToA4Base64', () => ({}));
jest.mock('@core/helpers/path/convertToPath', () => ({
  convertAllTextToPath: jest.fn(async () => ({ revert: jest.fn(), success: true })),
}));

const mockGetSvgString = jest.fn((..._args: unknown[]) => '<svg />');

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (global: unknown) => void) =>
    cb({ Canvas: { getSvgString: (...args: unknown[]) => mockGetSvgString(...args), removeUnusedDefs: jest.fn() } }),
}));
jest.mock('@core/helpers/system-helper', () => ({ isMac: () => true }));
jest.mock('@core/helpers/variableText', () => ({ convertVariableText: jest.fn() }));

const mockWriteFileDialog = jest.fn();

jest.mock('@core/implementations/dialog', () => ({
  writeFileDialog: (...args: unknown[]) => mockWriteFileDialog(...args),
}));
jest.mock('../utils/common', () => ({
  getDefaultFileName: () => 'cat-coaster',
  switchSymbolWrapper: (fn: () => unknown) => fn(),
}));
jest.mock('../utils/nounProject', () => ({
  checkNounProjectElements: async () => true,
  removeNPElementsWrapper: (fn: () => unknown) => fn(),
}));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { convertAllTextToPath } from '@core/helpers/path/convertToPath';
import { convertVariableText } from '@core/helpers/variableText';

import { exportAsBVG, exportAsSVG } from './export';

describe('exportAsBVG', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('writes a copy: the open document keeps its file and unsaved state', async () => {
    mockWriteFileDialog.mockResolvedValue('/Users/me/cat-coaster.bvg');

    await expect(exportAsBVG()).resolves.toBe(true);

    expect(mockWriteFileDialog).toHaveBeenCalledWith(expect.any(Function), 'Export BVG', 'cat-coaster', [
      { extensions: ['bvg'], name: 'Beam Studio Scene (*.bvg)' },
      { extensions: ['*'], name: 'All Files' },
    ]);
    await mockWriteFileDialog.mock.calls[0][0]();
    expect(mockGetSvgString).toHaveBeenCalledWith({ includeFileNotes: true });
    expect(mockUpdateRecentFiles).toHaveBeenCalledWith('/Users/me/cat-coaster.bvg');
    expect(mockSetLocalFile).not.toHaveBeenCalled();
    expect(mockSetHasUnsavedChanges).not.toHaveBeenCalled();
  });

  it('adds no recent file when the dialog is cancelled', async () => {
    mockWriteFileDialog.mockResolvedValue(null);

    await expect(exportAsBVG()).resolves.toBe(false);

    expect(mockUpdateRecentFiles).not.toHaveBeenCalled();
  });
});

describe('exportAsSVG', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWriteFileDialog.mockImplementation(async (getContent: () => Promise<string>) => getContent());
  });

  test('restores variable text if outlining rejects before it can supply a revert', async () => {
    const restoreVariables = jest.fn();
    const failure = new Error('outline');

    jest.mocked(convertVariableText).mockResolvedValueOnce(restoreVariables);
    jest.mocked(convertAllTextToPath).mockRejectedValueOnce(failure);
    await expect(exportAsSVG()).rejects.toBe(failure);
    expect(restoreVariables).toHaveBeenCalledTimes(1);
    expect(mockGetSvgString).not.toHaveBeenCalled();
  });

  test('cancelling a font substitution restores outlines before variables without writing a partial SVG', async () => {
    const restored: string[] = [];
    const write = jest.fn();

    mockWriteFileDialog.mockImplementationOnce(async (getContent: () => Promise<string>) => write(await getContent()));
    jest.mocked(convertVariableText).mockResolvedValueOnce(() => restored.push('variables'));
    jest.mocked(convertAllTextToPath).mockResolvedValueOnce({ revert: () => restored.push('text'), success: false });

    await expect(exportAsSVG()).resolves.toBeUndefined();
    expect(restored).toEqual(['text', 'variables']);
    expect(write).not.toHaveBeenCalled();
    expect(mockGetSvgString).not.toHaveBeenCalled();
  });

  test('omits transient vector previews and restores them after serialization fails', async () => {
    document.body.innerHTML =
      '<svg><defs><symbol id="vector" data-image-symbol="preview"/><symbol id="preview" data-origin-symbol="vector"><image href="blob:art"/></symbol><symbol id="last"/></defs></svg>';

    const before = document.body.innerHTML;

    mockGetSvgString.mockImplementationOnce(() => {
      expect(document.getElementById('preview')).toBeNull();
      expect(document.getElementById('vector')).not.toHaveAttribute('data-image-symbol');
      throw new Error('cannot serialize');
    });

    await expect(exportAsSVG()).rejects.toThrow('cannot serialize');
    expect(document.body.innerHTML).toBe(before);
    document.body.replaceChildren();
  });

  test('exports custom layer clips and strips only the temporary workarea clip', async () => {
    document.body.innerHTML =
      '<svg id="svgcontent"><g class="layer" clip-path="url(#scene_mask)"/><g class="layer" clip-path="url(#cut)"/></svg>';

    const [bed, cut] = document.querySelectorAll('.layer');

    mockGetSvgString.mockImplementationOnce(() => {
      expect(bed).not.toHaveAttribute('clip-path');
      expect(cut).toHaveAttribute('clip-path', 'url(#cut)');

      return '<svg/>';
    });
    await exportAsSVG();
    expect(bed).toHaveAttribute('clip-path', 'url(#scene_mask)');
    expect(cut).toHaveAttribute('clip-path', 'url(#cut)');
    document.body.replaceChildren();
  });

  test('writes the canvas being edited of a multi-canvas document', async () => {
    useCanvasesStore.setState({
      activeCanvasId: 'c-back',
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'c-back', name: 'Back' },
      ],
    });
    await exportAsSVG();

    expect(mockGetSvgString).toHaveBeenCalledWith({ canvasId: 'c-back', unit: 'mm' });
  });
});
