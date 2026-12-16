import { isBitmap, isBitmapUse, originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { isNounProjectElement } from '@core/app/svgedit/utils/nounProject';
import { isBitmapProcessing } from '@core/helpers/image/bitmapProcessing';

const blocked =
  'defs, symbol, mask, clipPath, .lock, [data-lock="true"], [display="none"], [visibility="hidden"], [data-textpath-g], [data-stl], [data-stl-photo], [data-group-ids], [data-imageborder], [mask]:not([mask="none"])';

function editable(element: SVGElement) {
  const parent = element.parentElement;

  if (!parent || !element.isConnected || element.closest(blocked) || isNounProjectElement(element)) return false;

  if (!parent.matches('g[data-tempgroup="true"]') && !(parent.matches('g.layer') && isLayerOnCanvas(parent))) {
    return false;
  }

  return !element.matches('[clip-path]:not([clip-path="none"])') && !element.style.clipPath && !element.style.mask;
}

export function canMaskImage(image: SVGElement) {
  return (
    isBitmap(image) &&
    editable(image) &&
    !isBitmapProcessing(image) &&
    /^(blob:|data:image\/(?:png|jpe?g|webp|gif|bmp);base64,)/i.test(originalUrl(image)) &&
    Number(image.getAttribute('width')) > 0 &&
    Number(image.getAttribute('height')) > 0
  );
}

export function isMaskShape(element: SVGElement): element is SVGGeometryElement {
  if (!element.matches('path,rect,circle,ellipse,polygon') || !editable(element)) return false;

  const data = shapePath(element).trim();

  // Do not silently close an open contour in a compound path.
  return !!data && data.split(/(?=[mM])/).every((contour) => /[zZ]\s*$/.test(contour));
}

export function maskPair(group: SVGElement) {
  if (!group.matches('g[data-tempgroup="true"]')) return null;

  const elements = Array.from(group.children).filter(
    (item) => !item.matches('[data-imageborder],title'),
  ) as SVGElement[];

  if (elements.length !== 2) return null;

  const image = elements.find(canMaskImage);
  const shape = elements.find(isMaskShape);

  return image && shape ? { image, shape } : null;
}

export interface ShapeMask {
  data: string;
  image: SVGElement;
  matrix: DOMMatrix;
  placement: string;
  rule: 'evenodd' | 'nonzero';
  shape: SVGGeometryElement;
}

export function captureMask(image: SVGElement, shape: SVGGeometryElement): null | ShapeMask {
  if (!canMaskImage(image) || !isMaskShape(shape)) return null;

  const matrix = matrixToCanvas(image).inverse().multiply(matrixToCanvas(shape));
  const { a, b, c, d, e, f } = matrix;

  if (![a, b, c, d, e, f].every(Number.isFinite) || a * d === b * c) return null;

  const rule = shape.style.fillRule || shape.closest('[fill-rule]')?.getAttribute('fill-rule');
  const placement = ['x', 'y', 'width', 'height', 'preserveAspectRatio']
    .map((attribute) => image.getAttribute(attribute))
    .join(' ');

  return { data: shapePath(shape), image, matrix, placement, rule: rule === 'nonzero' ? 'nonzero' : 'evenodd', shape };
}

// SVG image pixels can be letterboxed in their placement. Undo that mapping
// after taking the outline from its coordinate system into the image's.
export function pixelMask(mask: ShapeMask, width: number, height: number): Path2D {
  const { data, image, matrix } = mask;
  const number = (attr: string) => Number(image.getAttribute(attr));
  const w = number('width');
  const h = number('height');
  let x = number('x');
  let y = number('y');
  let sx = w / width;
  let sy = h / height;
  const aspect = isBitmapUse(image) ? 'none' : image.getAttribute('preserveAspectRatio') || 'xMidYMid meet';

  if (aspect !== 'none') {
    const ratio = aspect.includes('slice') ? Math.max(sx, sy) : Math.min(sx, sy);

    x += (w - width * ratio) * (aspect.includes('xMin') ? 0 : aspect.includes('xMax') ? 1 : 0.5);
    y += (h - height * ratio) * (aspect.includes('YMin') ? 0 : aspect.includes('YMax') ? 1 : 0.5);
    sx = ratio;
    sy = ratio;
  }

  const toPixels = new DOMMatrix().scale(1 / sx, 1 / sy).translate(-x, -y);
  const path = new Path2D();

  path.addPath(new Path2D(data), toPixels.multiply(matrix));

  return path;
}

export function hasVisiblePixel(canvas: HTMLCanvasElement) {
  const { height, width } = canvas;
  const context = canvas.getContext('2d')!;

  // Avoid a second full-size RGBA allocation just to check for an empty mask.
  for (let y = 0; y < height; y += 64) {
    const { data } = context.getImageData(0, y, width, Math.min(64, height - y));

    for (let i = 3; i < data.length; i += 4) if (data[i]) return true;
  }

  return false;
}
