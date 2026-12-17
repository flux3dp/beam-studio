import { getThumbnailFrame } from '@core/app/actions/beambox/export/thumbnailFrame';

// GcodePreview draws pairs of stride-9 vertices. Match its time clipping and rotary projection,
// without including traversals or the part of the current cut that has already been engraved.
export function getRemainingThumbnailFrame(vertices: Float32Array | null, time: number, rotaryScale: number) {
  const stride = 9;

  if (!vertices?.length || vertices.length % (2 * stride)) return null;

  let left = Infinity;
  let right = -Infinity;
  let bottom = Infinity;
  let top = -Infinity;

  for (let i = 0; i < vertices.length; i += 2 * stride) {
    if (!vertices[i]) continue;

    const j = i + stride;
    const end = vertices[j + 6] + vertices[j + 7];

    if (end <= time) continue;

    const start = vertices[i + 6] + vertices[i + 7];
    const fraction = start < time ? (time - start) / (end - start) : 0;
    const x = vertices[i + 1];
    const y = vertices[i + 2] + vertices[i + 4] * rotaryScale;
    const x2 = vertices[j + 1];
    const y2 = vertices[j + 2] + vertices[j + 4] * rotaryScale;
    const x1 = x + (x2 - x) * fraction;
    const y1 = y + (y2 - y) * fraction;

    left = Math.min(left, x1, x2);
    right = Math.max(right, x1, x2);
    bottom = Math.min(bottom, y1, y2);
    top = Math.max(top, y1, y2);
  }

  return getThumbnailFrame({ height: top - bottom, width: right - left, x: left, y: bottom });
}
