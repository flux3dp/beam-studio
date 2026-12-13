import { href, setHref } from '@core/app/svgedit/bitmapInstances/model';

import { blobUrlToDataUrl } from './originalColors';

/** An SVG displayed through <img> cannot load nested blob URLs. Only pass detached copies. */
export const embedImageBlobs = async (images: SVGImageElement[]): Promise<void> => {
  const embedded = new Map<string, Promise<string>>();

  await Promise.all(
    images.map(async (image) => {
      const url = href(image);

      if (!url.startsWith('blob:')) return;

      const data = embedded.get(url) ?? blobUrlToDataUrl(url);

      embedded.set(url, data);
      setHref(image, await data);
    }),
  );
};
