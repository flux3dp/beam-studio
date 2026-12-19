import { Buffer } from 'buffer';

// A warp must start from the original pixels again after reopening a project.
// The editable image's regular BEAM source already contains the warped result.
export type RotarySources = Record<string, string>;

function readWarp(attr: string) {
  try {
    const data = JSON.parse(attr) as null | Record<string, unknown>;

    if (!data || typeof data.origImage !== 'string') return null;

    const { a, b, heightRatio, origImage, widthRatio } = data;

    if (![a, b, widthRatio ?? 1, heightRatio ?? 1].every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)) {
      return null;
    }

    return { a, b, heightRatio, origImage, widthRatio };
  } catch {
    return null;
  }
}

export async function collectRotarySources(): Promise<RotarySources> {
  const urls = new Set<string>();

  for (const image of document.querySelectorAll('#svgcontent image[data-trapezoid]')) {
    const origImage = readWarp(image.getAttribute('data-trapezoid')!)?.origImage;

    if (origImage?.startsWith('blob:')) urls.add(origImage);
  }

  const sources: RotarySources = {};

  // Freeze the URL list before yielding and bound memory to one file read at a time.
  for (const url of urls) {
    const response = await fetch(url);

    if (!response.ok) throw new Error('Could not read original rotary image');

    sources[url] = Buffer.from(await response.arrayBuffer()).toString('base64');
  }

  return sources;
}

export function restoreRotarySources(
  images: Map<SVGImageElement, string>,
  sources: RotarySources | undefined,
  created: string[],
) {
  const restored = new Map<SVGImageElement, string>();
  const urls = new Map<string, string>();

  for (const image of images.keys()) {
    const attr = image.getAttribute('data-trapezoid');

    if (!attr) continue;

    image.removeAttribute('data-trapezoid');

    const data = readWarp(attr);

    if (!data) continue;

    const { a, b, heightRatio, origImage, widthRatio } = data;
    let url = urls.get(origImage);

    if (!url) {
      // Never follow a file-provided URL. Only accept local image bytes.
      const bytes =
        origImage.startsWith('blob:') && sources && Object.hasOwn(sources, origImage) ? sources[origImage] : null;

      if (typeof bytes === 'string' && bytes.length) {
        url = URL.createObjectURL(new Blob([new Uint8Array(Buffer.from(bytes, 'base64'))]));
        created.push(url);
      } else if (/^data:(?:image\/(?:png|jpe?g|webp|bmp|gif)|application\/octet-stream);base64,/i.test(origImage)) {
        url = origImage;
      } else {
        continue;
      }

      urls.set(origImage, url);
    }

    restored.set(image, JSON.stringify({ a, b, heightRatio, origImage: url, widthRatio }));
  }

  return restored;
}
