import type { BitmapResult, Engine, Request } from './engine';

type Edit = Extract<Request, { type: 'bitmap' }>;

const maxPixels = 256 * 1024;

export function context(canvas: OffscreenCanvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) throw new Error('No 2D canvas');

  return ctx;
}

// Import only needs the display PNG. Keep the original encoded file intact and
// reuse a single canvas for scaling, grayscale and encoding.
export async function importGrayscale(engine: Engine, { height, source, width }: Extract<Request, { type: 'import' }>) {
  const ctx = context(new OffscreenCanvas(width, height));
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });

  try {
    ctx.drawImage(bitmap, 0, 0, width, height);
  } finally {
    bitmap.close();
  }

  const rows = Math.floor(maxPixels / width);

  for (let y = 0; y < height; y += rows) {
    const h = Math.min(rows, height - y);
    const pixels = width * h;
    const rgba = new Uint8ClampedArray(engine.memory.buffer, engine.rgbaInput(), pixels * 4);

    rgba.set(ctx.getImageData(0, y, width, h).data);

    if (engine.grayscalePixels(pixels, 1, 254) < 0) throw new RangeError('Invalid grayscale band');

    ctx.putImageData(new ImageData(rgba, width, h), 0, y);
  }

  return ctx.canvas.convertToBlob();
}

// Nonlinear tables need the original unpremultiplied values. Asking copyTo
// for a format conversion also rounds low-alpha colors, so read native bytes.
// A rotated or reflected frame stores a separate EXIF transform. Let the
// canvas handle orientation in that case.
export function rawFrame(bitmap: ImageBitmap) {
  if (typeof VideoFrame === 'undefined') return;

  const frame = new VideoFrame(bitmap, { timestamp: 0 });

  if (
    (frame.format === 'RGBA' || frame.format === 'BGRA') &&
    'rotation' in frame &&
    frame.rotation === 0 &&
    'flip' in frame &&
    frame.flip === false &&
    frame.codedWidth === bitmap.width &&
    frame.codedHeight === bitmap.height
  ) {
    return frame;
  }

  frame.close();
}

export async function editBitmap(engine: Engine, { display, operation, source }: Edit): Promise<BitmapResult> {
  const { buffer } = engine.memory;

  if (operation !== 'invert') {
    if (operation.length !== 256) throw new RangeError('Invalid color table');

    new Uint8Array(buffer, engine.colorTable(), 256).set(operation);
  }

  const invert = operation === 'invert';
  const bitmap = await createImageBitmap(source, {
    imageOrientation: 'from-image',
    premultiplyAlpha: invert ? 'default' : 'none',
  });
  const { height, width } = bitmap;
  let ctx: OffscreenCanvasRenderingContext2D;
  let frame: undefined | VideoFrame;

  try {
    if (width > 32768 || height > 32768 || width * height > 64 * 1024 * 1024) throw new RangeError('Image too large');

    ctx = context(new OffscreenCanvas(width, height));

    if (!invert) frame = rawFrame(bitmap);

    if (!frame) ctx.drawImage(bitmap, 0, 0);
  } finally {
    bitmap.close();
  }

  try {
    return await processBands(engine, ctx, frame, invert, display);
  } finally {
    frame?.close();
  }
}

async function processBands(
  engine: Engine,
  ctx: OffscreenCanvasRenderingContext2D,
  frame: undefined | VideoFrame,
  invert: boolean,
  display: Edit['display'],
) {
  const { height, width } = ctx.canvas;
  const { buffer } = engine.memory;
  const gray = display ? context(new OffscreenCanvas(width, height)) : null;
  const rows = Math.floor(maxPixels / width);
  let flags = 0;
  let isBlank = true;

  // Process rows in bands. ImageData can view the fixed WASM buffers
  // directly, so no full-resolution intermediate JS pixel arrays are needed.
  for (let y = 0; y < height; y += rows) {
    const h = Math.min(height - y, rows);
    const pixels = width * h;
    const rgba = new Uint8ClampedArray(buffer, engine.rgbaInput(), pixels * 4);

    if (frame) await frame.copyTo(rgba, { rect: { height: h, width, x: 0, y } });
    else rgba.set(ctx.getImageData(0, y, width, h).data);

    const coverage = engine.editPixels(pixels, Number(invert), Number(frame?.format === 'BGRA'));

    if (coverage < 0) throw new RangeError('Invalid bitmap band');

    // If only rounded source colors are available, use the existing
    // full-resolution decoder for curves on partially transparent images.
    if (!invert && !frame && coverage & 4) throw new Error('Unpremultiplied input unavailable');

    flags |= coverage;

    const band = new ImageData(rgba, width, h);

    ctx.putImageData(band, 0, y);

    if (gray && display) {
      // Match the color values obtained by reopening the edited original.
      // Only partial alpha (4) can change RGB during canvas premultiplication.
      if (coverage & 4) rgba.set(ctx.getImageData(0, y, width, h).data);

      const visible = engine.grayscalePixels(pixels, Number(display.shading), display.threshold);

      if (visible < 0) throw new RangeError('Invalid grayscale threshold');

      if (visible) isBlank = false;

      gray.putImageData(band, 0, y);
    }
  }

  const [original, preview] = await Promise.all([ctx.canvas.convertToBlob(), gray?.canvas.convertToBlob()]);

  // Source flags indicate visible pixels (1) and fully transparent pixels (2).
  return {
    display: preview ?? original,
    hasMixedAlpha: (flags & 3) === 3,
    isBlank: gray ? isBlank : !(flags & 1),
    original,
  };
}
