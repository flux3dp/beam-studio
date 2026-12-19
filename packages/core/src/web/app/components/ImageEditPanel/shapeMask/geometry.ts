import { isBitmap, isBitmapUse, originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { isNounProjectElement } from '@core/app/svgedit/utils/nounProject';
import { isBitmapProcessing } from '@core/helpers/image/bitmapProcessing';

const blocked =
  'defs, symbol, mask, clipPath, .lock, [data-lock="true"], [display="none"], [visibility="hidden"], [visibility="collapse"], [data-textpath-g], [data-stl], [data-stl-photo], [data-group-ids], [data-imageborder]';

function editable(element: SVGElement) {
  const parent = element.parentElement;

  if (!parent || !element.isConnected || element.closest(blocked) || isNounProjectElement(element)) return false;

  if (!parent.matches('g[data-tempgroup="true"]') && !(parent.matches('g.layer') && isLayerOnCanvas(parent))) {
    return false;
  }

  // A mask uses raw geometry. It cannot reproduce a clipping or masking
  // operation applied to the artwork by an enclosing SVG group.
  for (
    let node: Element | null = element;
    node instanceof SVGElement && node.id !== 'svgcontent';
    node = node.parentElement
  ) {
    const styles = node.classList.length && !node.matches('g.layer') ? getComputedStyle(node) : node.style;
    const { clipPath, display, visibility } = styles;

    if (display === 'none' || visibility === 'hidden' || visibility === 'collapse') return false;

    const clip = (clipPath || node.getAttribute('clip-path'))?.replaceAll('"', '');
    const appliedMask = styles.maskImage || node.style.mask || node.getAttribute('mask');

    if (clip && clip !== 'none' && !(node.matches('g.layer') && clip === 'url(#scene_mask)')) return false;

    if (appliedMask && appliedMask !== 'none') return false;
  }

  return true;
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

function closedMaskPath(element: SVGElement) {
  if (!element.matches('path,rect,circle,ellipse,polygon') || !editable(element)) return '';

  const style = element.classList.length ? getComputedStyle(element) : undefined;
  const data = shapePath(element, style).trim();

  // Do not silently close an open contour in a compound path.
  return data && data.split(/(?=[mM])/).every((contour) => /[zZ]\s*$/.test(contour)) ? data : '';
}

export function isMaskShape(element: SVGElement): element is SVGGeometryElement {
  return Boolean(closedMaskPath(element));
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

// Check local artwork rules only when a specific mask is selected. The
// computed value alone can't distinguish an explicit nonzero from the SVG default.
function hasWindingRule(node: SVGElement) {
  const styles = node.closest('#svgcontent')?.querySelectorAll('style');

  if (!styles) return false;

  for (const style of styles) {
    if (!style.textContent?.includes('fill-rule')) continue;

    for (const rule of Array.from(style.sheet?.cssRules || [])) {
      if (rule instanceof CSSStyleRule && rule.style.fillRule && node.matches(rule.selectorText)) return true;
    }
  }

  return false;
}

function imagePlacement(image: SVGElement) {
  if (
    image.localName === 'image' &&
    (image.classList.length || /(?:^|;)\s*(?:width|height|x|y)\s*:/i.test(image.getAttribute('style') || ''))
  ) {
    const bounds = (image as SVGImageElement).getBBox?.();

    if (bounds) return bounds;
  }

  return {
    height: Number(image.getAttribute('height')),
    width: Number(image.getAttribute('width')),
    x: Number(image.getAttribute('x')),
    y: Number(image.getAttribute('y')),
  };
}

export function captureMask(image: SVGElement, shape: SVGGeometryElement): null | ShapeMask {
  if (!canMaskImage(image)) return null;

  const data = closedMaskPath(shape);

  if (!data) return null;

  // Capture the browser's CSS and SVG mapping only for the chosen pair.
  // The shared viewport cancels, leaving shape coordinates in image space.
  const imageMap = (image as SVGGraphicsElement).getCTM?.();
  const shapeMap = shape.getCTM?.();
  const matrix =
    imageMap && shapeMap
      ? DOMMatrix.fromMatrix(imageMap).inverse().multiply(shapeMap)
      : matrixToCanvas(image).inverse().multiply(matrixToCanvas(shape));
  const { a, b, c, d, e, f } = matrix;

  if (![a, b, c, d, e, f].every(Number.isFinite) || a * d === b * c) return null;

  // Only explicit rules override the editor's even-odd default. The
  // browser's computed style would return nonzero even for an unset rule.
  let rule: null | string = null;

  for (let node: Element | null = shape; node instanceof SVGElement; node = node.parentElement) {
    rule = node.style.fillRule || node.getAttribute('fill-rule');

    if (node.classList.length && !node.matches('g.layer') && hasWindingRule(node)) {
      rule = getComputedStyle(node).fillRule;
    }

    if (rule === 'evenodd' || rule === 'nonzero') break;
  }

  const { height, width, x, y } = imagePlacement(image);
  const placement = [x, y, width, height, image.getAttribute('preserveAspectRatio')].join(' ');

  return { data, image, matrix, placement, rule: rule === 'nonzero' ? 'nonzero' : 'evenodd', shape };
}

// SVG image pixels can be letterboxed in their placement. Undo that mapping
// after taking the outline from its coordinate system into the image's.
function pixelPlacement(image: SVGElement, width: number, height: number) {
  const { height: h, width: w, x, y } = imagePlacement(image);
  let dx = 0;
  let dy = 0;
  let sx = w / width;
  let sy = h / height;
  const aspect = isBitmapUse(image) ? 'none' : image.getAttribute('preserveAspectRatio') || 'xMidYMid meet';

  if (!/^none(?:\s|$)/.test(aspect.trim())) {
    const ratio = aspect.includes('slice') ? Math.max(sx, sy) : Math.min(sx, sy);

    dx = (w - width * ratio) * (aspect.includes('xMin') ? 0 : aspect.includes('xMax') ? 1 : 0.5);
    dy = (h - height * ratio) * (aspect.includes('YMin') ? 0 : aspect.includes('YMax') ? 1 : 0.5);
    sx = ratio;
    sy = ratio;
  }

  return { dx, dy, h, sx, sy, w, x: x + dx, y: y + dy };
}

export function pixelMask(mask: ShapeMask, width: number, height: number): Path2D {
  const { data, image, matrix } = mask;
  const { sx, sy, x, y } = pixelPlacement(image, width, height);
  const toPixels = new DOMMatrix().scale(1 / sx, 1 / sy).translate(-x, -y);
  const path = new Path2D();

  path.addPath(new Path2D(data), toPixels.multiply(matrix));

  return path;
}

export function hasVisiblePixel(canvas: HTMLCanvasElement, image: SVGElement) {
  const { height, width } = canvas;
  const context = canvas.getContext('2d')!;
  // With "slice", some decoded pixels fall outside the SVG image viewport.
  const { dx, dy, h, sx, sy, w } = pixelPlacement(image, width, height);
  const left = Math.max(0, Math.floor(-dx / sx));
  const top = Math.max(0, Math.floor(-dy / sy));
  const right = Math.min(width, Math.ceil((w - dx) / sx));
  const bottom = Math.min(height, Math.ceil((h - dy) / sy));

  // Avoid a second full-size RGBA allocation just to check for an empty mask.
  for (let y = top; y < bottom; y += 64) {
    const { data } = context.getImageData(left, y, right - left, Math.min(64, bottom - y));

    for (let i = 3; i < data.length; i += 4) if (data[i]) return true;
  }

  return false;
}
