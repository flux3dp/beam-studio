import { Vector3 } from 'three';

import type { Model } from '@core/app/components/common/StampPreview/model';
import { tintSurface } from '@core/app/components/common/StampPreview/surface';

/** A new snapshot handle is published after each Konva commit. Read the cache only in a simulated view. */
export interface BitmapFace {
  flipHorizontal: boolean;
  read: () => HTMLCanvasElement;
}

interface Size {
  height: number;
  width: number;
}

export function physicalSize(image: SVGImageElement): null | Size {
  const documentMatrix = image.closest?.<SVGSVGElement>('#svgcontent')?.getCTM();
  const objectMatrix = image.getCTM?.();
  const relative = documentMatrix && objectMatrix && documentMatrix.inverse().multiply(objectMatrix);
  // Local edge lengths in document space. A rotated rectangle must not grow to its axis-aligned bounding box.
  const width =
    Number.parseFloat(image.getAttribute('width') ?? '') * (relative ? Math.hypot(relative.a, relative.b) : 1);
  const height =
    Number.parseFloat(image.getAttribute('height') ?? '') * (relative ? Math.hypot(relative.c, relative.d) : 1);

  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) return null;

  return { height: height / 10, width: width / 10 };
}

export interface BitmapStamp {
  face: BitmapFace;
  mm: Size;
  pixels: Size;
}

/** Convert post-filter grayscale to remaining material. Konva composites the stamp image over white. */
export function materialMask(data: Uint8ClampedArray) {
  for (let i = 0; i < data.length; i += 4) {
    data[i + 3] = 255 - ((255 - data[i]) * data[i + 3]) / 255;
  }
}

export function paintBitmap(canvas: HTMLCanvasElement, { face, mm, pixels }: BitmapStamp, side: 'die' | 'paper') {
  const scale = 1024 / Math.max(mm.width, mm.height);

  canvas.width = Math.max(1, Math.round(mm.width * scale));
  canvas.height = Math.max(1, Math.round(mm.height * scale));

  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  ctx.save();

  // The cache holds the filtered local image before the node transform. Match the stage's export rectangle.
  if (face.flipHorizontal === (side === 'die')) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }

  ctx.drawImage(face.read(), 0, 0, pixels.width, pixels.height, 0, 0, canvas.width, canvas.height);
  ctx.restore();

  const mask = ctx.getImageData(0, 0, canvas.width, canvas.height);

  materialMask(mask.data);
  ctx.putImageData(mask, 0, 0);
  tintSurface(canvas, side);
}

export function bitmapModel(stamp: BitmapStamp): Model {
  const { height, width } = stamp.mm;
  const x = width / 2;
  const y = height / 2;
  const surface = document.createElement('canvas');

  paintBitmap(surface, stamp, 'die');

  return {
    height,
    outline: [new Vector3(-x, -y), new Vector3(x, -y), new Vector3(x, y), new Vector3(-x, y)],
    surface,
    width,
  };
}
