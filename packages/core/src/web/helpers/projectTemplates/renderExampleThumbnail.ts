import NS from '@core/app/constants/namespaces';

/**
 * Raised whenever the drawing below changes, so pictures cached by an older renderer are drawn
 * again instead of staying as they were
 */
export const THUMBNAIL_RENDER_VERSION = 1;

/** Longest side of the first pass, which only finds where the design sits on the work area */
const SCAN_SIZE = 1024;

/** Longest side of each stored picture: the 56 px card frame at 2x, and the detail preview */
export const thumbnailSizes = { card: 112, detail: 640 } as const;

export type ThumbnailSize = keyof typeof thumbnailSizes;
export type ThumbnailImages = Record<ThumbnailSize, Blob>;

export interface Box {
  height: number;
  width: number;
  x: number;
  y: number;
}

const parseViewBox = (value: null | string): Box | null => {
  const numbers = (value ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);

  if (numbers.length !== 4 || !numbers.every(Number.isFinite)) return null;

  const [x, y, width, height] = numbers;

  return width > 0 && height > 0 ? { height, width, x, y } : null;
};

const getHref = (elem: Element): null | string => elem.getAttribute('xlink:href') ?? elem.getAttribute('href');

const setHref = (elem: Element, value: string): void =>
  elem.setAttribute(elem.hasAttribute('xlink:href') ? 'xlink:href' : 'href', value);

/**
 * Parses an example scene (.bvg) into a document an `<img>` can draw on its own, away from the
 * editor: scripts and foreign content go, `use` elements point back at their vector symbols
 * instead of the `_image` previews (whose blob urls died with the session that saved them),
 * references to the editor's own filters and masks are dropped, and every stroke is drawn as a
 * hairline like on the canvas. null for anything that is not an svg drawing with a size.
 */
export const prepareExampleSvg = (text: string): null | { doc: XMLDocument; viewBox: Box } => {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;

  // a browser reports broken markup as a <parsererror> element, at the root or inside it
  if (root.localName !== 'svg' || root.namespaceURI !== NS.SVG || doc.getElementsByTagName('parsererror').length > 0) {
    return null;
  }

  const viewBox =
    parseViewBox(root.getAttribute('viewBox')) ??
    parseViewBox(`0 0 ${root.getAttribute('width')} ${root.getAttribute('height')}`);

  if (!viewBox) return null;

  doc.querySelectorAll('script, foreignObject').forEach((elem) => elem.remove());

  const byId = new Map<string, Element>();

  doc.querySelectorAll('[id]').forEach((elem) => {
    const id = elem.getAttribute('id')!;

    if (!byId.has(id)) byId.set(id, elem);
  });

  doc.querySelectorAll('use').forEach((use) => {
    const href = getHref(use);
    const origin = href?.startsWith('#') ? byId.get(href.slice(1))?.getAttribute('data-origin-symbol') : null;

    if (origin && byId.has(origin)) setHref(use, `#${origin}`);
  });

  // `url(#filter#333333)` and `url(#scene_mask)` live in the editor, not in the file
  ['clip-path', 'filter', 'mask'].forEach((attribute) => {
    doc.querySelectorAll(`[${attribute}]`).forEach((elem) => {
      const id = /^url\(\s*['"]?#([^'")]+)['"]?\s*\)$/.exec(elem.getAttribute(attribute)!.trim())?.[1];

      if (id && !byId.has(id)) elem.removeAttribute(attribute);
    });
  });

  // a text saved with only its PostScript name: `Arial-BoldMT` is drawn in Arial, not the default serif
  doc.querySelectorAll('text').forEach((textElem) => {
    const postscript = textElem.getAttribute('font-postscript');

    if (postscript && !textElem.getAttribute('font-family')) {
      textElem.setAttribute('font-family', `'${postscript.split('-')[0]}', sans-serif`);
    }
  });

  const style = doc.createElementNS(NS.SVG, 'style');

  style.textContent = '* { vector-effect: non-scaling-stroke; }';
  root.insertBefore(style, root.firstChild);
  root.removeAttribute('x');
  root.removeAttribute('y');

  return { doc, viewBox };
};

