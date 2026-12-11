import { CanvasElements } from '@core/app/constants/canvasElements';
import NS from '@core/app/constants/namespaces';
import layerManager from '@core/app/svgedit/layer/layerManager';
import findDefs from '@core/app/svgedit/utils/findDef';
import workareaManager from '@core/app/svgedit/workarea';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';

/** Long side of a row picture: twice the 56 px tile, so it stays crisp on a high-density screen */
export const THUMBNAIL_SIZE = 112;

const drawableSelector = CanvasElements.visibleElems.join(', ');

export interface CanvasThumbnailSource {
  height: number;
  /** nothing on the canvas is shown: the row shows a blank bed */
  isEmpty: boolean;
  /** empty when isEmpty */
  svg: string;
  width: number;
}

/**
 * The SVG text of one canvas as its row picture shows it: the user-shown layers of that canvas only
 * (locked and reference layers included), drawn in the shared bed, without the camera image, grid,
 * guides, selection or any other canvas. Reads the live layer groups without changing them, so a
 * picture never needs to select or show its canvas.
 */
export const buildCanvasThumbnailSource = (canvasId: string, size = THUMBNAIL_SIZE): CanvasThumbnailSource => {
  const { height: bedHeight, minY, width: bedWidth } = workareaManager;
  const scale = size / Math.max(bedWidth, bedHeight);
  const width = Math.max(1, Math.round(bedWidth * scale));
  const height = Math.max(1, Math.round(bedHeight * scale));
  const groups = layerManager
    .getCanvasLayers(canvasId)
    .filter((layer) => layer.isVisible())
    .map((layer) => layer.getGroup());

  if (!groups.some((group) => group.querySelector(drawableSelector))) return { height, isEmpty: true, svg: '', width };

  const parts = groups.map((group) => {
    if (!group.querySelector('use')) return group.outerHTML;

    // imported SVGs show a raster preview symbol whose blob url an isolated picture cannot load:
    // draw their vector symbol instead, as the file cover does
    const clone = group.cloneNode(true) as SVGGElement;

    clone.querySelectorAll('use').forEach((use) => SymbolMaker.switchImageSymbol(use, false));

    return clone.outerHTML;
  });
  const defs = findDefs()?.outerHTML ?? '';
  const svg = [
    `<svg xmlns="${NS.SVG}" xmlns:xlink="${NS.XLINK}" width="${width}" height="${height}"`,
    ` viewBox="0 ${minY} ${bedWidth} ${bedHeight}">`,
    defs,
    ...parts,
    '</svg>',
  ].join('');

  return { height, isEmpty: false, svg, width };
};

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Canvas thumbnail failed to load'));
    image.src = url;
  });

/**
 * Rasterize a canvas's picture into a PNG object URL (white bed, transparent never), or null when
 * the canvas shows nothing. The caller owns the URL and revokes it.
 */
export const renderCanvasThumbnail = async (canvasId: string): Promise<null | string> => {
  const source = buildCanvasThumbnailSource(canvasId);

  if (source.isEmpty) return null;

  const svgUrl = URL.createObjectURL(new Blob([source.svg], { type: 'image/svg+xml' }));

  try {
    const image = await loadImage(svgUrl);
    const canvas = document.createElement('canvas');

    canvas.width = source.width;
    canvas.height = source.height;

    const context = canvas.getContext('2d')!;

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, source.width, source.height);
    context.drawImage(image, 0, 0, source.width, source.height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

    if (!blob) throw new Error('Canvas thumbnail failed to encode');

    return URL.createObjectURL(blob);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
};
