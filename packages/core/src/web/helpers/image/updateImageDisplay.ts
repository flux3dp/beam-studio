import NS from '@core/app/constants/namespaces';
import imageData from '@core/helpers/image-data';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import type { IImageDataResult } from '@core/interfaces/IImage';

const pending = new WeakMap<SVGImageElement, symbol>();

const updateImageDisplay = (
  elem: SVGImageElement,
  { rejectOnError = false, useNativeSize = false }: { rejectOnError?: boolean; useNativeSize?: boolean } = {},
): Promise<void> => {
  const imgUrl = elem.getAttribute('origImage');

  if (!imgUrl) {
    return Promise.resolve();
  }

  const layer = getObjectLayer(elem)?.elem;
  let isFullColor = false;

  if (layer) {
    isFullColor = layer.getAttribute('data-fullcolor') === '1';

    if (isFullColor) {
      elem.setAttribute('data-fullcolor', '1');
    } else {
      elem.removeAttribute('data-fullcolor');
    }
  } else {
    isFullColor = elem.getAttribute('data-fullcolor') === '1';
  }

  const request = Symbol();

  pending.set(elem, request);

  const displayingFullColor = elem.getAttribute('display-fullcolor') === '1';

  if (
    !rejectOnError &&
    elem.getAttributeNS(NS.XLINK, 'xlink:href') &&
    ((isFullColor && displayingFullColor) || (!isFullColor && !displayingFullColor))
  ) {
    return Promise.resolve();
  }

  const isShading = elem.getAttribute('data-shading') === 'true';
  // Independently shrinking the calibrated passes mixes adjacent tones back
  // together on reopen. Their registered pixel grid is part of the artwork.
  const calibrated = !isFullColor && isShading && elem.matches('[data-gradient-calibration="1"][data-pwm="1"]');
  const threshold = Number.parseInt(elem.getAttribute('data-threshold') || '128', 10);

  return new Promise<void>((resolve, reject) => {
    // A failed editor repaint keeps its last preview. File loads that need
    // guaranteed pixels still reject, including errors from the load callback.
    const failed = (error: unknown) => (rejectOnError ? reject(error) : resolve());
    const display = (result: Pick<IImageDataResult, 'pngBase64'>) => {
      if (pending.get(elem) !== request || imgUrl !== elem.getAttribute('origImage')) {
        if (rejectOnError) reject(new Error('Image changed while loading'));
        else resolve();

        return;
      }

      if (elem.hasAttribute('href')) elem.setAttribute('href', result.pngBase64);

      if (!elem.hasAttribute('href') || elem.hasAttribute('xlink:href')) {
        elem.setAttributeNS(NS.XLINK, 'xlink:href', result.pngBase64);
      }

      // using this image to avoid redundant update
      if (isFullColor) {
        elem.setAttribute('display-fullcolor', '1');
      } else {
        elem.removeAttribute('display-fullcolor');
      }

      resolve();
    };
    const loading = imageData(imgUrl, {
      grayscale: isFullColor
        ? undefined
        : {
            is_rgba: true,
            is_shading: isShading,
            is_svg: false,
            threshold,
          },
      ...(calibrated ? { isFullResolution: true } : {}),
      height: useNativeSize || calibrated ? undefined : Number.parseFloat(elem.getAttribute('height') ?? '0'),
      onComplete: display,
      onError: failed,
      onNativePng: rejectOnError && useNativeSize ? display : undefined,
      width: useNativeSize || calibrated ? undefined : Number.parseFloat(elem.getAttribute('width') ?? '0'),
    });

    // Grayscale decoding finishes in a load callback. Full-color decoding rejects the promise.
    loading.catch(failed);
  });
};

export default updateImageDisplay;
