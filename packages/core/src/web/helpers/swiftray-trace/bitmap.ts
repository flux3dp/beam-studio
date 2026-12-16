import NS from '@core/app/constants/namespaces';
import { bitmapSource, href, isBitmapUse, originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { BatchCommand, InsertElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { deleteElements } from '@core/app/svgedit/operations/delete';
import selectionManager from '@core/app/svgedit/selection';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { isBitmapProcessing } from '@core/helpers/image/bitmapProcessing';
import { drawOrientedBitmap } from '@core/helpers/image/drawOrientedBitmap';
import getExifRotationFlag from '@core/helpers/image/getExifRotationFlag';
import { canUseSelectedBitmap } from '@core/helpers/image/selectedBitmap';
import { getSVGCanvas } from '@core/helpers/svg-editor-helper';
import { MAX_TRACE_PIXELS, MAX_TRACE_SIDE } from '@core/helpers/swiftray-trace';

const placementKeys = [
  'x',
  'y',
  'width',
  'height',
  'transform',
  'preserveAspectRatio',
  'data-fullcolor',
  'data-no-bg',
  'data-shading',
  'data-threshold',
];

/** Retain document and DOM identity. Open and Undo can both reuse the old image ID. */
export const captureBitmap = (element: SVGElement) => {
  const source = bitmapSource(element);
  const display = source && href(source);
  const src = originalUrl(element);
  const parent = element.parentNode;
  const layer = element.closest('g.layer');
  const content = document.getElementById('svgcontent');
  const attrs = placementKeys.map((key) => element.getAttribute(key));
  const isCurrent = () =>
    source !== null &&
    layer !== null &&
    isLayerOnCanvas(layer) &&
    element.closest('g.layer') === layer &&
    content === document.getElementById('svgcontent') &&
    content?.contains(element) === true &&
    element.parentNode === parent &&
    canUseSelectedBitmap(element) &&
    !isBitmapProcessing(element) &&
    bitmapSource(element) === source &&
    href(source) === display &&
    originalUrl(element) === src &&
    placementKeys.every((key, index) => element.getAttribute(key) === attrs[index]);

  const grayscale = src !== display && element.getAttribute('data-fullcolor') !== '1';

  return { element, grayscale, isCurrent, source, src };
};

export type TraceBitmap = ReturnType<typeof captureBitmap>;

export class BitmapTooLargeError extends Error {
  constructor() {
    super('Bitmap exceeds trace dimensions');
    this.name = 'BitmapTooLargeError';
  }
}

/** Draw the exact frame sent to the worker. Animated images must not continue playing under the trace. */
export const readBitmap = async (
  { grayscale, src }: TraceBitmap,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
): Promise<ImageData> => {
  if (!/^(?:data:image\/(?:png|jpe?g|webp|gif|bmp);base64,|blob:)/i.test(src)) throw new Error('Invalid bitmap');

  const response = await fetch(src, { signal });

  if (!response.ok) throw new Error('Could not read image');

  const blob = await response.blob();
  let orientation = 1;

  // Imported blob URLs can have no MIME type. Avoid copying the whole PNG or WebP.
  if (grayscale && blob.size >= 2 && new DataView(await blob.slice(0, 2).arrayBuffer()).getUint16(0) === 0xffd8) {
    orientation = getExifRotationFlag(await blob.arrayBuffer());
  }

  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });

  try {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

    const { height, width } = bitmap;

    if (width * height > MAX_TRACE_PIXELS || Math.max(width, height) > MAX_TRACE_SIDE) throw new BitmapTooLargeError();

    const ctx = canvas.getContext('2d');

    if (!ctx) throw new Error('No drawing surface');

    if (orientation > 1) {
      drawOrientedBitmap(ctx, bitmap, width, height, orientation);
    } else {
      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(bitmap, 0, 0);
    }

    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
};

type Dimensions = Pick<ImageData, 'height' | 'width'>;

/** Map the full source rectangle, including its transparent margins, before any rotation or reflection. */
export const placement = (element: SVGElement, pixels: Dimensions): string => {
  let x = Number(element.getAttribute('x'));
  let y = Number(element.getAttribute('y'));
  const w = Number(element.getAttribute('width'));
  const h = Number(element.getAttribute('height'));

  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) throw new Error('Invalid image rectangle');

  let sx = w / pixels.width;
  let sy = h / pixels.height;
  // Beam bitmap symbols stretch to the use rectangle. SVG images default to centered "meet".
  const aspect = isBitmapUse(element) ? 'none' : element.getAttribute('preserveAspectRatio') || 'xMidYMid meet';

  if (aspect !== 'none') {
    const match = /^x(Min|Mid|Max)Y(Min|Mid|Max)(?:\s+meet)?$/.exec(aspect.trim());

    if (!match) throw new Error('Unsupported clipped image');

    const fraction = (align: string) => (align === 'Mid' ? 0.5 : align === 'Max' ? 1 : 0);

    sx = Math.min(sx, sy);
    sy = sx;
    x += fraction(match[1]) * (w - sx * pixels.width);
    y += fraction(match[2]) * (h - sy * pixels.height);
  }

  const matrix = `matrix(${sx} 0 0 ${sy} ${x} ${y})`;

  return [element.getAttribute('transform'), matrix].filter(Boolean).join(' ');
};

export const applyTrace = (target: TraceBitmap, d: string, transform: string, keepOriginal: boolean): boolean => {
  if (!d || !target.isCurrent()) return false;

  const { element } = target;
  const svgCanvas = getSVGCanvas();
  const path = document.createElementNS(NS.SVG, 'path');
  const batch = new BatchCommand('Trace Image');

  path.id = svgCanvas.getNextId();
  path.setAttribute('d', d);
  path.setAttribute('transform', transform);
  path.setAttribute('fill', '#000000');
  path.setAttribute('stroke', 'none');
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  element.after(path);
  updateElementColor(path);
  batch.addSubCommand(new InsertElementCommand(path));

  if (!keepOriginal) batch.addSubCommand(deleteElements([element], true));

  undoManager.addCommandToHistory(batch);
  selectionManager.selectOnly([path], true);
  svgCanvas.call('changed', [path]);

  return true;
};
