import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import history from '@core/app/svgedit/history/history';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { displaySize } from '@core/helpers/image/displaySize';
import { blobToDataUrl } from '@core/helpers/image/originalColors';
import { originalPath } from '@core/helpers/image/originalPath';
import imageData from '@core/helpers/image-data';
import { reportImageEditError } from '@core/helpers/image-edit-panel/useImageEditTask';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import { tryImportGrayscale } from '@core/helpers/swiftray-editor/client';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import undoManager from '../../history/undoManager';
import selectionManager from '../../selection';

import { captureImportDestination } from './vectorImport/destination';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const imageToPngBlob = async (image: HTMLImageElement) =>
  new Promise<Blob>((resolve, reject) => {
    const canvas = document.createElement('canvas');

    canvas.width = image.width;
    canvas.height = image.height;

    const ctx = canvas.getContext('2d')!;

    ctx.drawImage(image, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to convert WebP image'));
    });
  });

const readBitmapFile = async (
  file: Blob | File,
  opts?: {
    beforeInsert?: () => void;
    fit?: { height: number; width: number };
    gray?: boolean;
    offset?: number[];
    parentCmd?: IBatchCommand;
    scale?: number;
    waitForImage?: boolean;
  },
): Promise<null | SVGImageElement> => {
  const { isCurrent } = captureImportDestination();
  const { fit, gray = true, offset = [0, 0], parentCmd, waitForImage = false } = opts ?? {};
  const reader = new FileReader();
  const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    reader.onloadend = (e) => {
      if (e.target?.result instanceof ArrayBuffer) resolve(e.target.result);
      else reject(reader.error ?? new Error('Failed to read image'));
    };
    reader.readAsArrayBuffer(file);
  });

  if (!isCurrent()) return null;

  const img = new Image();
  let original = new Blob([arrayBuffer]);
  let source = URL.createObjectURL(original);
  let display: null | string = null;
  const renderDisplay = () =>
    new Promise<string>((resolve, reject) => {
      const rendering = imageData(source, {
        grayscale: gray ? { is_rgba: true, is_shading: true, is_svg: false, threshold: 254 } : undefined,
        height: img.naturalHeight,
        onComplete: ({ pngBase64 }) => resolve(pngBase64),
        onError: reject,
        width: img.naturalWidth,
      });

      rendering?.catch(reject);
    });

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.style.opacity = '0';
      img.src = source;
    });

    if (file.type === 'image/webp' && isCurrent()) {
      original = await imageToPngBlob(img);

      const newSrc = URL.createObjectURL(original);

      URL.revokeObjectURL(source);
      source = newSrc;
    }

    // Keep small imports, full-color layers and embedded artwork on their existing paths.
    // Finish background work before insertion so users never edit a half-loaded bitmap.
    const { naturalHeight: h, naturalWidth: w } = img;

    if (fit && gray && isCurrent() && w * h >= 1_000_000 && w * h <= 64 * 1024 * 1024 && Math.max(w, h) <= 32768) {
      const size = displaySize(w, h, useGlobalPreferenceStore.getState()['image_downsampling']);
      const png = await tryImportGrayscale(original, size.width, size.height);

      if (png && isCurrent()) display = await blobToDataUrl(png).catch(() => null);
    }

    // A 3D photo needs its texture immediately. Never leave an untracked image
    // in the document if rendering fails or the destination changes.
    if (waitForImage && !display && isCurrent()) display = await renderDisplay();

    if (!isCurrent()) {
      URL.revokeObjectURL(source);

      return null;
    }

    // The bitmap layer and its image must land together, after decoding has succeeded.
    opts?.beforeInsert?.();
  } catch (error) {
    URL.revokeObjectURL(source);
    throw error;
  }

  // The decoder already applied EXIF. Only the SVG frame shrinks, never the original pixels.
  const { naturalHeight: height, naturalWidth: width } = img;
  const scale = fit ? Math.min(1, fit.width / width, fit.height / height) : 1;
  const path = originalPath(file);
  const newImage = svgCanvas.addSvgElementFromJson({
    attr: {
      ...(path && { 'data-original-path': path }),
      'data-ratiofixed': true,
      'data-shading': true,
      'data-threshold': 254,
      height: height * scale,
      id: svgCanvas.getNextId(),
      origImage: source,
      preserveAspectRatio: 'none',
      style: 'pointer-events:inherit',
      width: width * scale,
      x: offset[0],
      y: offset[1],
    },
    element: 'image',
  });

  if (display) {
    svgCanvas.setHref(newImage, display);
  } else {
    void renderDisplay()
      .then((pixels) => {
        // A user can already have replaced the image or applied a new threshold.
        if (
          newImage.getAttribute('origImage') === source &&
          !newImage.hasAttribute('href') &&
          !newImage.hasAttribute('xlink:href')
        ) {
          svgCanvas.setHref(newImage, pixels);
        }
      })
      .catch(reportImageEditError);
  }

  if ((fit || waitForImage) && gray) updateElementColor(newImage, { grayscalePrepared: true });
  else updateElementColor(newImage);

  selectionManager.selectOnly([newImage]);

  const cmd = new history.InsertElementCommand(newImage);

  if (!parentCmd) undoManager.addCommandToHistory(cmd);
  else parentCmd.addSubCommand(cmd);

  return isCurrent() ? (newImage as SVGImageElement) : null;
};

export default readBitmapFile;
