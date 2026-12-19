import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { BatchCommand, InsertElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { importDxfFromText, looksLikeDxfText } from '@core/app/svgedit/operations/import/importDxfFromClipboard';
import { ensureModeForImport } from '@core/app/svgedit/operations/import/innerEngravingGate';
import { pasteFiles } from '@core/app/svgedit/operations/import/pasteFiles';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import updateElementColor from '@core/helpers/color/updateElementColor';
import i18n from '@core/helpers/i18n';
import imageData from '@core/helpers/image-data';
import type { IImageDataResult } from '@core/interfaces/IImage';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { pasteWithDefaultPosition } from '../actions/paste';

import { captureDestination, capturePasteCanvas } from './destination';

type PasteCanvas = Pick<ISVGCanvas, 'addSvgElementFromJson' | 'call' | 'getNextId'>;
type HandleFile = (file: File) => Promise<void>;

const decodeImage = (src: string, fullColor: boolean, useBrowserDecoder = false) =>
  new Promise<IImageDataResult>((resolve, reject) => {
    // Grayscale decoding completes in an image load callback, after imageData itself returns.
    imageData(src, {
      grayscale: fullColor ? undefined : { is_rgba: true, is_shading: true, is_svg: false, threshold: 254 },
      onComplete: resolve,
      onError: reject,
      useBrowserDecoder,
    }).catch(reject);
  });

const prepareHtmlImage = async (src: string, handleFile: HandleFile, isCurrent: () => boolean, fullColor: boolean) => {
  const group = layerManager.getCurrentLayerElement();

  if (!isCurrent() || group?.getAttribute('data-lock') === 'true' || group?.getAttribute('display') === 'none') return;

  let temporaryUrl: string | undefined;

  try {
    const response = await fetch(src);

    if (!response.ok) throw new Error('Failed to fetch clipboard image');

    const blob = await response.blob();

    if (!isCurrent()) return;

    if (isInnerEngravingActive()) {
      // The file path creates a photo plane. A bare image is invisible in the 3D canvas.
      await handleFile(new File([blob], 'clipboard-image.png', { type: blob.type }));

      return;
    }

    temporaryUrl = URL.createObjectURL(blob);

    // The print decoder handles ICC profiles but does not support WebP or AVIF.
    const useBrowser = /^image\/(?:webp|avif|svg\+xml)$/i.test(blob.type);
    const result = await decodeImage(temporaryUrl, fullColor, useBrowser);

    // ICC-preserving CMYK previews return the original JPEG without a canvas.
    let frame = result.naturalSize ?? result.canvas;

    if (!frame) {
      const source = new Image();

      source.src = temporaryUrl;
      await source.decode();
      frame = { height: source.naturalHeight, width: source.naturalWidth };
    }

    if (!isCurrent()) return;

    const { height, width } = frame;
    const prepared = { height, origImage: temporaryUrl, preview: result.pngBase64, width };

    temporaryUrl = undefined;

    return prepared;
  } catch {
    if (isCurrent()) {
      alertCaller.popUp({
        message: i18n.lang.beambox.svg_editor.unable_to_fetch_clipboard_img,
        type: alertConstants.SHOW_POPUP_WARNING,
      });
    }
  } finally {
    if (temporaryUrl) URL.revokeObjectURL(temporaryUrl);
  }
};

export const pasteClipboardData = async (
  clipboardData: DataTransfer | null,
  svgCanvas: PasteCanvas,
  handleFile: HandleFile,
) => {
  if (clipboardData) {
    const plainText = clipboardData.types.includes('text/plain') ? clipboardData.getData('text/plain') : '';
    const bx = plainText.startsWith('BX clip:');

    if (clipboardData.types.includes('Files') && clipboardData.files.length) {
      // Importing SVG can deliberately create and select a layer. Keep subsequent files on
      // the original canvas, but do not require the first layer to remain selected.
      const isCurrent = capturePasteCanvas();

      await pasteFiles(clipboardData.files, async (file) => {
        if (isCurrent()) await handleFile(file);
      });

      return;
    }

    if (!bx && looksLikeDxfText(plainText)) {
      // An approved mode switch intentionally starts a new document.
      if (isInnerEngravingActive() && !(await ensureModeForImport(false))) return;

      const isCurrent = capturePasteCanvas();

      if (!(await importDxfFromText(plainText)) && isCurrent()) {
        alertCaller.popUpError({ message: i18n.lang.beambox.popup.dxf_paste_failed });
      }

      return;
    }

    if (clipboardData.types.includes('text/html')) {
      // Parse without starting downloads for unrelated markup. Only embedded
      // clipboard images may follow the first URL.
      const markup = document.createElement('template');

      markup.innerHTML = clipboardData.getData('text/html');

      const sources = Array.from(markup.content.querySelectorAll('img[src]'), (node) => node.getAttribute('src')!)
        .filter(Boolean)
        .filter((src, index) => index === 0 || /^data:image\//i.test(src));

      if (sources.length) {
        const sameDestination = captureDestination();
        const group = layerManager.getCurrentLayerElement();
        const fullColor = group?.getAttribute('data-fullcolor') === '1';
        const isCurrent = () => sameDestination() && (group?.getAttribute('data-fullcolor') === '1') === fullColor;
        const prepared: Array<{ height: number; origImage: string; preview: string; width: number }> = [];

        // Keep one decoder live at a time. Only attach the images once the
        // entire paste can be committed to the original layer synchronously.
        for (const src of sources) {
          if (!isCurrent()) break;

          const image = await prepareHtmlImage(src, handleFile, isCurrent, fullColor);

          if (image) prepared.push(image);
        }

        if (!isCurrent()) {
          for (const image of prepared) URL.revokeObjectURL(image.origImage);

          return;
        }

        if (!prepared.length) return;

        const inserted: SVGElement[] = [];
        const batch = new BatchCommand('Paste images');
        let offset = 0;

        for (const { height, origImage, preview, width } of prepared) {
          const image = svgCanvas.addSvgElementFromJson({
            attr: {
              'data-ratiofixed': true,
              'data-shading': true,
              'data-threshold': 254,
              height,
              id: svgCanvas.getNextId(),
              origImage,
              preserveAspectRatio: 'none',
              style: 'pointer-events:inherit',
              width,
              x: offset,
              'xlink:href': preview,
              y: 0,
            },
            element: 'image',
          });

          // The preview already matches the destination. Starting a second
          // color pass here would launch one concurrent decoder per image.
          if (fullColor) {
            image.setAttribute('data-fullcolor', '1');
            image.setAttribute('display-fullcolor', '1');
          } else {
            updateElementColor(image, { grayscalePrepared: true });
          }

          inserted.push(image);
          batch.addSubCommand(new InsertElementCommand(image));
          offset += width;
        }

        undoManager.addCommandToHistory(batch);
        svgCanvas.call('changed', inserted);

        return;
      }
    }

    if (bx) {
      await pasteWithDefaultPosition(undefined, undefined, plainText);

      return;
    }
  }

  await pasteWithDefaultPosition();
};
