import NS from '@core/app/constants/namespaces';
import { href, isBitmap, originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { resolveLocalHref } from '@core/app/svgedit/utils/href';
import { embedImageBlobs } from '@core/helpers/image/embedImageBlobs';
import { loadPreviewImage } from '@core/helpers/image/previewImage';

// One raster shared by the 24 px row, compact fields and 32 px options, including high-density displays.
const SIZE = 80;

export interface Picture {
  monochrome: boolean;
  src: string;
}

// Fit the transformed bounds, including horizontal and vertical lines. Absolute translation
// drops out when centering the miniature on the local midpoint.
export const frame = (
  box: Pick<DOMRect, 'height' | 'width' | 'x' | 'y'>,
  matrix: Pick<DOMMatrix, 'a' | 'b' | 'c' | 'd'>,
  padding: number,
) => {
  const { height, width, x, y } = box;
  const w = Math.abs(matrix.a * width) + Math.abs(matrix.c * height);
  const h = Math.abs(matrix.b * width) + Math.abs(matrix.d * height);
  const scale = (SIZE - 2 * padding) / Math.max(w, h);

  if (!Number.isFinite(scale) || scale <= 0) return null;

  const cx = x + width / 2;
  const cy = y + height / 2;
  const a = matrix.a * scale;
  const b = matrix.b * scale;
  const c = matrix.c * scale;
  const d = matrix.d * scale;

  return [a, b, c, d, SIZE / 2 - a * cx - c * cy, SIZE / 2 - b * cx - d * cy];
};

const isLocal = (url: string) => url.startsWith('blob:') || url.startsWith('data:image/');

async function drawPhoto(element: SVGElement, box: DOMRect, context: CanvasRenderingContext2D) {
  const source = originalUrl(element);

  if (!isLocal(source)) return false;

  const photo = await loadPreviewImage(source);

  context.imageSmoothingQuality = 'high';

  const { naturalHeight: h, naturalWidth: w } = photo;
  const aspect = element.getAttribute('preserveAspectRatio')?.trim() || 'xMidYMid meet';

  // Bitmap instances are already stretched to their placement by the editor.
  if (element.localName !== 'image' || aspect === 'none' || !w || !h) {
    context.drawImage(photo, box.x, box.y, box.width, box.height);
  } else {
    const x = aspect.includes('xMin') ? 0 : aspect.includes('xMax') ? 1 : 0.5;
    const y = aspect.includes('YMin') ? 0 : aspect.includes('YMax') ? 1 : 0.5;
    const slice = aspect.endsWith('slice');
    const scale = (slice ? Math.max : Math.min)(box.width / w, box.height / h);

    if (slice) {
      const width = box.width / scale;
      const height = box.height / scale;

      context.drawImage(photo, x * (w - width), y * (h - height), width, height, box.x, box.y, box.width, box.height);
    } else {
      const width = w * scale;
      const height = h * scale;

      context.drawImage(photo, box.x + x * (box.width - width), box.y + y * (box.height - height), width, height);
    }
  }

  return true;
}

// Keep references inside this isolated image. Resolve only the symbols the row actually uses.
async function drawArtwork(element: SVGElement, matrix: DOMMatrix, context: CanvasRenderingContext2D) {
  const svg = document.createElementNS(NS.SVG, 'svg');
  const clone = element.cloneNode(true) as SVGElement;
  const defs = document.createElementNS(NS.SVG, 'defs');

  svg.setAttribute('width', String(SIZE));
  svg.setAttribute('height', String(SIZE));
  clone.removeAttribute('display');
  clone.setAttribute('transform', matrix.toString());
  svg.append(defs, clone);

  const references = [...svg.querySelectorAll('use, textPath')];

  for (const reference of references) {
    const target = resolveLocalHref(reference, element.ownerDocument);

    if (!target || svg.getElementById(target.id)) continue;

    if (target.getElementsByTagName('*').item(1500) || defs.childElementCount >= 64) return false;

    const copy = target.cloneNode(true) as SVGElement;

    defs.append(copy);
    references.push(...copy.querySelectorAll('use, textPath'));
  }

  for (const shape of svg.querySelectorAll<SVGElement>(dashShapes)) {
    if (shape.closest('clipPath,mask')) continue;

    // A hairline cutting path would disappear when reduced to the width of a list row.
    shape.style.vectorEffect = 'non-scaling-stroke';
    shape.style.strokeWidth = '3.5';
    shape.style.strokeLinejoin = 'round';
    shape.style.strokeLinecap = 'round';
    shape.style.strokeDasharray = 'none';

    if (shape === clone) {
      shape.style.stroke = 'currentColor';
      shape.style.fillOpacity = '0.24';
    }
  }

  const photos = [...svg.querySelectorAll('image')];

  for (const photo of photos) {
    photo.removeAttribute('origImage');

    if (!isLocal(href(photo))) return false;
  }

  await embedImageBlobs(photos);

  const markup = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));

  try {
    context.drawImage(await loadPreviewImage(url), 0, 0);

    return true;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderThumbnail(element: SVGElement): Promise<null | Picture> {
  // A large import remains selectable by its type icon without cloning an entire document.
  if (element.getElementsByTagName('*').item(1500)) return null;

  const graphics = element as SVGGraphicsElement;
  const box = graphics.getBBox();
  const transform = new DOMMatrix();
  const list = graphics.transform.baseVal;

  // consolidate() would replace the user's transforms and break later edits.
  for (let i = 0; i < list.numberOfItems; i++) transform.multiplySelf(list.getItem(i).matrix);

  const bitmap = isBitmap(element);
  const values = frame(box, transform, bitmap ? 0 : 10);

  if (!values) return null;

  const matrix = new DOMMatrix(values);
  const canvas = document.createElement('canvas');

  canvas.width = SIZE;
  canvas.height = SIZE;

  const context = canvas.getContext('2d');

  if (!context) return null;

  if (bitmap) {
    context.setTransform(matrix);

    if (!(await drawPhoto(element, box, context))) return null;
  } else if (!(await drawArtwork(element, matrix, context))) {
    return null;
  }

  const pixels = context.getImageData(0, 0, SIZE, SIZE).data;

  if (!pixels.some((channel, index) => index % 4 === 3 && channel > 0)) return null;

  const monochrome =
    element.matches(dashShapes + ',text') || (element.localName === 'g' && !element.querySelector('image,use'));

  return { monochrome, src: canvas.toDataURL() };
}
