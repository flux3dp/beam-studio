import { Euler, Vector3 } from 'three';

export interface Model {
  drawRelief?: (ctx: CanvasRenderingContext2D, projection: ReturnType<typeof project>, depth: number) => void;
  height: number;
  outline: Vector3[];
  surface: HTMLCanvasElement;
  width: number;
}

// Illustrative mounting block, adhesive, cushion and rubber. All coordinates are in millimeters.
const layers = [
  { color: [219, 165, 106], depth: 5.6 },
  { color: [156, 100, 63], depth: 0.2 },
  { color: [71, 64, 62], depth: 0.8 },
  { color: [184, 71, 66], depth: 1.6 },
];
// Skip a subpixel glue seam on the larger bitmap viewer. Keep the mounting depth the same.
const bitmapLayers = [{ ...layers[0], depth: layers[0].depth + layers[1].depth }, ...layers.slice(2)];
const relief = 0.48;
const thickness = layers.reduce((sum, layer) => sum + layer.depth, relief);

export const initialView = { pitch: 0.66, yaw: -0.47 };
export type View = typeof initialView & { panX?: number; panY?: number; zoom?: number };

/** Orthographically project a convex die, with the camera always on the face side. */
export function project(model: Model, { pitch, yaw, zoom = 1 }: View, viewport: { height: number; width: number }) {
  const rotation = new Euler(pitch, yaw, 0, 'YXZ');
  const depth = new Vector3(0, 0, 1).applyEuler(rotation);
  const x = new Vector3(1, 0, 0).applyEuler(rotation);
  const y = new Vector3(0, 1, 0).applyEuler(rotation);
  const ring = model.outline.map((p) => p.clone().applyEuler(rotation));
  const extent = (axis: 'x' | 'y') =>
    2 * Math.max(...ring.map((p) => Math.abs(p[axis]))) + thickness * Math.abs(depth[axis]);
  const scale = zoom * 0.83 * Math.min(viewport.width / extent('x'), viewport.height / extent('y'));

  return { depth, ring, scale, x, y };
}

export function renderModel(canvas: HTMLCanvasElement, model: Model, view: View) {
  const { height, width } = canvas;
  const ctx = canvas.getContext('2d')!;
  const projection = project(model, view, canvas);
  const { depth, ring, scale, x, y } = projection;
  const { surface } = model;

  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width * (0.5 + (view.panX ?? 0)), height * (0.5 + (view.panY ?? 0)));
  ctx.scale(scale, scale);
  ctx.translate((-depth.x * thickness) / 2, (-depth.y * thickness) / 2);

  // Extrude in local Z. Cull hidden walls, shade the visible quads by their rotated surface normals.
  const walls = ring
    .map((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const normal = b.clone().sub(a).cross(depth).normalize();

      return { a, b, normal };
    })
    .filter(({ normal }) => normal.z > 0);

  ctx.lineWidth = 0.8 / scale;
  for (const layer of model.drawRelief ? bitmapLayers : layers) {
    const dx = depth.x * layer.depth;
    const dy = depth.y * layer.depth;

    for (const { a, b, normal } of walls) {
      const light = 0.84 + 0.18 * normal.z - 0.25 * normal.x - 0.18 * normal.y;

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x + dx, b.y + dy);
      ctx.lineTo(a.x + dx, a.y + dy);
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = 'rgb(' + layer.color.map((c) => Math.round(c * light)).join(',') + ')';
      ctx.fill();
      ctx.stroke();
    }
    ctx.translate(dx, dy);
  }

  ctx.beginPath();
  for (const p of ring) ctx.lineTo(p.x, p.y);
  ctx.closePath();

  if (model.drawRelief) {
    model.drawRelief(ctx, projection, relief);
    ctx.restore();

    return;
  }

  ctx.fillStyle = '#772d30';
  ctx.fill();

  // Front detail is sampled in parallel sections. Keep glyph counters sharp without triangulating
  // thousands of tiny paths on every edit. Draw the contact surface last, toward the camera.
  const drawSection = (offset: number) => {
    ctx.save();
    ctx.transform(x.x, x.y, y.x, y.y, depth.x * offset, depth.y * offset);
    ctx.drawImage(surface, -model.width / 2, -model.height / 2, model.width, model.height);
    ctx.restore();
  };
  const samples = Math.min(12, Math.ceil(relief * scale * Math.hypot(depth.x, depth.y)));

  ctx.globalAlpha = 0.35;
  for (let i = 0; i < samples; i += 1) drawSection((i * relief) / samples);
  ctx.globalAlpha = 1;
  drawSection(relief);
  ctx.restore();
}
