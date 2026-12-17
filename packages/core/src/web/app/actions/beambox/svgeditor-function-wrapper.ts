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
  ...(isInnerEngravingActive() ? (checkFpm1UV() ? ['stl'] : []) : ['dxf', 'ai', 'pdf']),
];

const align = (type: 'b' | 'c' | 'l' | 'm' | 'r' | 't') => {
  const selectedElements = selectionManager.getSelectedElements(true);
  const mode = selectedElements.length > 1 ? 'selected' : 'page';

  svgCanvas.alignSelectedElements(type, mode);
  selectionManager.tempGroupSelectedElements();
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
  /**
   * File > Import: add artwork to the current canvas, never replacing the document or switching
   * the canvas mode (handleFile turns such a file away with a pointer to File > Open)
   */
  importArtwork: async (): Promise<void> => {
    // the command only exists in the editor (disabled elsewhere), so its shortcut does nothing there
    if (!isAtPage('editor')) return;

    const file = await dialog.getFileFromDialog({
      filters: [
        {
          extensions: [...getImportableArtworkExtensions(), ...pcbExtensions, 'zip'],
          name: i18n.lang.topmenu.file.importable_artwork,
        },
      ],
    });

    if (file && isPcbCandidate(file) && (await openPcbSet([file]))) return;

    if (file) await svgEditor.handleFile(file, { additiveOnly: true });

    // back to the select tool, keeping the selection: the importer has selected what it added by now
    // (and a file turned away leaves the user's selection as it was)
    svgEditor.clickSelect(false);
  },
  // main panel
  importImage: async (): Promise<void> => {
    const fromWelcome = isAtPage('welcome');

    if (fromWelcome) {
      if (!checkTabCount()) return;
    } else if (!checkIsAtEditor()) {
      return;
    }

    const file = await dialog.getFileFromDialog({
      filters: [
        {
          extensions: [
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
            'dxf',
            'ai',
            'pdf',
            'svg',
            'bvg',
            'beam',
            'webp',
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
    });

    // Preserve selection on cancel. A late Welcome result must not replace a newly opened project.
    if (!file || (fromWelcome && !isAtPage('welcome'))) return;

    if (isPcbCandidate(file) && (await openPcbSet([file]))) return;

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
  },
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
