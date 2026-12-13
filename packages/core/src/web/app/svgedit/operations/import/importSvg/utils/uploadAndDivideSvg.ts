import alertCaller from '@core/app/actions/alert-caller';
import messageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import alertConstants from '@core/app/constants/alert-constants';
import en from '@core/app/lang/en';
import svgLaserParser from '@core/helpers/api/svg-laser-parser';
import { withErrorReportConsent } from '@core/helpers/error-report/consent';
import { type Parts, preprocessSvg } from '@core/helpers/svg-preprocessing/preprocess';
import { isSvgPreprocessingEnabled } from '@core/helpers/svgPreprocessingPreference';
import webNeedConnectionWrapper from '@core/helpers/web-need-connection-helper';
import type { ILang } from '@core/interfaces/ILang';
import type { ImportType } from '@core/interfaces/ImportSvg';

let idleParser: ReturnType<typeof svgLaserParser> | undefined;

export async function uploadAndDivideSvg(
  file: Blob,
  importType: ImportType,
  lang: ILang,
  normalized?: string,
): Promise<null | Parts> {
  const legacy = () => divideWithGhost(file, importType, lang, normalized);

  if (!isSvgPreprocessingEnabled()) return legacy();

  const result = await preprocessSvg(normalized ?? (await file.text()), importType === 'layer', async (...args) => {
    const { resolveFont } = await import('@core/helpers/svg-preprocessing/resolveFont');

    return resolveFont(...args);
  });

  if (result.engine === 'wasm') {
    if (result.empty) {
      progressCaller.popById('loading_image');
      alertCaller.popUp({
        message: lang.beambox.popup.empty_svg ?? en.beambox.popup.empty_svg!,
        type: alertConstants.SHOW_POPUP_INFO,
      });

      return null;
    }

    if (result.tracedText) {
      void messageCaller.openMessage({
        content: lang.beambox.popup.traced_svg_text ?? en.beambox.popup.traced_svg_text!,
        duration: 7,
        key: 'svg-traced-text',
        level: MessageLevel.WARNING,
      });
    }

    return result.parts;
  }

  // Do not hand a partially rewritten file to Ghost. In particular, linked images need
  // the original File for the existing desktop path resolution and warning.
  console.info('SVG compatibility mode', result.reason);

  return webNeedConnectionWrapper(legacy);
}

async function divideWithGhost(file: Blob, importType: ImportType, lang: ILang, normalized?: string) {
  // Ghost stores the uploaded file on the socket. Reuse only a successful,
  // idle session, never one with pending sends or a possible late response.
  const svgWebSocket = idleParser ?? svgLaserParser({ type: 'svgeditor' });

  idleParser = undefined;

  try {
    const uploadResult = await svgWebSocket.uploadPlainSVG(file, normalized);

    if (uploadResult !== 'ok') {
      progressCaller.popById('loading_image');

      if (uploadResult === 'invalid_path') {
        alertCaller.popUpError({ message: lang.beambox.popup.import_file_contain_invalid_path });
      } else {
        alertCaller.popUpError({ message: lang.beambox.popup.failed_to_load_svg });
      }

      return null;
    }

    const output = await svgWebSocket.divideSVG({ byLayer: importType === 'layer' });

    if (!output.res) {
      progressCaller.popById('loading_image');
      alertCaller.popUpError(
        withErrorReportConsent(
          { message: `#809 ${output.data}` },
          {
            device: null,
            errorCode: '#809',
            scene: () => ({ content: file, name: file instanceof File ? file.name : 'import.svg' }),
          },
        ),
      );

      return null;
    }

    idleParser ??= svgWebSocket;

    return output.data;
  } finally {
    if (idleParser !== svgWebSocket) svgWebSocket.dispose();
  }
}
