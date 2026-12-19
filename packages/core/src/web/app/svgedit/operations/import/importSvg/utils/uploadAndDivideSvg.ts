import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import messageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import alertConstants from '@core/app/constants/alert-constants';
import en from '@core/app/lang/en';
import svgLaserParser from '@core/helpers/api/svg-laser-parser';
import { startOperation } from '@core/helpers/bug-report/trace';
import { withErrorReportConsent } from '@core/helpers/error-report/consent';
import { pendingSvgInitialization } from '@core/helpers/svg-preprocessing/client';
import { type Parts, preprocessSvg } from '@core/helpers/svg-preprocessing/preprocess';
import { isSvgPreprocessingEnabled } from '@core/helpers/svgPreprocessingPreference';
import webNeedConnectionWrapper from '@core/helpers/web-need-connection-helper';
import fileSystem from '@core/implementations/fileSystem';
import type { ILang } from '@core/interfaces/ILang';
import type { ImportType } from '@core/interfaces/ImportSvg';

import { resolveLinkedImages } from '../../vectorImport/linkedImages';

let idleParser: ReturnType<typeof svgLaserParser> | undefined;

export async function uploadAndDivideSvg(
  file: Blob,
  importType: ImportType,
  lang: ILang,
  normalized?: string,
  editableText = false,
  wireframe = false,
): Promise<null | Parts> {
  const legacy = () => divideWithGhost(file, importType, lang, normalized);

  if (!isSvgPreprocessingEnabled()) return legacy();

  // Resolve once for both paths. A fallback must never re-request a failed
  // link or hand an external image URL to the backend.
  const {
    missing = [],
    references = [],
    skipped,
    source,
  } = await resolveLinkedImages(
    normalized ?? (await file.text()),
    file instanceof File && fileSystem.readSvgImage
      ? (href, limit) => fileSystem.readSvgImage!(file, href, limit)
      : undefined,
  );

  if (skipped || references.length) {
    const details = [
      ...(skipped
        ? [sprintf(lang.beambox.popup.svg_images_skipped ?? en.beambox.popup.svg_images_skipped!, skipped), ...missing]
        : []),
      ...(references.length
        ? [lang.beambox.popup.svg_references_skipped ?? en.beambox.popup.svg_references_skipped!, ...references]
        : []),
    ];

    void messageCaller.openMessage({
      content: details.join('\n'),
      duration: 15,
      key: 'svg-images-skipped',
      level: MessageLevel.WARNING,
      style: { maxHeight: '35vh', overflow: 'auto', overflowWrap: 'anywhere', whiteSpace: 'pre-line' },
    });
  }

  const compatibility = () => divideWithGhost(file, importType, lang, source);
  const loading = pendingSvgInitialization();

  if (loading && !(await loading)) return webNeedConnectionWrapper(compatibility);

  const result = await preprocessSvg(
    source,
    importType === 'layer',
    async (...args) => {
      const { resolveFont } = await import('@core/helpers/svg-preprocessing/resolveFont');

      return resolveFont(...args);
    },
    editableText,
    editableText && importType === 'color' ? 'grouped' : wireframe ? 'wireframe' : 'plain',
  );

  if (result.engine === 'wasm') {
    if (result.incompleteGeometry) {
      void messageCaller.openMessage({
        content: lang.beambox.popup.svg_geometry_incomplete ?? en.beambox.popup.svg_geometry_incomplete!,
        duration: 15,
        key: 'svg-geometry-incomplete',
        level: MessageLevel.WARNING,
      });
    }

    if (result.estimatedViewport) {
      void messageCaller.openMessage({
        content: lang.beambox.popup.svg_viewport_estimated ?? en.beambox.popup.svg_viewport_estimated!,
        duration: 12,
        key: 'svg-viewport-estimated',
        level: MessageLevel.WARNING,
      });
    }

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

  // Keep the original File for consent and the complete static input for conversion.
  console.info('SVG compatibility mode', result.reason);

  return webNeedConnectionWrapper(compatibility);
}

async function divideWithGhost(file: Blob, importType: ImportType, lang: ILang, normalized?: string) {
  // Ghost stores the uploaded file on the socket. Reuse only a successful,
  // idle session, never one with pending sends or a possible late response.
  const svgWebSocket = idleParser ?? svgLaserParser({ type: 'svgeditor' });

  const finish = startOperation('fluxghost', 'divide');

  idleParser = undefined;

  try {
    const uploadResult = await svgWebSocket.uploadPlainSVG(file, normalized);

    if (uploadResult !== 'ok') {
      finish('failed', uploadResult);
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
      finish('failed', output.data);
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

    finish('ok');
    idleParser ??= svgWebSocket;

    return output.data;
  } catch (error) {
    finish('failed', error);
    throw error;
  } finally {
    if (idleParser !== svgWebSocket) svgWebSocket.dispose();
  }
}
