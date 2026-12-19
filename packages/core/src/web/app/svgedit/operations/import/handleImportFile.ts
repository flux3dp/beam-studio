import Alert from '@core/app/actions/alert-caller';
import canvasEvents from '@core/app/actions/canvas/canvasEvents';
import Progress from '@core/app/actions/progress-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import type { ImportFileType } from '@core/app/svgedit/operations/import/getImportFileType';
import { getImportFileType } from '@core/app/svgedit/operations/import/getImportFileType';
import importBitmap from '@core/app/svgedit/operations/import/importBitmap';
import importBvg from '@core/app/svgedit/operations/import/importBvg';
import importDxf from '@core/app/svgedit/operations/import/importDxf';
import importStl from '@core/app/svgedit/operations/import/importStl';
import importSvgFileAsStl from '@core/app/svgedit/operations/import/importStl/importSvgFile';
import importSvg from '@core/app/svgedit/operations/import/importSvg';
import { ensureModeForImport } from '@core/app/svgedit/operations/import/innerEngravingGate';
import { captureImportDestination } from '@core/app/svgedit/operations/import/vectorImport/destination';
import selectionManager from '@core/app/svgedit/selection';
import { blockedBySymbolEdit } from '@core/app/svgedit/symbolDef/editMode/gate';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import BeamFileHelper from '@core/helpers/beam-file-helper';
import { recordLocalOpen } from '@core/helpers/browserCopies/localFiles';
import { cancelDiscardIntent } from '@core/helpers/browserCopies/signals';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import { updateRecentFiles } from '@core/helpers/file/recentFiles';
import { showBeamOpenFailure } from '@core/helpers/file/showBeamOpenFailure';
import i18n from '@core/helpers/i18n';
import { isMaterialBrowserActive } from '@core/helpers/materials/isMaterialBrowserActive';
import { initMaterialBrowser } from '@core/helpers/materials/material-apply';
import { importMaterialLibrary } from '@core/helpers/materials/material-import-export';
import { importPresets } from '@core/helpers/presets/preset-helper';
import { isSvgPreprocessingEnabled } from '@core/helpers/svgPreprocessingPreference';
import webNeedConnectionWrapper from '@core/helpers/web-need-connection-helper';
import fileSystem from '@core/implementations/fileSystem';
import { pdfHelper } from '@core/implementations/pdfHelper';

export interface HandleImportFileOptions {
  /**
   * File > Import: the file may only add artwork to the current canvas. A file that would replace
   * the document (.beam / .bvg), is not artwork (presets, scripts) or would need the other canvas
   * mode is turned away with a pointer to File > Open, leaving the document as it is.
   */
  additiveOnly?: boolean;
}

/**
 * Whether each canvas-content file type requires inner engraving mode to be on. SVG is not
 * gated: in 3D it is extruded (importSvgFileAsStl).
 */
const MODE_GATED_TYPES: Partial<Record<ImportFileType, boolean>> = {
  ai: false,
  dxf: false,
  pdf: false,
  stl: true,
};

/** Types that open a document or carry no artwork, so File > Import never takes them */
const NOT_ADDITIVE_TYPES = new Set<ImportFileType>(['beam', 'bvg', 'js', 'json']);

const isSceneFile = (fileType: ImportFileType): boolean => fileType === 'beam' || fileType === 'bvg';

const importJsScript = async (file: File) => {
  Progress.popById('loading_image');

  const reader = new FileReader();

  reader.onloadend = (evt) => {
    const script = evt.target!.result as string;

    Function(script)();
  };
  reader.readAsText(file);
};

const canAddToCurrentCanvas = (fileType: ImportFileType): boolean => {
  if (NOT_ADDITIVE_TYPES.has(fileType)) return false;

  const requiredMode = MODE_GATED_TYPES[fileType];

  return requiredMode === undefined || requiredMode === isInnerEngravingActive();
};

