import NS from '@core/app/constants/namespaces';
import { bitmapSource, href, isBitmapUse, originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { BatchCommand, InsertElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { deleteElements } from '@core/app/svgedit/operations/delete';
import selectionManager from '@core/app/svgedit/selection';
import { renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { isBitmapProcessing } from '@core/helpers/image/bitmapProcessing';
import { canUseSelectedBitmap } from '@core/helpers/image/selectedBitmap';
import { getSVGCanvas } from '@core/helpers/svg-editor-helper';
import { MAX_TRACE_PIXELS, MAX_TRACE_SIDE } from '@core/helpers/swiftray-trace';

const placementKeys = [
  'x',
  'y',
  'width',
  'height',
  'transform',
  'transform-origin',
  'transform-box',
  'style',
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

  return { element, isCurrent, source, src };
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
  { src }: TraceBitmap,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
): Promise<ImageData> => {
  if (!/^(?:data:image\/(?:png|jpe?g|webp|gif|bmp);base64,|blob:)/i.test(src)) throw new Error('Invalid bitmap');

  const response = await fetch(src, { signal });

  if (!response.ok) throw new Error('Could not read image');

  const blob = await response.blob();

  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });

  try {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

    const { height, width } = bitmap;

    if (width * height > MAX_TRACE_PIXELS || Math.max(width, height) > MAX_TRACE_SIDE) throw new BitmapTooLargeError();

    const ctx = canvas.getContext('2d');

    if (!ctx) throw new Error('No drawing surface');

    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(bitmap, 0, 0);

    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
};

type Dimensions = Pick<ImageData, 'height' | 'width'>;

function imageTransform(element: SVGElement) {
  const { style } = element;

  // The replacement path is inserted under the same parent, so keep
  // ordinary SVG transform lists verbatim. Only CSS placement needs a CTM.
  if (
    !element.hasAttribute('transform-origin') &&
    !element.hasAttribute('transform-box') &&
    !style.transform &&
    !style.transformOrigin &&
    !style.transformBox &&
    !style.translate &&
    !style.rotate &&
    !style.scale &&
    !style.offsetPath
  ) {
    return element.getAttribute('transform');
  }

  const { a, b, c, d, e, f } = renderedLocalMatrix(element);

  return `matrix(${a} ${b} ${c} ${d} ${e} ${f})`;
}

/** Map the full source rectangle, including its transparent margins, before any rotation or reflection. */
export const placement = (element: SVGElement, pixels: Dimensions): string => {
  // SVG geometry properties in inline CSS override presentation attributes.
  // Resolve px directly in user space without measuring the drawing.
  const length = (key: string) => {
    const raw = (element.style.getPropertyValue(key) || element.getAttribute(key) || '0').trim();

    return Number(raw.endsWith('px') ? raw.slice(0, -2) : raw);
  };
  let x = length('x');
  let y = length('y');
  const w = length('width');
  const h = length('height');

  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) throw new Error('Invalid image rectangle');

  let sx = w / pixels.width;
  let sy = h / pixels.height;
  // Beam bitmap symbols stretch to the use rectangle. SVG images default to centered "meet".
  const aspect = isBitmapUse(element) ? 'none' : element.getAttribute('preserveAspectRatio') || 'xMidYMid meet';

  // The optional meet/slice token is ignored when alignment is none.
  if (!/^none(?:\s+(?:meet|slice))?$/.test(aspect.trim())) {
    const match = /^x(Min|Mid|Max)Y(Min|Mid|Max)(?:\s+meet)?$/.exec(aspect.trim());

    if (!match) throw new Error('Unsupported clipped image');

    const fraction = (align: string) => (align === 'Mid' ? 0.5 : align === 'Max' ? 1 : 0);

    sx = Math.min(sx, sy);
    sy = sx;
    x += fraction(match[1]) * (w - sx * pixels.width);
    y += fraction(match[2]) * (h - sy * pixels.height);
  }

  const matrix = `matrix(${sx} 0 0 ${sy} ${x} ${y})`;

  return [imageTransform(element), matrix].filter(Boolean).join(' ');
};

export const applyTrace = (
  target: TraceBitmap,
  d: string,
  transform: string,
  keepOriginal: boolean,
  centerline = false,
): boolean => {
  if (!d || !target.isCurrent()) return false;

  const { element } = target;
  const svgCanvas = getSVGCanvas();
  const path = document.createElementNS(NS.SVG, 'path');
  const batch = new BatchCommand('Trace Image');

  path.id = svgCanvas.getNextId();
  path.setAttribute('d', d);
  path.setAttribute('transform', transform);

  const ink = '#000000';

  path.setAttribute('fill', centerline ? 'none' : ink);
  path.setAttribute('stroke', centerline ? ink : 'none');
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
