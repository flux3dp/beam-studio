import { tintSurface } from '@core/app/components/common/StampPreview/surface';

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
  resolution = 1024,
) {
  const { bounds, cut, engrave } = shape;
  const mirror = side === 'die' ? flipHorizontal : !flipHorizontal;
  const scale = resolution / Math.max(bounds.width, bounds.height);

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
  tintSurface(canvas, side);
}
