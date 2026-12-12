import { convertPdfToSvg } from '@core/helpers/api/pdfToSvg';
import i18n from '@core/helpers/i18n';
import type { PdfHelper } from '@core/interfaces/IPdfHelper';

const pdfToSvgBlob: PdfHelper['pdfToSvgBlob'] = async (file) => {
  try {
    return { blob: await convertPdfToSvg(file) };
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'FLUXGhost: pdf2svg';

    return { errorMessage: `${i18n.lang.beambox.popup.pdf2svg.error_when_converting_pdf}\n${reason}` };
  }
};

export const pdfHelper: PdfHelper = { pdfToSvgBlob };