const importArtwork = async (
  file: File,
  type: 'ai' | 'bitmap' | 'dxf' | 'pdf' | 'svg',
  isCurrent: () => boolean,
): Promise<boolean> => {
  const lang = i18n.lang.beambox;

  try {
    if (type === 'bitmap') {
      await importBitmap(file);

      return true;
    }

    if (type === 'dxf') return (await importDxf(file)) === 'imported';

    if (type === 'svg') {
      const load = async () => {
        if (isInnerEngravingActive()) return importSvgFileAsStl(file);

        return Boolean((await importSvg(file))?.length);
      };

      // With local division the connection gate belongs to the compatibility branch only.
      return Boolean(await (isSvgPreprocessingEnabled() ? load() : webNeedConnectionWrapper(load)));
    }

    const { blob, errorMessage } = await pdfHelper.pdfToSvgBlob(file);

    if (!isCurrent()) return false;

    if (!blob) {
      Alert.popUp({
        message: errorMessage || lang.popup.pdf2svg.error_when_converting_pdf,
        type: AlertConstants.SHOW_POPUP_ERROR,
      });

      return false;
    }

    Object.assign(blob, { name: file.name });

    return Boolean((await importSvg(blob, { skipByLayer: true }))?.length);
  } catch (error) {
    console.error('Failed to import artwork', error);

    const messages = {
      ai: lang.popup.pdf2svg.error_when_converting_pdf,
      bitmap: lang.ai_generate.upload.read_failed,
      dxf: lang.popup.import_dxf.parse_error,
      pdf: lang.popup.pdf2svg.error_when_converting_pdf,
      svg: lang.popup.failed_to_load_svg,
    };

    if (isCurrent()) Alert.popUp({ message: messages[type], type: AlertConstants.SHOW_POPUP_ERROR });

    return false;
  } finally {
    Progress.popById('loading_image');
  }
};

/**
 * Open or import a file picked, dropped or pasted on the editor. Scene files (.beam / .bvg)
 * replace the document, after the unsaved changes prompt; everything else is added to it.
 */
