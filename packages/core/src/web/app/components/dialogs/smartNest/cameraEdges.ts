import type { AutoFitContour } from '@core/interfaces/IAutoFit';

import type { Size } from './cameraStock';

type Edge = Pick<AutoFitContour, 'contour'>;

// The classic detector reports both sides of several differently dilated
// edge bands. Compare these against the photograph before classifying holes.
// Only suppress a weak outline when a nearby outline follows a visible edge.
export function supportedEdges<T extends Edge>(contours: T[], image: Size, photo: ImageData): T[] {
  const { data, height, width } = photo;
  const sx = width / image.width;
  const sy = height / image.height;
  const radius = Math.max(2, Math.round(4 * Math.max(sx, sy)));
  const offset = (x: number, y: number) =>
    4 * (Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x)));
  const contrast = (a: number, b: number) =>
    Math.max(Math.abs(data[a] - data[b]), Math.abs(data[a + 1] - data[b + 1]), Math.abs(data[a + 2] - data[b + 2]));

  const scored = contours.map(({ contour }) => {
    let hit = 0;
    let samples = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < contour.length; ++i) {
      const [x, y] = contour[i];
      const [x2, y2] = contour[(i + 1) % contour.length];

      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);

      // Sample along lines too. A rectangular edge may have no intermediate vertices.
      const steps = Math.min(64, Math.ceil(Math.hypot(x2 - x, y2 - y) / 8));

      for (let j = 0; j < steps; ++j) {
        const u = Math.round((x + ((x2 - x) * j) / steps) * sx);
        const v = Math.round((y + ((y2 - y) * j) / steps) * sy);

        if (
          contrast(offset(u - radius, v), offset(u + radius, v)) >= 24 ||
          contrast(offset(u, v - radius), offset(u, v + radius)) >= 24
        ) {
          hit++;
        }

        samples++;
      }
    }

    return { edges: [minX, minY, maxX, maxY], score: hit / Math.max(1, samples) };
  });

  return contours.filter((_, i) => {
    const { edges, score } = scored[i];

    if (score >= 0.45) return true;

    // The detection kernels act in original image pixels, not machine mm.
    return !scored.some((other) => other.score >= 0.65 && edges.every((v, k) => Math.abs(v - other.edges[k]) <= 28));
  });
}

export function readEdgePhoto(bitmap: ImageBitmap): ImageData | undefined {
  const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');

  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));

  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) return;

  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}
