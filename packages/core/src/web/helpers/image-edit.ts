import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progress from '@core/app/actions/progress-caller';
import { writableBitmap } from '@core/app/svgedit/bitmapInstances/changes';
import { isBitmap, originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { estimateUpscaleMs, processImageWithAi } from '@core/helpers/api/ai-image-process';
import i18n from '@core/helpers/i18n';
import { blobToDataUrl } from '@core/helpers/image/originalColors';
import { getAlphaCoverage, isAllTransparent } from '@core/helpers/image-alpha';
import imageData from '@core/helpers/image-data';
import { reportImageEditError } from '@core/helpers/image-edit-panel/useImageEditTask';
import jimpHelper from '@core/helpers/jimp-helper';
import { tryEditBitmap } from '@core/helpers/swiftray-editor/client';
import { traceBitmap } from '@core/helpers/swiftray-trace/oneClick';
import type { IBatchCommand } from '@core/interfaces/IHistory';

const REMOVE_BACKGROUND_COST = 0.02;

export const UPSCALE_COST = 0.01;

const getSelectedElem = (): null | SVGImageElement => {
  const selectedElements = selectionManager.getSelectedElements();
  const len = selectedElements.length;

  if (len > 1) return null;

  const element = selectedElements[0] as SVGImageElement;

  if (!element || !isBitmap(element)) return null;

  return element;
};

const getImageAttributes = (
  elem: Element,
): {
  imgUrl: string;
  isFullColor: boolean;
  shading: boolean;
  threshold: number;
} => {
  const imgUrl = originalUrl(elem);
  const isFullColor = elem.getAttribute('data-fullcolor') === '1';
  const shading = elem.getAttribute('data-shading') === 'true';
  let threshold = Number.parseInt(elem.getAttribute('data-threshold') || '128', 10);

  if (Number.isNaN(threshold)) {
    threshold = 128;
  }

  return {
    imgUrl,
    isFullColor,
    shading,
    threshold,
  };
};

const renderImage = (
  imgSrc: string,
  shading: boolean,
  threshold: number,
  isFullColor = false,
): Promise<{ imageBinary?: Uint8ClampedArray; pngBase64: string }> =>
  new Promise((resolve, reject) => {
    imageData(imgSrc, {
      grayscale: isFullColor ? undefined : { is_rgba: true, is_shading: shading, is_svg: false, threshold },
      isFullResolution: true,
      onComplete({ imageBinary, pngBase64 }) {
        resolve({ imageBinary, pngBase64 });
      },
      onError: reject,
    }).catch(reject);
  });

const generateBase64Image = async (
  imgSrc: string,
  shading: boolean,
  threshold: number,
  isFullColor = false,
): Promise<string> => (await renderImage(imgSrc, shading, threshold, isFullColor)).pngBase64;

const readPixels = (imgSrc: string): Promise<Uint8ClampedArray | undefined> =>
  new Promise((resolve, reject) => {
    imageData(imgSrc, {
      isFullResolution: true,
      onComplete: ({ imageBinary }) => resolve(imageBinary),
      onError: reject,
    }).catch(reject);
  });

const addBatchCommand = (
  commandName: string,
  elem: Element,
  changes: { [key: string]: boolean | number | string | undefined },
): IBatchCommand => {
  const batchCommand: IBatchCommand = new history.BatchCommand(commandName);
  const target = writableBitmap(elem, batchCommand);

  if (target !== elem) selectionManager.selectOnly([target as SVGElement], true);

  const setAttribute = (key: string, value: any) => {
    undoManager.beginUndoableChange(key, [target]);

    if (value === undefined) {
      target.removeAttribute(key);
    } else {
      target.setAttribute(key, value);
    }

    const cmd = undoManager.finishUndoableChange();

    if (!cmd.isEmpty()) {
      batchCommand.addSubCommand(cmd);
    }
  };

  Object.keys(changes).forEach((key) => {
    setAttribute(key, changes[key]);
  });

  if (!changes['data-trapezoid']) {
    setAttribute('data-trapezoid', undefined);
  }

  if (!batchCommand.isEmpty()) {
    undoManager.addCommandToHistory(batchCommand);
  }

  return batchCommand;
};

const invertedThreshold = (shading: boolean, threshold: number) => (shading ? threshold : 256 - threshold);

/** One worker decode produces both the full-colour original and the processed display. */
const tryColorEdit = async (element: Element, operation: 'invert' | Uint8Array) => {
  const { imgUrl, isFullColor, shading, threshold } = getImageAttributes(element);
  const response = await fetch(imgUrl);

  if (!response.ok) throw new Error('Could not read image');

  const displayThreshold = operation === 'invert' ? invertedThreshold(shading, threshold) : threshold;
  const result = await tryEditBitmap(
    await response.blob(),
    operation,
    isFullColor ? null : { shading, threshold: displayThreshold },
  );

  if (!result) return null;

  const display = await blobToDataUrl(result.display);

  return {
    display,
    original: URL.createObjectURL(result.original),
    showBlankHint: !isFullColor && result.isBlank && result.hasMixedAlpha,
  };
};

const colorInvert = async (elem?: SVGImageElement): Promise<void> => {
  const element = elem || getSelectedElem();

  if (!element) return;

  const id = 'photo-edit-processing';
  const { imgUrl, isFullColor, shading, threshold } = getImageAttributes(element);
  const newThreshold = invertedThreshold(shading, threshold);
  let isBlank = false;
  let pending: string | undefined;

  progress.openNonstopProgress({ id, message: i18n.lang.beambox.photo_edit_panel.processing });

  try {
    const result = await tryColorEdit(element, 'invert');

    pending = result?.original ?? (await jimpHelper.colorInvert(imgUrl));

    if (!pending) return;

    let display = result?.display;

    if (result) {
      isBlank = result.showBlankHint;
    } else {
      const { imageBinary, pngBase64 } = await renderImage(pending, shading, newThreshold, isFullColor);

      display = pngBase64;

      // Only explain a blank result when the source contained both transparent and visible pixels.
      if (!isFullColor && imageBinary && isAllTransparent(imageBinary)) {
        const source = await readPixels(imgUrl);
        const coverage = source && getAlphaCoverage(source);

        isBlank = Boolean(coverage?.hasOpaque && coverage.hasTransparent);
      }
    }

    const current = getImageAttributes(element);

    if (
      !element.isConnected ||
      current.imgUrl !== imgUrl ||
      current.shading !== shading ||
      current.threshold !== threshold ||
      current.isFullColor !== isFullColor ||
      !display
    ) {
      return;
    }

    addBatchCommand('Image Edit: invert', element, {
      'data-threshold': newThreshold,
      origImage: pending,
      'xlink:href': display,
    });
    pending = undefined;

    // Editing a shared placement already selected its detached replacement.
    if (element.isConnected) selectionManager.selectOnly([element], true);
  } catch (error) {
    reportImageEditError(error);

    return;
  } finally {
    if (pending) URL.revokeObjectURL(pending);

    progress.popById(id);
  }

  if (isBlank) {
    MessageCaller.openMessage({
      content: i18n.lang.beambox.photo_edit_panel.invert_blank_hint,
      duration: 6,
      key: 'invert-blank-hint',
      level: MessageLevel.INFO,
    });
  }
};

const traceImage = async (element: null | SVGImageElement | SVGUseElement = getSelectedElem()): Promise<void> => {
  if (!element) return;

  const { shading, threshold } = getImageAttributes(element);

  if (shading) {
    alertCaller.popUp({ message: i18n.lang.beambox.popup.vectorize_shading_image });

    return;
  }

  await traceBitmap(element, 'vector', threshold);
};

const potrace = async (element: null | SVGImageElement | SVGUseElement = getSelectedElem()): Promise<void> => {
  if (element) await traceBitmap(element, 'outline');
};

/**
 * Sends an image blob to the remove-background API.
 * @returns The cleaned PNG blob on success, null on cancel/error.
 */
export const removeImageBackground = async (
  imageBlob: Blob,
  { featureName, showAlert = true }: { featureName?: string; showAlert?: boolean } = {},
): Promise<Blob | null> =>
  processImageWithAi(imageBlob, {
    cost: REMOVE_BACKGROUND_COST,
    endpoint: '/api/remove-background',
    featureName,
    warning: showAlert ? { configKey: 'skip_bg_removal_warning' } : undefined,
  });

// The upscale API accepts input images up to about this total pixel count (1440 × 1440); 4x is verified safe at that size.
export const MAX_UPSCALE_INPUT_SIZE = 1440;

/**
 * Runs the upscale API on an image element and replaces it with the result.
 * Preparation (size/login checks, scale choice) lives in dialogs/image/showUpscaleModal.
 * @param imageSize natural size of the source, for the duration estimate
 * @returns true once the canvas image was replaced, false on cancel/error.
 */
const upscaleImage = async (
  element: SVGImageElement,
  scale: number,
  imageSize: { height: number; width: number },
): Promise<boolean> => {
  const { imgUrl, isFullColor, shading, threshold } = getImageAttributes(element);
  const progressId = 'photo-edit-processing';
  const startTime = performance.now();
  const estimateMs = estimateUpscaleMs(imageSize.width * imageSize.height, scale);

  progress.openSteppingProgress({
    caption: i18n.lang.beambox.ai_upscale_panel.processing,
    id: progressId,
    message: i18n.lang.beambox.ai_upscale_panel.processing_hint,
    showTips: true,
  });

  // No progress from the API; advance by elapsed time against the estimate and hold at 95% if it runs long.
  const timer = setInterval(() => {
    progress.update(progressId, {
      percentage: Math.min(95, Math.round(((performance.now() - startTime) / estimateMs) * 100)),
    });
  }, 500);

  try {
    const imgData = await (await fetch(imgUrl)).blob();
    // The dialog already shows the cost before starting (prototype D2), so no extra credit confirmation.
    const blob = await processImageWithAi(imgData, {
      cost: UPSCALE_COST,
      endpoint: '/api/upscale',
      formData: { scale: String(scale) },
    });

    if (!blob) return false;

    // API done; the rest is local decode + re-render.
    clearInterval(timer);
    progress.update(progressId, { percentage: 95 });
    // generateBase64Image blocks the main thread; yield so the 95% bar animation (300ms) gets painted first.
    await new Promise((resolve) => setTimeout(resolve, 300));

    const blobUrl = URL.createObjectURL(blob);
    const base64Img = await generateBase64Image(blobUrl, shading, threshold, isFullColor);

    addBatchCommand('Image Edit: Upscale', element, {
      origImage: blobUrl,
      'xlink:href': base64Img,
    });
    selectionManager.selectOnly([element], true);

    return true;
  } finally {
    clearInterval(timer);
    progress.popById(progressId);
  }
};

const removeBackground = async (elem?: SVGImageElement): Promise<void> => {
  const element = elem || getSelectedElem();

  if (!element) {
    return;
  }

  const { imgUrl, isFullColor } = getImageAttributes(element);

  if (!imgUrl) {
    return;
  }

  progress.openNonstopProgress({
    id: 'photo-edit-processing',
    message: i18n.lang.beambox.photo_edit_panel.processing,
  });

  try {
    const imgGet = await fetch(imgUrl);
    const imgData = await imgGet.blob();
    const blob = await removeImageBackground(imgData, {
      featureName: i18n.lang.beambox.right_panel.object_panel.actions_panel.ai_bg_removal,
    });

    if (!blob) {
      return;
    }

    const blobUrl = URL.createObjectURL(blob);
    const newThreshold = 254;
    const base64Img = await generateBase64Image(blobUrl, true, newThreshold, isFullColor);

    addBatchCommand('Image Edit: Remove background', element, {
      'data-no-bg': 'true',
      'data-shading': true,
      'data-threshold': newThreshold,
      origImage: blobUrl,
      'xlink:href': base64Img,
    });
    selectionManager.selectOnly([element], true);
  } finally {
    progress.popById('photo-edit-processing');
  }
};

/**
 *
 * @param img
 * @param opts dir: 0: top-to-bottom, 1: left-to-right, 2: bottom-to-top, 3: right-to-left
 * @param opts factor: the smaller side length ratio to the larger side length, should be in (0, 1)
 * @returns
 */
const trapezoid = (
  img: HTMLCanvasElement | HTMLImageElement,
  opts: { dir?: number; factor?: number; fixSize?: boolean; returnType?: 'base64' | 'canvas' } = {},
): HTMLCanvasElement | string => {
  const { dir = 0, factor = 0.6, fixSize, returnType = 'base64' } = opts;
  const alongX = dir % 2 === 1;
  const reverse = dir > 1;
  const imageRatio = fixSize ? 1 : factor;
  const canvas = document.createElement('canvas');

  canvas.width = Math.round(alongX ? img.width : img.width / imageRatio);
  canvas.height = Math.round(alongX ? img.height / imageRatio : img.height);

  const ctx = canvas.getContext('2d')!;
  const end = alongX ? canvas.width : canvas.height;

  for (let i = 0; i < end; i += 1) {
    const cur = (reverse ? end - i - 1 : i) / (end - 1);
    const lineRatio = factor + (1 - factor) * cur;

    if (alongX) {
      const shift = ((1 - lineRatio) * canvas.height) / 2;

      ctx.drawImage(img, i, 0, 1, img.height, i, shift, 1, lineRatio * canvas.height);
    } else {
      const shift = ((1 - lineRatio) * canvas.width) / 2;

      ctx.drawImage(img, 0, i, img.width, 1, shift, i, lineRatio * canvas.width, 1);
    }
  }

  if (returnType === 'base64') {
    return canvas.toDataURL();
  }

  return canvas;
};

const calculateTrapezoidPoints = (
  points: number[][],
  width: number,
  height: number,
  opts: { dir?: number; factor?: number; fixSize?: boolean } = {},
): number[][] => {
  const { dir = 0, factor = 0.6, fixSize } = opts;
  const alongX = dir % 2 === 1;
  const reverse = dir > 1;
  const imageRatio = fixSize ? 1 : factor;
  const imageWidth = alongX ? width : width / imageRatio;
  const imageHeight = alongX ? height / imageRatio : height;

  const res = points.map(([x, y]) => {
    let lineRatio = alongX ? x / (imageWidth - 1) : y / (imageHeight - 1);

    lineRatio = factor + (1 - factor) * (reverse ? 1 - lineRatio : lineRatio);

    const ret = [0, 0];

    if (alongX) {
      const shift = ((1 - lineRatio) * imageHeight) / 2;

      ret[0] = x;
      ret[1] = shift + lineRatio * y;
    } else {
      const shift = ((1 - lineRatio) * imageWidth) / 2;

      ret[0] = shift + lineRatio * x;
      ret[1] = y;
    }

    return ret;
  });

  return res;
};

export default {
  addBatchCommand,
  calculateTrapezoidPoints,
  colorInvert,
  generateBase64Image,
  getImageAttributes,
  potrace,
  removeBackground,
  removeImageBackground,
  traceImage,
  trapezoid,
  tryColorEdit,
  upscaleImage,
};