const handleImportFileUnlocked = async (file: File, { additiveOnly = false }: HandleImportFileOptions = {}) => {
  const lang = i18n.lang.beambox;
  const path = fileSystem.getPathForFile(file as File);

  const fileType = getImportFileType(file, path);

  console.log('File type name:', fileType);

  // Checked before anything else, so the canvas, selection, history and dirty state stay as they are
  if (additiveOnly && !canAddToCurrentCanvas(fileType)) {
    Alert.popUp({
      id: 'import_use_open',
      message: lang.svg_editor.use_open_for_file,
      type: AlertConstants.SHOW_POPUP_WARNING,
    });

    return;
  }

  if (isSceneFile(fileType) && blockedBySymbolEdit()) return;

  // AI / PDF / DXF have nowhere to go in an inner engraving document, and an STL has nowhere
  // to go in a 2D one, so both directions are gated — with an offer to switch mode rather
  // than a dead end. Bitmap and SVG are intentionally not gated: in 3D a bitmap becomes a
  // zero-thickness photo plane and an SVG is extruded. .beam / .bvg carry the mode in the file
  // itself and are resolved inside importBvgString; the rest (js / json) are not canvas
  // content and are not gated at all.
  // Asked before the spinner goes up: a question behind "loading, please wait" reads as a bug.
  if (fileType in MODE_GATED_TYPES && !(await ensureModeForImport(MODE_GATED_TYPES[fileType]!))) {
    return;
  }

  // An empty project can never replace the document. Don't ask the user to discard work for it.
  if (fileType === 'beam' && file.size === 0) {
    showBeamOpenFailure('empty');

    return;
  }

  // A scene file replaces the document: ask about unsaved work before anything changes
  if (isSceneFile(fileType) && !(await toggleUnsavedChangedDialog())) {
    return;
  }

  // An accepted mode change starts a new document. Capture its destination after that change.
  const { isCurrent } = captureImportDestination();
  const revision = currentFileManager.getRevision();

  await Progress.openNonstopProgress({
    caption: lang.popup.loading_image,
    id: 'loading_image',
    showTips: isSceneFile(fileType) || fileType === 'svg',
  });

  if (!isSceneFile(fileType) && !isCurrent()) {
    Progress.popById('loading_image');

    return;
  }

  // Vector imports clear after validation. Bitmaps select the new image only after a successful decode.
  if (!isSceneFile(fileType) && !['ai', 'bitmap', 'dxf', 'pdf', 'svg'].includes(fileType)) {
    selectionManager.clearSelection();
  }

  // Whether artwork reached the canvas: a cancelled dialog (SVG layering, DXF unit, the too-large
  // warning) or a file that could not be read leaves the document's name and unsaved state alone
  let isArtworkAdded = false;
  // Whether a scene file's whole content was applied; only a complete open becomes a browser copy
  let isSceneLoaded = false;

  switch (fileType) {
    case 'bvg':
    case 'beam':
      try {
        // readBeam guards changes during the read. Also cover the wait for the progress dialog.
        if (fileType === 'beam' && currentFileManager.getRevision() !== revision) break;

        isSceneLoaded = fileType === 'beam' ? await BeamFileHelper.readBeam(file) : await importBvg(file);
      } catch (error) {
        console.error('Failed to read the project', error);
      } finally {
        if (!isSceneLoaded || fileType === 'bvg') Progress.popById('loading_image');
      }
      break;
    case 'svg':
    case 'bitmap':
    case 'dxf':
    case 'pdf':
    case 'ai':
      isArtworkAdded = await importArtwork(file, fileType, isCurrent);
      break;
    case 'stl':
      // STL imports currently assume millimetres and Z-up; Blender commonly exports Y-up.
      // importStl runs its own pre-checks and progress, so the generic spinner goes first
      Progress.popById('loading_image');
      await importStl(file);
      break;
    case 'js':
      importJsScript(file);
      break;
    case 'json':
      Progress.popById('loading_image');

      if (isMaterialBrowserActive()) {
        initMaterialBrowser();
        await importMaterialLibrary(file);
      } else {
        await importPresets(file);
      }

      layerManager.resync();
      break;
    case 'unknown':
      Progress.popById('loading_image');
      Alert.popUp({
        id: 'import_unknown',
        message: lang.svg_editor.unnsupported_file_type,
        type: AlertConstants.SHOW_POPUP_WARNING,
      });
      break;
  }
  switch (fileType) {
    case 'bvg':
    case 'beam':
      // a failed load did not replace the document: an earlier Don't Save does not retire its draft
      if (!isSceneLoaded) {
        cancelDiscardIntent();

        if (fileType === 'beam' && currentFileManager.getRevision() === revision) showBeamOpenFailure('unreadable');

        return;
      }

      if (path) {
        currentFileManager.setLocalFile(path);
        updateRecentFiles(path);
      } else {
        // a new document: drop the identity of the previous one (a cloud file's uuid included)
        currentFileManager.clear();
        currentFileManager.setFileName(file.name, { extractFromPath: true });
      }

      currentFileManager.setHasUnsavedChanges(false);

      // web: a completed local open becomes a reopenable browser copy (when the user keeps them)
      if (!path) {
        recordLocalOpen({ file, isBvg: fileType === 'bvg', name: currentFileManager.getName() ?? '' }).catch((error) =>
          console.warn('Failed to keep a browser copy of the opened file', error),
        );
      }

      break;
    case 'dxf':
    case 'svg':
    case 'bitmap':
    case 'pdf':
    case 'ai':
      if (!isArtworkAdded || !isCurrent()) return;

      if (!currentFileManager.getName()) {
        currentFileManager.setFileName(file.name, { extractFromPath: true });
      }

      currentFileManager.setHasUnsavedChanges(true);
      break;
  }
  canvasEvents.addImage();
};

// an insert that awaits keeps the canvas it started on: no canvas can be shown until it is done
export const handleImportFile = (
  ...args: Parameters<typeof handleImportFileUnlocked>
): ReturnType<typeof handleImportFileUnlocked> => withCanvasLocked(() => handleImportFileUnlocked(...args));

export default handleImportFile;
