import jsPDF from 'jspdf';

import { dpmm } from '@core/app/actions/beambox/constant';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import { getDefaultFileName } from '@core/helpers/file/export/utils/common';
import i18n from '@core/helpers/i18n';
import { svgStringToCanvas } from '@core/helpers/image/svgStringToCanvas';
import isWeb from '@core/helpers/is-web';
import { isMac } from '@core/helpers/system-helper';
import dialog from '@core/implementations/dialog';

import { PDF_DPI } from '../constants';
import { usePrintAndCutStore } from '../store';

import { getContentBBoxFromState, getGridOffsets, getPaperDimensionsMm, getPaperRect } from './layout';
import { getMarkBaseColor } from './markBase';
import { buildMarksSvg } from './markSvg';
import { preparePrintArtwork } from './preparePrintArtwork';

interface RenderedContent {
  base64: string;
  heightMm: number;
  widthMm: number;
  /** Position of the content image on the paper, in mm from the paper's top-left */
  xMm: number;
  yMm: number;
}

/**
 * Render only the content area (design + marks) on a transparent background.
 */
const renderContentBase64 = async (
  state: ReturnType<typeof usePrintAndCutStore.getState>,
): Promise<null | RenderedContent> => {
  const paperRect = getPaperRect(state);
  const contentBBox = getContentBBoxFromState(state);

  if (!paperRect || !contentBBox) return null;

  // 1mm padding so strokes on the content edge are not clipped
  const pad = dpmm;
  const contentRect = {
    height: contentBBox.height + 2 * pad,
    width: contentBBox.width + 2 * pad,
    x: contentBBox.x - pad,
    y: contentBBox.y - pad,
  };
  const widthMm = contentRect.width / dpmm;
  const heightMm = contentRect.height / dpmm;
  const canvasWidth = Math.round((widthMm / 25.4) * PDF_DPI);
  const canvasHeight = Math.round((heightMm / 25.4) * PDF_DPI);
  // in layer mode, the selected cut layer is not printed: it is for the laser cutter
  const contourLayerElement =
    state.contourSource === 'layer' && state.contourLayerName
      ? layerManager.getLayerElementByName(state.contourLayerName)
      : null;
  // the base disc keeps the mark detectable on transparent material over a dark
  // bed (white by default: white-ink printers print it, others print nothing there)
  const marksHtml = buildMarksSvg(state.markPositions, state.markType, getMarkBaseColor());
  // the design renders once and each additional grid copy references it
  const copiesHtml = getGridOffsets(state)
    .filter(({ dx, dy }) => dx !== 0 || dy !== 0)
    .map(({ dx, dy }) => `<use href="#print-and-cut-pdf-design" transform="translate(${dx}, ${dy})"/>`)
    .join('');
  const { defsHtml, fontFaceCss, layersHtml } = await preparePrintArtwork('pdf', contourLayerElement);
  const svgString = `
    <svg
      width="${canvasWidth}"
      height="${canvasHeight}"
      viewBox="${contentRect.x} ${contentRect.y} ${contentRect.width} ${contentRect.height}"
      xmlns:svg="http://www.w3.org/2000/svg"
      xmlns="http://www.w3.org/2000/svg"
      xmlns:xlink="http://www.w3.org/1999/xlink"
    >
      ${fontFaceCss}
      ${defsHtml}
      <g id="print-and-cut-pdf-design">${layersHtml}</g>
      ${copiesHtml}
      ${marksHtml}
    </svg>`;
  const canvas = await svgStringToCanvas(svgString, canvasWidth, canvasHeight);

  return {
    base64: canvas.toDataURL('image/png'),
    heightMm,
    widthMm,
    xMm: (contentRect.x - paperRect.x) / dpmm,
    yMm: (contentRect.y - paperRect.y) / dpmm,
  };
};

/**
 * Export the design and the alignment marks as a printable PDF.
 * The offset cut paths are not included: they are only used by the laser cutter.
 * @returns true when the PDF was exported: written to the chosen file on
 * desktop, handed to the browser download on web (the web save dialog has no
 * path to return and no cancel to observe); false on cancellation or document replacement
 * @throws when the PDF could not be built or written
 */
export const exportPrintAndCutPdf = async (): Promise<boolean> => {
  const t = i18n.lang.topmenu.file;

  const generation = getDocumentGeneration();
  const state = usePrintAndCutStore.getState();
  const content = await renderContentBase64(state);

  if (!content) throw new Error('Print and Cut: no content to export');

  if (generation !== getDocumentGeneration() || state !== usePrintAndCutStore.getState()) return false;

  const { heightMm, widthMm } = getPaperDimensionsMm(state);

  // jsPDF swaps the format dimensions when they disagree with the orientation,
  // so derive it from the computed dimensions ('fit' ignores state.orientation)
  const orientation = widthMm > heightMm ? 'landscape' : 'portrait';
  const pdf = new jsPDF({ format: [widthMm, heightMm], orientation, unit: 'mm' });

  pdf.addImage(content.base64, 'PNG', content.xMm, content.yMm, content.widthMm, content.heightMm);

  const getContent = () => new Blob([pdf.output('blob')], { type: 'application/pdf' });
  const filePath = await dialog.writeFileDialog(getContent, t.save_pdf, getDefaultFileName(), [
    { extensions: ['pdf'], name: isMac() ? 'PDF (*.pdf)' : 'PDF' },
    { extensions: ['*'], name: t.all_files },
  ]);

  return generation === getDocumentGeneration() && (isWeb() || Boolean(filePath));
};
