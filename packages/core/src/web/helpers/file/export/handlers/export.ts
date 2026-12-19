import jsPDF from 'jspdf';
import { pipe } from 'remeda';
import { match } from 'ts-pattern';

import Progress from '@core/app/actions/progress-caller';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import workareaManager from '@core/app/svgedit/workarea';
import { updateRecentFiles } from '@core/helpers/file/recentFiles';
import i18n from '@core/helpers/i18n';
import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';
import { buildWebFontFaceCss } from '@core/helpers/image/webFontFaceCss';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { layersToA4Base64 } from '@core/helpers/layer/layersToA4Base64';
import { convertAllTextToPath } from '@core/helpers/path/convertToPath';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import { isMac } from '@core/helpers/system-helper';
import { convertVariableText } from '@core/helpers/variableText';
import dialog from '@core/implementations/dialog';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { getDefaultFileName, switchSymbolWrapper } from '../utils/common';
import { checkNounProjectElements, removeNPElementsWrapper } from '../utils/nounProject';
import { withExportChanges } from '../utils/withExportChanges';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

export const exportAsBVG = async (): Promise<boolean> => {
  if (!(await checkNounProjectElements())) {
    return false;
  }

  selectionManager.clearSelection();

  const defaultFileName = getDefaultFileName();
  const langFile = i18n.lang.topmenu.file;

  svgCanvas.removeUnusedDefs();

  const getContent = () =>
    removeNPElementsWrapper(() =>
      switchSymbolWrapper(async () => {
        const revert = await convertVariableText();

        try {
          return svgCanvas.getSvgString({ includeFileNotes: true });
        } finally {
          revert?.();
        }
      }),
    );
  const newFilePath = await dialog.writeFileDialog(getContent, langFile.export_bvg, defaultFileName, [
    { extensions: ['bvg'], name: isMac() ? `${langFile.scene_files} (*.bvg)` : langFile.scene_files },
    { extensions: ['*'], name: langFile.all_files },
  ]);

  // Exporting writes a copy: the open document keeps its name, location and unsaved state
  if (newFilePath) {
    updateRecentFiles(newFilePath);

    return true;
  }

  return false;
};

