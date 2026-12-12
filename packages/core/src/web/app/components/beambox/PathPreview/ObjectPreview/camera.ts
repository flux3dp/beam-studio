import type { Bounds, CameraStock, Point } from './types';

// Prefer the smallest object covering the artwork if several detections overlap,
// e.g. a blank on top of a larger sheet. Ignore objects outside the design.
export function selectStock({ bed, contours, photo }: CameraStock, art: Bounds): Point[] {
  let selected: Point[] = [];
  let best = 0;

  for (const contour of contours) {
    if (contour.length < 3 || contour.length > 10000) continue;

    let left = bed.width;
    let top = bed.height;
    let right = 0;
    let bottom = 0;

    for (const [px, py] of contour) {
      const x = (px * bed.width) / photo.width;
      const y = (py * bed.height) / photo.height;

      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }

    const w = Math.min(right, art.x + art.width) - Math.max(left, art.x);
    const h = Math.min(bottom, art.y + art.height) - Math.max(top, art.y);

    if (w <= 0 || h <= 0) continue;

    const area = (right - left) * (bottom - top);
    const coverage = (w * h) / (art.width * art.height);
    const score = coverage / (1 + area / (bed.width * bed.height));

    if (coverage >= 0.5 && score > best) {
      selected = contour;
      best = score;
    }
  }

  return selected;
}

export function meanColor(pixels: Uint8ClampedArray): string {
  const rgb = [0, 0, 0];
  let count = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;

    rgb[0] += pixels[i];
    rgb[1] += pixels[i + 1];
    rgb[2] += pixels[i + 2];
    count += 1;
  }

  if (!count) throw new Error('Empty camera mask');

  return (
    '#' +
    rgb
      .map((v) =>
        Math.round(v / count)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

export function sampleStock(camera: CameraStock, artwork: Bounds) {
  const { bed, photo } = camera;
  const contour = selectStock(camera, artwork);

  if (!contour.length) throw new Error('No matching stock');

  const scale = Math.min(1, 768 / Math.max(photo.width, photo.height));
  const canvas = new OffscreenCanvas(Math.ceil(photo.width * scale), Math.ceil(photo.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  ctx.beginPath();
  for (const [x, y] of contour) ctx.lineTo(x * scale, y * scale);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(photo, 0, 0, photo.width * scale, photo.height * scale);

  return {
    color: meanColor(ctx.getImageData(0, 0, canvas.width, canvas.height).data),
    points: contour.map(([x, y]): Point => [(x * bed.width) / photo.width, (y * bed.height) / photo.height]),
  };
}
