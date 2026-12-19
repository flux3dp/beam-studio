import { sprintf } from 'sprintf-js';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { bitmapSource, href, isBitmap, isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import selectionManager from '@core/app/svgedit/selection';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { svgLength } from '@core/app/svgedit/transform/svgLength';
import { isNounProjectElement } from '@core/app/svgedit/utils/nounProject';
import grayscale from '@core/helpers/grayscale';
import i18n from '@core/helpers/i18n';
import imageEdit from '@core/helpers/image-edit';
import isWeb from '@core/helpers/is-web';
import dialog from '@core/implementations/dialog';

import { isBitmapProcessing } from './bitmapProcessing';
import { originalPath } from './originalPath';

const fileName = 'image.png';
const maxPixels = 1e8;
const rasterUrl = /^(?:data:image\/(?:png|jpe?g|webp|gif|bmp);base64,|blob:)/i;
const blocked = '[data-lock="true"], .lock, [data-stl], [data-stl-photo], [data-tempgroup], [mask]:not([mask="none"])';
const settings = ['data-shading', 'data-threshold', 'data-fullcolor', 'width', 'height', 'style', 'transform'];

const available = (element: Element): boolean => {
  if (isNounProjectElement(element) || element.closest(blocked)) return false;

  for (let node: Element | null = element; node instanceof SVGElement; node = node.parentElement) {
    if (node.style.mask || node.style.maskImage || node.style.clipPath || node.style.filter) return false;

    const clip = node.getAttribute('clip-path');

    if (clip && clip !== 'none' && !(node.matches('g.layer') && clip === 'url(#scene_mask)')) return false;

    const filter = node.getAttribute('filter');

    // Layer and printing tints are UI overlays. Any other filter could hide or alter content.
    if (filter && !/^url\(#(?:filter#[\da-f]+|printing-color-filter-[cmy])\)$/i.test(filter)) return false;
  }

  return true;
};

const selectedSource = (elem: SVGElement) => {
  if (!elem.isConnected || !isBitmap(elem) || !available(elem)) return null;

  const selection = selectionManager.getSelectedElements();

  if (selection.length !== 1 || selection[0] !== elem) return null;

  const source = bitmapSource(elem);

  if (!source || (source !== elem && !available(source))) return null;

  return rasterUrl.test(href(source)) ? source : null;
};

export const canUseSelectedBitmap = (elem: SVGElement): boolean => Boolean(selectedSource(elem));

const capture = (elem: SVGElement) => {
  const source = selectedSource(elem);

  if (!source || isBitmapProcessing(elem)) throw new Error('Unavailable bitmap');

  const display = href(source);
  const original = source.getAttribute('origImage');
  const values = settings.map((attr) => elem.getAttribute(attr));

  const check = () => {
    if (
      selectedSource(elem) !== source ||
      isBitmapProcessing(elem) ||
      href(source) !== display ||
      source.getAttribute('origImage') !== original ||
      settings.some((attr, index) => elem.getAttribute(attr) !== values[index])
    ) {
      throw new Error('Bitmap changed');
    }
  };

  return { check, display };
};

const notifyError = (content: string) => {
  MessageCaller.openMessage({ content, level: MessageLevel.ERROR });
};

/** With no frame, copy the processed pixels at their own resolution. Only fit adds transparent padding. */
const drawBitmap = async (file: Blob, frame?: { height: number; width: number }) => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });

  try {
    const { height: h, width: w } = bitmap;

    if (frame && !(frame.width > 0 && frame.height > 0)) throw new Error('Invalid frame');

    const ratio = frame ? frame.width / frame.height : w / h;
    const paddedW = frame ? Math.max(w, h * ratio) : w;
    const paddedH = frame ? Math.max(h, w / ratio) : h;
    // On small pixel art a fractional padding pixel can visibly stretch
    // the source. Use a bounded integer grid only for those tiny frames.
    const tiny = Math.max(paddedW, paddedH) <= 128;
    const factor = tiny && (!Number.isInteger(paddedW) || !Number.isInteger(paddedH)) ? 4 : 1;
    const width = Math.round(paddedW * factor);
    const height = Math.round(paddedH * factor);

    if (!(ratio > 0 && width * height <= maxPixels && Math.max(width, height) <= 32767)) {
      throw new Error('Invalid bitmap dimensions');
    }

    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');

    if (!ctx) throw new Error('Could not create bitmap surface');

    // With an odd margin, drawing on a half pixel resamples the entire
    // native image and blurs even one-pixel details.
    const x = Math.floor((width - w * factor) / 2);
    const y = Math.floor((height - h * factor) / 2);

    if (factor === 1) {
      ctx.drawImage(bitmap, x, y);
    } else {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bitmap, x, y, w * factor, h * factor);
    }

    return { canvas, ctx };
  } finally {
    bitmap.close();
  }
};

