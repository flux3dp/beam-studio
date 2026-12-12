import type { Raster } from './contours';

// The starter is sampled from independent silhouettes, using the same lightness
// conversion and contour path as a photograph. No network or fonts required.
export function valley(): Raster {
  const width = 240;
  const height = 160;
  const pixels = new Uint8Array(width * height);
  const trees = [
    [0.04, 0.84, 0.51],
    [0.16, 0.85, 0.36],
    [0.25, 0.84, 0.19],
    [0.72, 0.95, 0.27],
    [0.83, 0.89, 0.48],
    [0.95, 0.88, 0.62],
  ];

  for (let i = 0; i < pixels.length; i++) {
    const x = (i % width) / width;
    const y = Math.floor(i / width) / height;
    const pine = trees.some(([cx, base, size]) => {
      const t = (base - y) / size;
      const dx = Math.abs(x - cx) / size;

      return (
        t >= 0 &&
        t < 1 &&
        (dx < 0.018 || [0.11, 0.32, 0.52, 0.69].some((v) => t > v && dx < (0.53 + 0.52 * v - t) * 0.42))
      );
    });
    let value = Math.hypot(1.5 * (x - 0.67), y - 0.29) < 0.18 ? 185 : 250;

    if (y > 0.34 + 0.1 * Math.cos(11 * x) + 0.048 * Math.sin(22 * x) + 0.023 * Math.cos(56 * x)) value = 164;

    if (y > 0.49 + 0.106 * Math.sin(10 * x - 0.7) + 0.027 * Math.cos(17 * x)) value = 112;

    if (y > 0.68 - 0.108 * Math.cos(8 * x - 1.2)) value = 68;

    if (pine || y > 0.78 + 0.13 * Math.sin(5 * x - 1)) value = 13;

    pixels[i] = value;
  }

  return { height, pixels, width };
}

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
