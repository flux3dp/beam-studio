import { PX_TO_MM_RATIO } from '../../constants';
import type { StampShape } from '../../types';

export interface StampSurface {
  flipHorizontal: boolean;
  shape: StampShape;
  sizeRatio: number;
}

export function dimensions({ bounds }: StampShape, sizeRatio: number) {
  const mmPerUnit = sizeRatio / PX_TO_MM_RATIO;

  return { height: bounds.height * mmPerUnit, mmPerUnit, width: bounds.width * mmPerUnit };
}

/** The ink touches the unengraved rubber. Paper reverses the actual die one more time. */
export function paintSurface(
  canvas: HTMLCanvasElement,
  { flipHorizontal, shape }: StampSurface,
  side: 'die' | 'paper',
) {
  const { bounds, cut, engrave } = shape;
  const mirror = side === 'die' ? flipHorizontal : !flipHorizontal;
  const scale = 1024 / Math.max(bounds.width, bounds.height);

  canvas.width = Math.max(1, Math.round(bounds.width * scale));
  canvas.height = Math.max(1, Math.round(bounds.height * scale));

  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.scale(((mirror ? -1 : 1) * canvas.width) / bounds.width, canvas.height / bounds.height);
  ctx.translate(mirror ? -bounds.right : -bounds.left, -bounds.top);
  ctx.fill(new Path2D(cut.pathData));
  ctx.globalCompositeOperation = 'destination-out';
  // Each compound has its own winding. Erase them separately to retain counters and overlapping details.
  for (const item of engrave) ctx.fill(new Path2D(item.pathData));
  ctx.restore();
  ctx.globalCompositeOperation = 'source-in';

  if (side === 'paper') {
    ctx.fillStyle = '#ab2820';
  } else {
    const light = ctx.createLinearGradient(0, 0, canvas.width * 0.45, canvas.height);

    light.addColorStop(0, '#f3a597');
    light.addColorStop(0.5, '#df766d');
    light.addColorStop(1, '#c14a47');
    ctx.fillStyle = light;
  }

  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
}

/** Fixed grain keeps the same imperfections when changing views or editing text. */
export function addInkGrain(canvas: HTMLCanvasElement) {
  const { height, width } = canvas;
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.getImageData(0, 0, width, height);
  let seed = 77;

  for (let i = 3; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

    const n = seed / 0x100000000;

    pixels.data[i] *= n < 0.032 ? 0.18 : 0.74 + n * 0.26;
  }
  ctx.putImageData(pixels, 0, 0);
}