const pngBlob = async (canvas: HTMLCanvasElement) => {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

  if (!blob) throw new Error('PNG encoding failed');

  return blob;
};

export const replaceImageToFit = async (elem: SVGElement, pick: () => Promise<Blob | null>) => {
  const id = 'replace-image-to-fit';
  let processing = false;

  try {
    const { check } = capture(elem);
    const file = await pick();

    if (!file) return;

    check();
    processing = true;
    progressCaller.openNonstopProgress({ id, message: i18n.lang.beambox.popup.loading_image, showTips: true });

    const { a, b, c, d } = matrixToCanvas(elem);
    const scaleX = Math.hypot(a, b);
    const scaleY = Math.hypot(c, d);
    const frame = elem.style.width || elem.style.height ? (elem as SVGGraphicsElement).getBBox() : null;
    const { canvas, ctx } = await drawBitmap(file, {
      height: (frame?.height ?? svgLength(elem, 'height')) * scaleY,
      width: (frame?.width ?? svgLength(elem, 'width')) * scaleX,
    });
    const original = await pngBlob(canvas);

    check();

    const { isFullColor, shading, threshold } = imageEdit.getImageAttributes(elem);

    if (!isFullColor) {
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);

      pixels.data.set(grayscale(pixels.data, { is_shading: shading, threshold }));
      ctx.putImageData(pixels, 0, 0);
    }

    const display = canvas.toDataURL('image/png');

    if (!display.startsWith('data:image/png;base64,')) throw new Error('PNG encoding failed');

    // A successful command owns the URL, including undo and redo. Allocate it only at the write boundary.
    const url = URL.createObjectURL(original);

    try {
      const changes: Record<string, string | undefined> = { 'data-original-path': originalPath(file), origImage: url };

      // The padding already compensates for an anisotropic frame transform.
      if (Math.abs(scaleX - scaleY) > 1e-8 && !isBitmapUse(elem)) changes.preserveAspectRatio = 'none';

      if (elem.hasAttribute('data-no-bg')) changes['data-no-bg'] = undefined;

      if (isBitmapUse(elem) || elem.hasAttribute('xlink:href')) changes['xlink:href'] = display;

      if (!isBitmapUse(elem) && elem.hasAttribute('href')) changes.href = display;

      imageEdit.addBatchCommand('Replace Image to Fit', elem, changes);
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  } catch {
    notifyError(i18n.lang.puzzle_generator.image_load_failed);
  } finally {
    if (processing) progressCaller.popById(id);
  }
};

export const saveProcessedPng = async (elem: SVGElement) => {
  const { message, topmenu } = i18n.lang;

  try {
    const { check, display } = capture(elem);
    const getContent = async () => {
      check();

      // Decode just the local display image. Re-encoding also strips source file metadata.
      const response = await fetch(display);

      if (!response.ok) throw new Error('Could not read processed image');

      const { canvas } = await drawBitmap(await response.blob());
      const png = await pngBlob(canvas);

      check();

      return png;
    };

    await dialog.writeFileDialog(getContent, topmenu.file.save_png, fileName, [
      { extensions: ['png'], name: topmenu.file.png_files },
    ]);

    if (isWeb()) {
      MessageCaller.openMessage({
        content: sprintf(message.file_download_requested, fileName),
        level: MessageLevel.INFO,
      });
    }
  } catch {
    notifyError(message.file_download_failed);
  }
};
