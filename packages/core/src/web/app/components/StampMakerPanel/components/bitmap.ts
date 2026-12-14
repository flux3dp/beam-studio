import { Vector3 } from 'three';

import type { Model } from '@core/app/components/common/StampPreview/model';
import { tintSurface } from '@core/app/components/common/StampPreview/surface';

import { sampleContact } from './contact';
import { createRelief } from './relief';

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
  canvas: HTMLCanvasElement;
  contact: Uint8ClampedArray;
  mm: Size;
  pixels: Size;
}

/** Mirror the physical contact mask once. A descending shoulder transfers no ink. */
export function paintBitmap(canvas: HTMLCanvasElement, bitmap: BitmapStamp) {
  const { mm } = bitmap;
  const scale = 1280 / Math.max(mm.width, mm.height);
  const width = Math.max(1, Math.round(mm.width * scale));
  const height = Math.max(1, Math.round(mm.height * scale));

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const mask = ctx.createImageData(width, height);
  const coverage = sampleContact(bitmap, width, height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      mask.data[4 * (y * width + width - 1 - x) + 3] = coverage[y * width + x];
    }
  }

  ctx.putImageData(mask, 0, 0);
  tintSurface(canvas, 'paper');
}

export function bitmapModel({ canvas, mm, pixels }: BitmapStamp): Model {
  const { height, width } = mm;
  const x = width / 2;
  const y = height / 2;
  const surface = document.createElement('canvas');

  return {
    drawRelief: createRelief(surface, canvas, mm, pixels),
    height,
    outline: [new Vector3(-x, -y), new Vector3(x, -y), new Vector3(x, y), new Vector3(-x, y)],
    surface,
    width,
  };
}

/** Full-resolution paper view. Preserve coverage, including partial ink on a grayscale die. */
export function paintProof(canvas: HTMLCanvasElement, { contact, pixels: { height, width } }: BitmapStamp) {
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d')!;
  // Keep scratch space small even at the 16 MP limit.
  const strip = ctx.createImageData(width, Math.min(64, height));

  for (let top = 0; top < height; top += strip.height) {
    const rows = Math.min(strip.height, height - top);
    let offset = 0;

    for (let y = 0; y < rows; y++) {
      const end = (top + y + 1) * width;

      for (let x = 1; x <= width; x++) {
        const gray = 255 - contact[end - x];

        strip.data[offset++] = gray;
        strip.data[offset++] = gray;
        strip.data[offset++] = gray;
        strip.data[offset++] = 255;
      }
    }

    ctx.putImageData(strip, 0, top, 0, 0, width, rows);
  }
}
