import { crc32 } from '@core/helpers/fcode/crc32';

import { context, grayscalePng, rawFrame } from './bitmap';
import type { Engine, Request } from './engine';

function chunk(type: string, data: Uint8Array) {
  const bytes = new Uint8Array(12 + data.length);
  const view = new DataView(bytes.buffer);

  view.setUint32(0, data.length);
  bytes.set(new TextEncoder().encode(type), 4);
  bytes.set(data, 8);
  view.setUint32(8 + data.length, crc32(bytes.subarray(4, -4)));

  return bytes;
}

// A canvas round trip discards RGB at alpha zero and rounds partial-alpha
// channels. Keep the original PNG lossless, including pixels a later edit
// may use to sharpen adjacent strokes. Bound uncompressed scanline storage.
async function encodeRgba(rgba: Uint8ClampedArray, width: number, height: number) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);

  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6], 8); // 8 bits, truecolor with alpha

  const stride = width * 4;
  const rows = Math.floor(262144 / width);
  let y = 0;
  const scanlines = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      if (y === height) {
        controller.close();

        return;
      }

      const count = Math.min(height - y, rows);
      const bytes = new Uint8Array((stride + 1) * count);

      for (let i = 0; i < count; i++, y++) {
        // The first byte of each scanline selects PNG filter 0.
        bytes.set(rgba.subarray(y * stride, (y + 1) * stride), i * (stride + 1) + 1);
      }

      controller.enqueue(bytes);
    },
  });
  const compressed = scanlines.pipeThrough(new CompressionStream('deflate'));
  const chunks = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', header)];
  const reader = compressed.getReader();

  while (true) {
    const { done, value } = await reader.read();

    if (done) break;

    chunks.push(chunk('IDAT', value));
  }

  chunks.push(chunk('IEND', new Uint8Array()));

  return new Blob(chunks, { type: 'image/png' });
}

export async function sharpen(
  engine: Engine,
  { display, radius, sharpness, source }: Extract<Request, { type: 'sharpen' }>,
) {
  if (!Number.isInteger(radius)) throw new RangeError('Invalid sharpening radius');

  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image', premultiplyAlpha: 'none' });
  const { height, width } = bitmap;
  let ctx: OffscreenCanvasRenderingContext2D | undefined;
  let bgra = false;
  let rgba: Uint8ClampedArray<ArrayBuffer>;

  try {
    const ptr = engine.sharpenInput(width, height, radius);

    if (!ptr) throw new RangeError('Invalid sharpening dimensions');

    rgba = new Uint8ClampedArray(engine.memory.buffer, ptr, width * height * 4);

    const frame = rawFrame(bitmap);

    if (frame) {
      try {
        bgra = frame.format === 'BGRA';
        await frame.copyTo(rgba);
      } finally {
        frame.close();
      }
    } else {
      // Browser decoding applies EXIF rotation/reflection just as it does for the editor preview.
      ctx = context(new OffscreenCanvas(width, height));
      ctx.drawImage(bitmap, 0, 0);
      rgba.set(ctx.getImageData(0, 0, width, height).data);
    }
  } finally {
    bitmap.close();
  }

  const transparent = engine.sharpen(sharpness, Number(bgra));

  if (transparent < 0) throw new RangeError('Invalid sharpening settings');

  // A transparent original needs the raw bytes even at zero alpha. The display
  // uses the canvas-rounded channels, just like reopening that PNG in the editor.
  const raw = transparent && typeof CompressionStream !== 'undefined' ? encodeRgba(rgba, width, height) : null;

  if (raw && display === undefined) return raw;

  if (transparent && display) ctx = context(new OffscreenCanvas(width, height), false);
  else ctx ??= context(new OffscreenCanvas(width, height));

  ctx.putImageData(new ImageData(rgba, width, height), 0, 0);

  const original = raw ?? ctx.canvas.convertToBlob();

  if (display === undefined) return original;

  try {
    const preview = display ? grayscalePng(engine, ctx, display) : raw ? ctx.canvas.convertToBlob() : original;
    const [color, rendered] = await Promise.all([original, preview]);

    return { display: rendered, original: color };
  } catch {
    // A display-only failure should not repeat sharpening on the compatibility service.
    return original;
  }
}