export const exportAsSVG = async (): Promise<void> => {
  if (!(await checkNounProjectElements())) {
    return;
  }

  selectionManager.clearSelection();
  svgCanvas.removeUnusedDefs();

  // Both save dialogs write any returned string, including an empty one. Abort their content
  // callback on font cancellation and only swallow this specific cancellation at the boundary.
  const cancelled = new DOMException('Cancelled', 'AbortError');
  const getContent = () =>
    withExportChanges(async (register) => {
      register(await convertVariableText());

      const { revert, success } = await convertAllTextToPath();

      register(revert);

      if (!success) throw cancelled;

      const layers = Array.from(document.querySelectorAll<SVGGElement>('#svgcontent g.layer'));

      for (const layer of layers) {
        const clipPath = layer.getAttribute('clip-path');

        // Strip the application's bed clip only. A user clip is part of the design.
        if (clipPath?.replaceAll(/['"]/g, '').trim() !== 'url(#scene_mask)') continue;

        register(() => layer.setAttribute('clip-path', clipPath));
        layer.removeAttribute('clip-path');
      }

      // the canvas being edited of a multi-canvas document; BVG export keeps the whole document
      return removeNPElementsWrapper(() =>
        switchSymbolWrapper(() =>
          withExportChanges(async (restore) => {
            // The vector definitions are active now. Their cached screen previews
            // hold document-local blob URLs that cannot travel in a standalone SVG.
            for (const preview of document.querySelectorAll('defs > symbol[data-origin-symbol]')) {
              const parent = preview.parentNode!;
              const next = preview.nextSibling;
              const origin = document.getElementById(preview.getAttribute('data-origin-symbol')!);

              if (origin?.getAttribute('data-image-symbol') !== preview.id) continue;

              restore(() => {
                parent.insertBefore(preview, next);
                origin.setAttribute('data-image-symbol', preview.id);
              });
              origin.removeAttribute('data-image-symbol');
              preview.remove();
            }

            return svgCanvas.getSvgString({ canvasId: useCanvasesStore.getState().activeCanvasId, unit: 'mm' });
          }),
        ),
      );
    });
  const defaultFileName = getDefaultFileName();
  const langFile = i18n.lang.topmenu.file;

  try {
    await dialog.writeFileDialog(getContent, langFile.save_svg, defaultFileName, [
      { extensions: ['svg'], name: isMac() ? `${langFile.svg_files} (*.svg)` : langFile.svg_files },
      { extensions: ['*'], name: langFile.all_files },
    ]);
  } catch (error) {
    if (error !== cancelled) throw error;
  }
};

export const exportAsImage = async (type: 'jpg' | 'png'): Promise<void> => {
  const langFile = i18n.lang.topmenu.file;

  selectionManager.clearSelection();
  svgCanvas.removeUnusedDefs();

  const getContent = async () => {
    const revert = await convertVariableText();
    let output: string;

    try {
      // the isolated <img> render cannot see the app document's webfonts, so inline their bytes
      // instead of converting text to paths
      const fontFaceCss = await buildWebFontFaceCss([document.getElementById('svgcontent')!]);

      output = (
        await switchSymbolWrapper(() =>
          svgCanvas.getSvgString({ canvasId: useCanvasesStore.getState().activeCanvasId }),
        )
      ).replace(/<svg[^>]*>/, (svgTag) => svgTag + fontFaceCss);
    } finally {
      revert?.();
    }

    Progress.openNonstopProgress({ id: 'export_image', message: langFile.converting });

    const { height, width } = workareaManager;
    const canvas = await svgStringToCanvas(output, width, height);
    const base64 = match(type)
      .with('png', () =>
        pipe(canvas.toDataURL('image/png'), (base64) => base64.replace(/^data:image\/\w+;base64,/, '')),
      )
      .with('jpg', () => {
        const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, width, height);

        return pipe(canvas.toDataURL('image/jpeg', 1.0), (base64) => base64.replace(/^data:image\/\w+;base64,/, ''));
      })
      .exhaustive();

    return new Blob([Buffer.from(base64, 'base64') as unknown as Blob]);
  };
  const defaultFileName = getDefaultFileName();
  const fileTypeName = `${langFile[`${type}_files`]}`;

  try {
    await dialog.writeFileDialog(getContent, langFile[`save_${type}`], defaultFileName, [
      { extensions: [type], name: isMac() ? `${fileTypeName} (*.${type})` : fileTypeName },
      { extensions: ['*'], name: langFile.all_files },
    ]);
  } finally {
    Progress.popById('export_image');
  }
};

export const exportUvPrintAsPdf = async (): Promise<void> => {
  selectionManager.clearSelection();
  svgCanvas.removeUnusedDefs();

  const {
    topmenu: { file: lang },
  } = i18n.lang;
  const revert = await convertVariableText();
  let base64: string;

  try {
    const layers = layerManager
      .getAllLayers()
      .map((layer) => layer.getGroup())
      .filter((layerG) => getData(layerG, 'module') === LayerModule.UV_PRINT);

    base64 = await switchSymbolWrapper(() => layersToA4Base64(layers));
  } finally {
    revert?.();
  }

  const defaultFileName = getDefaultFileName();

  const pdf = new jsPDF().addImage(base64, 'PNG', 0, 0, 210, 297);
  const getContent = () => new Blob([pdf.output('blob')], { type: 'application/pdf' });

  await dialog.writeFileDialog(getContent, lang.save_pdf, defaultFileName, [
    { extensions: ['pdf'], name: isMac() ? `PDF (*.pdf)` : 'PDF' },
    { extensions: ['*'], name: lang.all_files },
  ]);
};
