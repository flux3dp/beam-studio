import grayscale from '@core/helpers/grayscale';

import type { BitmapRequest, BitmapResult } from './bitmap';
import { createField, normalize } from './utils/field';
import { checkSize, resample } from './utils/raster';

async function encode(canvas: OffscreenCanvas) {
  const blob = await canvas.convertToBlob({ type: 'image/png' });

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

self.onmessage = async ({ data: { box, image, points } }: MessageEvent<BitmapRequest>) => {
  try {
    const response = await fetch(image.source);

    if (!response.ok) throw new Error('Image load failed');
    const bitmap = await createImageBitmap(await response.blob());
    const { height, width } = bitmap;

    checkSize(width, height);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const source = ctx.getImageData(0, 0, width, height);
    const [tl, tr, bl] = image.corners;
    const fit = Math.min(image.width / width, image.height / height);
    const sx = image.aspect === 'none' ? 1 : width * fit / image.width;
    const sy = image.aspect === 'none' ? 1 : height * fit / image.height;
    const place = (u: number, v: number) => ({
      x: tl.x + (tr.x-tl.x)*u + (bl.x-tl.x)*v,
      y: tl.y + (tr.y-tl.y)*u + (bl.y-tl.y)*v,
    });
    const x = (1-sx)/2;
    const y = (1-sy)/2;
    const fitted = [place(x,y),place(x+sx,y),place(x,y+sy)];
    const [a,b,c] = fitted;
    const worldWidth = Math.hypot(b.x - a.x, b.y - a.y);
    const worldHeight = Math.hypot(c.x - a.x, c.y - a.y);

    // Beam imports explicitly stretch to the viewport. Older centered meet images
    // supply their fitted corners when the local image dimensions are known.
    const frame = fitted.map((p) => normalize(p, box));
    const density = Math.max(width / worldWidth, height / worldHeight);
    const output = resample(source, createField(points), frame, density, (fraction) => self.postMessage({ progress: Math.round(fraction * 85) }));

    canvas.width = output.pixels.width;
    canvas.height = output.pixels.height;
    const rgba = ctx.createImageData(canvas.width, canvas.height);

    rgba.data.set(output.pixels.data);
    ctx.putImageData(rgba, 0, 0);
    const original = await encode(canvas);
    let display = original;

    self.postMessage({ progress: 92 });
    if (!image.fullColor) {
      rgba.data.set(grayscale(rgba.data, { is_shading: image.shading, threshold: image.threshold }));
      ctx.putImageData(rgba, 0, 0);
      display = await encode(canvas);
    }
    const result: BitmapResult = { box: output.box, display, pixels: canvas.width * canvas.height, source: original };

    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
