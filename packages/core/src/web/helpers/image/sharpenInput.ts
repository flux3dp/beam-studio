import exifr from 'exifr';

/**
 * The OpenCV upload decoder reads the stored pixels and drops EXIF when it returns a PNG.
 * Bake the browser's orientation into those pixels on cache miss, at the input's own resolution.
 */
export const sharpenInput = async (source: Blob): Promise<Blob> => {
  let orientation: number | undefined;

  try {
    orientation = await exifr.orientation(source);
  } catch {
    // Some supported bitmaps have no EXIF reader.
    return source;
  }

  if (!orientation || orientation < 2 || orientation > 8) return source;

  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  const canvas = document.createElement('canvas');

  try {
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const ctx = canvas.getContext('2d');

    if (!ctx) throw new Error('Could not create sharpening surface');

    ctx.drawImage(bitmap, 0, 0);
  } finally {
    bitmap.close();
  }

  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

  if (!png) throw new Error('Could not encode upright image');

  return png;
};
