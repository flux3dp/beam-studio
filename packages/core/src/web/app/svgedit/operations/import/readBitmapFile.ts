import history from '@core/app/svgedit/history/history';
import updateElementColor from '@core/helpers/color/updateElementColor';
import getExifRotationFlag from '@core/helpers/image/getExifRotationFlag';
import imageData from '@core/helpers/image-data';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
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
    gray?: boolean;
    offset?: number[];
    parentCmd?: IBatchCommand;
    scale?: number;
    waitForImage?: boolean;
  },
): Promise<null | SVGImageElement> => {
  const { isCurrent } = captureImportDestination();
  const { gray = true, offset = [0, 0], parentCmd, waitForImage = false } = opts ?? {};
  const reader = new FileReader();
  const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    reader.onloadend = (e) => {
      if (e.target?.result instanceof ArrayBuffer) resolve(e.target.result);
      else reject(reader.error ?? new Error('Failed to read image'));
    };
    reader.readAsArrayBuffer(file);
  });

  if (!isCurrent()) return null;

  // TODO: comment out this until more precise spec is defined
  // const [dpmmX, dpmmY] = await getDpmm(arrayBuffer, file.type);
  const [dpmmX, dpmmY] = [10, 10];
  const scaleX = 10 / dpmmX;
  const scaleY = 10 / dpmmY;
  const rotationFlag = getExifRotationFlag(arrayBuffer);
  const img = new Image();
  let source = URL.createObjectURL(new Blob([arrayBuffer]));

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.style.opacity = '0';
      img.src = source;
    });

    if (file.type === 'image/webp' && isCurrent()) {
      const pngBlob = await imageToPngBlob(img);
      const newSrc = URL.createObjectURL(pngBlob);

      URL.revokeObjectURL(source);
      source = newSrc;
    }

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

  const { height, width } = img;
  const newImage = svgCanvas.addSvgElementFromJson({
    attr: {
      'data-ratiofixed': true,
      'data-shading': true,
      'data-threshold': 254,
      height: (rotationFlag <= 4 ? height : width) * scaleY,
      id: svgCanvas.getNextId(),
      origImage: source,
      preserveAspectRatio: 'none',
      style: 'pointer-events:inherit',
      width: (rotationFlag <= 4 ? width : height) * scaleX,
      x: offset[0],
      y: offset[1],
    },
    element: 'image',
  });

  let imageReady = Promise.resolve();

  await new Promise<void>((resolve) => {
    imageReady = new Promise<void>((resolveImage) => {
      imageData(newImage.getAttribute('origImage')!, {
        grayscale: gray ? { is_rgba: true, is_shading: true, is_svg: false, threshold: 254 } : undefined,
        height,
        onComplete: (result: any) => {
          svgCanvas.setHref(newImage, result.pngBase64);
          resolveImage();
        },
        rotationFlag,
        width,
      });
    });
    updateElementColor(newImage);
    selectionManager.selectOnly([newImage]);

    const cmd = new history.InsertElementCommand(newImage);

    if (!parentCmd) undoManager.addCommandToHistory(cmd);
    else parentCmd.addSubCommand(cmd);

    if (!offset) {
      svgCanvas.alignSelectedElements('l', 'page');
      svgCanvas.alignSelectedElements('t', 'page');
    }

    resolve();
  });

  // for callers that read the processed image right away, e.g. as the texture of a photo plane
  if (waitForImage) await imageReady;

  return isCurrent() ? (newImage as SVGImageElement) : null;
};

export default readBitmapFile;
