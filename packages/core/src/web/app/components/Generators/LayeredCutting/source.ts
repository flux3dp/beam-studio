import type { Raster } from './contours';

export async function decode(blob: Blob): Promise<Raster> {
  if (!/^image\/(png|jpeg|webp)$/.test(blob.type) || blob.size > 12 * 1024 * 1024) throw new Error('format');

  const image = await createImageBitmap(blob);

  try {
    const scale = 240 / Math.max(image.width, image.height);
    const width = Math.round(image.width * scale);
    const height = Math.round(image.height * scale);

    if (Math.min(width, height) < 32 || image.width * image.height > 48000000) throw new Error('dimensions');

    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, width, height);

    const { data } = ctx.getImageData(0, 0, width, height);
    const pixels = new Uint8Array(width * height);

    for (let i = 0; i < pixels.length; i++) {
      pixels[i] = Math.round(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]);
    }

    return { adaptive: true, height, pixels, width };
  } finally {
    image.close();
  }
}
