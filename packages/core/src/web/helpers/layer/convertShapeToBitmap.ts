/**
 * Convert shape to bitmap for printing
 * using for single-color printing layer only
 */
import { printingModules, UVModules } from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';
import { BITMAP_USE } from '@core/app/svgedit/bitmapInstances/model';
import layerManager from '@core/app/svgedit/layer/layerManager';
import updateImageDisplay from '@core/helpers/image/updateImageDisplay';

import { getData, getLayerDpmm } from './layer-config-helper';
import layerToImage from './layerToImage';

/** Rasterize vector content while leaving the layer's existing bitmap placements independent. */
const convertShapeToBitmap = async (): Promise<() => void> => {
  const allLayers = layerManager.getAllLayers().map((layer) => layer.getGroup());
  const newImages: Array<{ image: SVGImageElement; url: string }> = [];
  const elementsToKeep: Array<{ elem: Element; nextSibling: Node | null; parentNode: Node }> = [];
  const selector = ['g', 'image', BITMAP_USE, 'title', 'filter', 'clipPath', 'clipPath > *']
    .map((tagName) => `:not(${tagName})`)
    .join('');
  const convertLayer = async (layer: SVGGElement) => {
    const module = getData(layer, 'module')!;

    if (getData(layer, 'fullcolor') || !(printingModules.has(module) || UVModules.has(module))) return;

    const { bbox, rgbBlob: blob } = await layerToImage(layer, { dpmm: getLayerDpmm(layer), shapesOnly: true });

    // Restore rightmost siblings first so the original insertion points are present.
    for (const elem of Array.from(layer.querySelectorAll(`*${selector}`)).reverse()) {
      elementsToKeep.push({ elem, nextSibling: elem.nextSibling, parentNode: elem.parentNode! });
      elem.remove();
    }

    if (!blob || bbox.width === 0 || bbox.height === 0) return;

    const image = document.createElementNS(NS.SVG, 'image');
    const url = URL.createObjectURL(blob);

    newImages.push({ image, url });
    image.setAttribute('x', bbox.x.toString());
    image.setAttribute('y', bbox.y.toString());
    image.setAttribute('width', bbox.width.toString());
    image.setAttribute('height', bbox.height.toString());
    image.setAttribute('id', 'temp-image');
    image.setAttribute('style', 'pointer-events:inherit');
    image.setAttribute('preserveAspectRatio', 'none');
    image.setAttribute('origImage', url);
    image.setAttribute('data-threshold', '128');
    image.setAttribute('data-shading', 'false');
    layer.appendChild(image);
    await updateImageDisplay(image, { rejectOnError: true });
  };
  const revert = () => {
    for (const { image, url } of newImages.splice(0)) {
      image.remove();
      URL.revokeObjectURL(url);
    }

    for (const { elem, nextSibling, parentNode } of elementsToKeep.splice(0)) {
      parentNode.insertBefore(elem, nextSibling);
    }
  };

  // Wait for every layer before rolling back. A late raster must never change the restored editor.
  const results = await Promise.allSettled(allLayers.map(convertLayer));
  const failure = results.find((result) => result.status === 'rejected');

  if (failure) {
    revert();
    throw failure.reason;
  }

  return revert;
};

export default convertShapeToBitmap;
