import createStampWorker from './createStampWorker';
import { assertRasterSize, type Size, type StampRaster } from './raster';
import type { StampOptions } from './store/types';

export interface RasterSource {
  mm: Size;
  pixels: Size;
  rgba: Uint8ClampedArray;
}

export type Request = RasterSource | StampOptions;
export type Response = { error: 'failed' | 'limit' } | { raster: StampRaster };

export async function decodeSource(src: string, mm: Size): Promise<RasterSource> {
  const image = new Image();

  image.crossOrigin = 'anonymous';
  image.src = src;
  await image.decode();

  const pixels = { height: image.naturalHeight, width: image.naturalWidth };

  assertRasterSize(pixels);

  const surface = document.createElement('canvas');

  surface.width = pixels.width;
  surface.height = pixels.height;

  const ctx = surface.getContext('2d', { willReadFrequently: true })!;

  ctx.drawImage(image, 0, 0);

  const rgba = ctx.getImageData(0, 0, pixels.width, pixels.height).data;

  surface.width = 0;

  return { mm, pixels, rgba };
}

export function stampCanvas({ gray, pixels: { height, width } }: StampRaster): HTMLCanvasElement {
  const canvas = document.createElement('canvas');

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d')!;
  const frame = ctx.createImageData(width, height);

  for (let i = 0; i < gray.length; i++) {
    frame.data[4 * i] = frame.data[4 * i + 1] = frame.data[4 * i + 2] = gray[i];
    frame.data[4 * i + 3] = 255;
  }

  ctx.putImageData(frame, 0, 0);

  return canvas;
}

/** Keep one full-size source in one worker. Never queue intervening slider positions behind a slow render. */
export function startStampTask(source: RasterSource, publish: (options: StampOptions, reply: Response) => void) {
  const worker = createStampWorker();
  let running: null | StampOptions = null;
  let latest: null | StampOptions = null;
  let failed = false;

  const request = (options: StampOptions) => {
    latest = options;

    if (failed) {
      publish(options, { error: 'failed' });
    } else if (!running) {
      running = options;
      worker.postMessage(options);
    }
  };

  worker.onmessage = ({ data }: MessageEvent<Response>) => {
    const finished = running;

    running = null;

    if (finished && latest === finished) publish(finished, data);
    else if (latest) request(latest);
  };
  worker.onerror = worker.onmessageerror = () => {
    failed = true;

    if (latest) publish(latest, { error: 'failed' });
  };
  worker.postMessage(source, [source.rgba.buffer]);

  return { close: () => worker.terminate(), request };
}
