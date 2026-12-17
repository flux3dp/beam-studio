import tabController from '@core/app/actions/tabController';
import { isPcbCandidate, openPcbSet, pcbExtensions } from '@core/app/components/dialogs/PcbPrototype/entry';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { checkFpm1UV } from '@core/helpers/checkFeature';
import { checkTabCount, setFileInAnotherTab } from '@core/helpers/fileImportHelper';
import { checkIsAtEditor, hashMap, isAtPage } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import ImageData from '@core/helpers/image-data';
import isWeb from '@core/helpers/is-web';
import { createLayer } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import dialog from '@core/implementations/dialog';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { ISVGEditor } from './svg-editor';

let svgCanvas: ISVGCanvas;
let svgEditor: ISVGEditor;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
  svgEditor = globalSVG.Editor;
});

const bitmapExtensions = [
  'png',
  'jpg',
  'jpeg',
  'jpe',
  'jif',
  'jfif',
  'jfi',
  'bmp',
  'jp2',
  'j2k',
  'jpf',
  'jpx',
  'jpm',
  'webp',
];

/**
 * What File > Import offers: artwork the current canvas can take without changing mode. Vector
 * documents (DXF / AI / PDF) only go on a 2D canvas, an STL only on an inner engraving one.
 */
export const getImportableArtworkExtensions = (): string[] => [
  ...bitmapExtensions,
  'svg',
  ...(isInnerEngravingActive() ? (checkFpm1UV() ? ['stl'] : []) : ['beam', 'dxf', 'ai', 'pdf']),
];

const align = (type: 'b' | 'c' | 'l' | 'm' | 'r' | 't') => {
  const selectedElements = selectionManager.getSelectedElements(true);
  const mode = selectedElements.length > 1 ? 'selected' : 'page';

  svgCanvas.alignSelectedElements(type, mode);
  selectionManager.tempGroupSelectedElements();
};

const mergeFiles = async (files: File[]): Promise<void> => {
  const { importMultipleFiles } = await import('@core/app/svgedit/operations/import/multiFile');

  if (await importMultipleFiles(files)) svgEditor.clickSelect(false);
};

const pickSupportedFiles = async (multiple: boolean): Promise<void> => {
  const fromWelcome = isAtPage('welcome');

  if (fromWelcome) {
    if (multiple) return;

    if (!checkTabCount()) return;
  } else if (!checkIsAtEditor()) {
    return;
  }

  const options = {
    filters: [
      {
        extensions: [
          ...bitmapExtensions,
          'dxf',
          'ai',
          'pdf',
          'svg',
          'bvg',
          'beam',
          'txt',
          'zip',
          ...pcbExtensions,
          // offered whenever the machine is available, not only while the mode is on: picking one
          // outside inner engraving mode is what triggers the offer to switch into it
          ...(checkFpm1UV() ? ['stl'] : []),
        ],
        name: i18n.lang.topmenu.file.supported_files,
      },
    ],
  };
  const files = multiple ? await dialog.getFilesFromDialog(options) : [await dialog.getFileFromDialog(options)];
  const [file] = files;

  // Preserve selection on cancel. A late Welcome result must not replace a newly opened project.
  if (!file || (fromWelcome && !isAtPage('welcome'))) return;

  if (multiple && !isAtPage('editor')) return;

  if (files.some(isPcbCandidate) && (await openPcbSet(files))) return;

  if (files.length > 1) {
    await mergeFiles(files);

    return;
  }

  if (/\.(txt|zip)$/i.test(file.name)) {
    const { openReview } = await import('@core/app/components/dialogs/BugReportReview/openReview');

    openReview(file);

    return;
  }

  if (isAtPage('welcome')) {
    setFileInAnotherTab({ data: file, type: 'normal' });

    return;
  }

  svgEditor.handleFile(file);
  // A BEAM load clears selection when it installs the validated project.
  svgEditor.clickSelect(!/\.beam$/i.test(file.name));
};

const funcs = {
  alignBottom(): void {
    align('b');
  },
  alignCenter(): void {
    align('c');
  },
  // align toolbox
  alignLeft(): void {
    align('l');
  },
  alignMiddle(): void {
    align('m');
  },
  alignRight(): void {
    align('r');
  },
  alignTop(): void {
    align('t');
  },
  async clearScene() {
    if (isAtPage('welcome')) {
      if (isWeb()) {
        location.hash = hashMap.editor;
      } else if (checkTabCount()) {
        tabController.addNewTab();
      }

      return;
    } else if (!checkIsAtEditor()) {
      return;
    }

    await svgEditor.clearScene();
  },
  /** Add artwork without replacing the project or changing the canvas mode. */
  importArtwork: async (): Promise<void> => {
    if (!isAtPage('editor')) return;

    const files = await dialog.getFilesFromDialog({
      filters: [
        {
          extensions: [...getImportableArtworkExtensions(), ...pcbExtensions, 'zip'],
          name: i18n.lang.topmenu.file.importable_artwork,
        },
      ],
    });

    if (!files.length || !isAtPage('editor')) return;

    if (files.some(isPcbCandidate) && (await openPcbSet(files))) return;

    // A single .beam here is artwork too. The normal scene loader would replace the project.
    if (files.length > 1 || /\.beam$/i.test(files[0].name)) {
      await mergeFiles(files);

      return;
    }

    await svgEditor.handleFile(files[0], { additiveOnly: true });
    svgEditor.clickSelect(false);
  },
  importEditorImage: (): Promise<void> => pickSupportedFiles(true),
  importImage: (): Promise<void> => pickSupportedFiles(false),
  insertImage(
    insertedImageSrc: string,
    dimension: { height: number; width: number; x: number; y: number },
    threshold = 255,
    options: { ratioFixed?: boolean; useCurrentLayer?: boolean } = {},
  ): void {
    const img = new Image();
    const layerName = i18n.lang.beambox.right_panel.layer_panel.layer_bitmap;
    const { ratioFixed = false, useCurrentLayer = false } = options;

    img.src = insertedImageSrc;
    img.style.opacity = '0';
    img.onload = () => {
      if (!useCurrentLayer) {
        // the canvas being edited's "Bitmap" layer, or a new one
        const bitmapLayer = layerManager.getLayerByDisplayName(layerName);

        if (bitmapLayer) layerManager.setCurrentLayer(bitmapLayer.getName());
        else createLayer(layerName);
      }

      const { height, width, x, y } = dimension;
      const newImage = svgCanvas.addSvgElementFromJson({
        attr: {
          'data-ratiofixed': ratioFixed ? 'true' : 'false',
          'data-shading': false,
          'data-threshold': threshold,
          height,
          id: svgCanvas.getNextId(),
          origImage: img.src,
          preserveAspectRatio: 'none',
          style: 'pointer-events:inherit',
          width,
          x,
          y,
        },
        element: 'image',
      });

      ImageData(newImage.getAttribute('origImage')!, {
        grayscale: { is_rgba: true, is_shading: false, is_svg: false, threshold },
        height,
        onComplete(result: any) {
          svgCanvas.setHref(newImage, result.pngBase64);
        },
        width,
      });
      svgCanvas.updateElementColor(newImage);
      selectionManager.selectOnly([newImage]);

      (window as any).updateContextPanel();
    };
  },
  // left panel
  useSelectTool(): void {
    svgEditor.clickSelect();
  },
};

export default funcs;
