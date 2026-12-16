import type { mat4 } from 'gl-matrix';

// GcodePreview's packed drawing buffer contains two stride-9 vertices per move.
// A small job can be painted without waiting for the 3D renderer's GPU queue.
// Keep specialized shaders and large buffers on the existing WebGL renderer.
const STRIDE = 9;
const MAX_SEGMENTS = 4096;

export function isFlatVectorJob(vertices?: Float32Array | null): vertices is Float32Array {
  if (!vertices?.length || vertices.length % (2 * STRIDE) || vertices.length > MAX_SEGMENTS * 2 * STRIDE) return false;

  for (let i = 0; i < vertices.length; i += STRIDE) {
    const g = vertices[i];

    if (!Number.isFinite(vertices[i + 1]) || !Number.isFinite(vertices[i + 2])) return false;

    if (!Number.isFinite(vertices[i + 6] + vertices[i + 7])) return false;

    if ((g !== 0 && g !== 1) || vertices[i + 4] !== 0 || vertices[i + 5] !== 0) return false;
  }

  return true;
}

interface Frame {
  bed: { height: number; width: number };
  head: number[];
  invert: boolean;
  origin?: { x: number; y: number };
  scale: number;
  showTraversal: boolean;
  time: number;
  view: mat4;
}

export function paintFlatVectors(
  ctx: CanvasRenderingContext2D,
  vertices: Float32Array,
  { bed, head, invert, origin, scale, showTraversal, time, view }: Frame,
) {
  const { height, width } = ctx.canvas;
  // The orthographic camera is axis-aligned. Use the actual backing store for
  // the projection so fractional display scales don't shift the tool head.
  const sx = (width * view[0]) / 2;
  const sy = (-height * view[5]) / 2;
  const x = (mm: number) => sx * mm + (width * (1 + view[12])) / 2;
  const y = (mm: number) => sy * mm + (height * (1 - view[13])) / 2;
  const left = x(-(origin?.x ?? 0));
  const top = y(origin?.y ?? 0);

  ctx.fillStyle = 'rgb(240 240 240)';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = invert ? 'black' : 'white';
  ctx.fillRect(left, top, bed.width * sx, -bed.height * sy);
  ctx.strokeStyle = 'black';
  ctx.strokeRect(left, top, bed.width * sx, -bed.height * sy);

  const ink = invert ? 'white' : 'black';
  let last: number | undefined;

  ctx.beginPath();

  for (let i = 0; i < vertices.length; i += STRIDE * 2) {
    const g = vertices[i];

    if (!g && !showTraversal) continue;

    const j = i + STRIDE;
    const start = vertices[i + 6] + vertices[i + 7];
    const end = vertices[j + 6] + vertices[j + 7];

    if (time < start) continue;

    const fraction = end > time ? (time - start) / (end - start) : 1;
    const x1 = vertices[i + 1];
    const y1 = vertices[i + 2];

    if (last !== g) {
      if (last !== undefined) ctx.stroke();

      ctx.beginPath();
      ctx.strokeStyle = g ? ink : 'rgb(255 0 0 / 90%)';
      last = g;
    }

    ctx.moveTo(x(x1), y(y1));
    ctx.lineTo(x(x1 + fraction * (vertices[j + 1] - x1)), y(y1 + fraction * (vertices[j + 2] - y1)));
  }

  if (last !== undefined) ctx.stroke();

  if (head[0] !== 0 && head[1] !== 0) {
    const cx = x(head[0]);
    const cy = y(-head[1]);
    const r = (10 * sx) / scale;

    ctx.strokeStyle = 'rgb(0 179 0)';
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();
  }
}