/** The smallest box around every pixel that is not fully transparent, in pixels; null when none is */
export const findOpaqueBounds = ({ data, height, width }: Pick<ImageData, 'data' | 'height' | 'width'>): Box | null => {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width * 4;

    for (let x = 0; x < width; x += 1) {
      if (data[row + x * 4 + 3] > 0) {
        if (x < minX) minX = x;

        if (x > maxX) maxX = x;

        if (y < minY) minY = y;

        maxY = y;
      }
    }
  }

  return maxX < 0 ? null : { height: maxY - minY + 1, width: maxX - minX + 1, x: minX, y: minY };
};

/** Pixel size of `box` scaled so that its longest side is `size` */
export const fitSize = (box: Pick<Box, 'height' | 'width'>, size: number): [number, number] => {
  const scale = size / Math.max(box.width, box.height);

  return [Math.max(1, Math.round(box.width * scale)), Math.max(1, Math.round(box.height * scale))];
};

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The example could not be drawn'));
    img.src = src;
  });

/** Draws `box` (user units) of the prepared drawing onto a new canvas of width × height pixels */
const rasterize = async (
  doc: XMLDocument,
  box: Box,
  width: number,
  height: number,
): Promise<{ canvas: HTMLCanvasElement; context: CanvasRenderingContext2D }> => {
  const root = doc.documentElement;

  root.setAttribute('viewBox', `${box.x} ${box.y} ${box.width} ${box.height}`);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  root.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  // an image is a document of its own: nothing in it runs, and nothing in it reaches the editor
  const markup = new XMLSerializer().serializeToString(doc);
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`);
  const canvas = document.createElement('canvas');

  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d', { willReadFrequently: true });

  if (!context) throw new Error('No 2D canvas');

  context.drawImage(img, 0, 0, width, height);

  return { canvas, context };
};

const toPng = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The preview could not be encoded'))),
      'image/png',
    ),
  );

/**
 * Pictures of an example scene for the catalog, drawn without opening it: a first pass over the
 * whole work area finds the design, then the design alone, with a margin, is drawn at each size.
 * Every size is drawn from the vectors, so a hairline stays one pixel thin in both.
 */
export const renderExampleThumbnail = async (text: string): Promise<ThumbnailImages> => {
  const prepared = prepareExampleSvg(text);

  if (!prepared) throw new Error('Not an svg drawing');

  const { doc, viewBox } = prepared;
  const [scanWidth, scanHeight] = fitSize(viewBox, SCAN_SIZE);
  const { context } = await rasterize(doc, viewBox, scanWidth, scanHeight);
  const pixels = findOpaqueBounds(context.getImageData(0, 0, scanWidth, scanHeight));

  if (!pixels) throw new Error('The example draws nothing');

  // user units per scan pixel, and the margins `meet` leaves when the rounded size is not exact
  const unit = Math.max(viewBox.width / scanWidth, viewBox.height / scanHeight);
  const offsetX = (scanWidth - viewBox.width / unit) / 2;
  const offsetY = (scanHeight - viewBox.height / unit) / 2;
  const content = {
    height: pixels.height * unit,
    width: pixels.width * unit,
    x: viewBox.x + (pixels.x - offsetX) * unit,
    y: viewBox.y + (pixels.y - offsetY) * unit,
  };
  // a margin like a sheet around the design, and one scan pixel for what the scan rounded away
  const pad = Math.max(content.width, content.height) * 0.06 + unit;
  const crop = {
    height: content.height + pad * 2,
    width: content.width + pad * 2,
    x: content.x - pad,
    y: content.y - pad,
  };
  const images: Partial<ThumbnailImages> = {};

  for (const size of Object.keys(thumbnailSizes) as ThumbnailSize[]) {
    const [width, height] = fitSize(crop, thumbnailSizes[size]);
    const { canvas } = await rasterize(doc, crop, width, height);

    images[size] = await toPng(canvas);
  }

  return images as ThumbnailImages;
};
