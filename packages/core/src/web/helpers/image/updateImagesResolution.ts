import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { displaySizes, rememberDisplaySize } from '@core/app/svgedit/bitmapInstances/display';
import { BITMAP_USE, bitmapSource, isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { jobBitmapDisplays, referencedBitmapImages } from '@core/app/svgedit/bitmapInstances/scene';
import imageData from '@core/helpers/image-data';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { getAllLayers } from '@core/helpers/layer/layer-helper';
import type { IImageDataResult } from '@core/interfaces/IImage';

import updateImageDisplay from './updateImageDisplay';

/**
 * updateImagesResolution update all images resolution for exporting
 * @returns a function to revert the changes
 */
const updateImagesResolution = async (): Promise<() => void> => {
  const allLayers = getAllLayers();
  const placements = new Map<Element, Promise<string>>();
  const restoreDisplays: Array<() => void> = [];
  const rendered = new Map<Element, Map<string, Promise<string>>>();
  const fullSizeUses: Element[] = [];

  jobBitmapDisplays.clear();

  allLayers.forEach((layer) => {
    if (layer.getAttribute('display') === 'none') return;

    const layerModule = getData(layer, 'module');

    const dpi = getData(layer, 'dpi') || 'medium';
    const fullSize = !laserModules.has(layerModule!) || ['detailed', 'high', 'ultra'].includes(dpi);
    const images = Array.from(layer.querySelectorAll(fullSize ? `image, ${BITMAP_USE}` : BITMAP_USE));

    images.forEach((image) => {
      const size = fullSize ? undefined : displaySizes.get(image);

      // An original placement which has never been repainted retains its import display.
      if (!fullSize && !size) return;

      const source = bitmapSource(image);
      const origImage = source?.getAttribute('origImage');

      if (!origImage || !source) return;

      const isFullColor = image.getAttribute('data-fullcolor') === '1';
      const isShading = image.getAttribute('data-shading') === 'true';
      const threshold = Number.parseInt(image.getAttribute('data-threshold') || '128', 10);

      const key = JSON.stringify([size, isFullColor, isShading, threshold]);
      const versions = rendered.get(source) ?? new Map<string, Promise<string>>();

      rendered.set(source, versions);

      if (!versions.has(key)) {
        const display = new Promise<string>((resolve, reject) => {
          imageData(origImage, {
            grayscale: isFullColor
              ? undefined
              : {
                  is_rgba: true,
                  is_shading: isShading,
                  is_svg: false,
                  threshold,
                },
            ...size,
            isFullResolution: fullSize,
            onComplete: (result: IImageDataResult) => resolve(result.pngBase64),
            onError: reject,
          }).catch(reject);
        });

        versions.set(key, display);
      }

      if (fullSize && isBitmapUse(image)) fullSizeUses.push(image);

      placements.set(image, versions.get(key)!);
    });
  });

  // Publish only after every render succeeds. A late callback from a failed export cannot
  // repopulate a job cache or change an editor image after the caller has cleaned up.
  const displays = await Promise.all(placements.values());
  let index = 0;

  for (const image of placements.keys()) {
    const display = displays[index++];

    if (isBitmapUse(image)) {
      jobBitmapDisplays.set(image.id, display);
    } else {
      // Restore the actual preview, including its import resolution. Re-rendering
      // from the SVG frame can shrink it and can finish after a later edit.
      const modern = image.getAttribute('href');
      const legacy = image.getAttribute('xlink:href');

      if (modern !== null) image.setAttribute('href', display);

      if (legacy !== null || modern === null) image.setAttributeNS(NS.XLINK, 'xlink:href', display);

      restoreDisplays.push(() => {
        if (modern !== null && image.getAttribute('href') === display) image.setAttribute('href', modern);

        if (image.getAttribute('xlink:href') !== display) return;

        if (legacy !== null) image.setAttributeNS(NS.XLINK, 'xlink:href', legacy);
        else if (modern === null) image.removeAttributeNS(NS.XLINK, 'href');
      });
    }
  }

  return () => {
    jobBitmapDisplays.clear();
    fullSizeUses.forEach(rememberDisplaySize);
    restoreDisplays.forEach((restore) => restore());
  };
};

const updateAllImageResolution = () => {
  const content = document.getElementById('svgcontent');

  if (!content) return;

  content.querySelectorAll(BITMAP_USE).forEach((use) => displaySizes.delete(use));

  const images = [...content.querySelectorAll('image'), ...referencedBitmapImages(content)];

  images.forEach((image) => {
    updateImageDisplay(image as SVGImageElement, { useNativeSize: true });
  });
};

useGlobalPreferenceStore.subscribe((state) => state.image_downsampling, updateAllImageResolution);

export default updateImagesResolution;
