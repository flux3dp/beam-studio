import { Vector3 } from 'three';

import type { Model, project } from '@core/app/components/common/StampPreview/model';

interface Size {
  height: number;
  width: number;
}

const light = new Vector3(-0.78, -0.18, 0.63).normalize();
const maxGrid = 1280;
const floor = [154, 56, 53];
const brightness = (shade: number) => 0.62 + 0.52 * Math.max(0, shade);

/** Rotate the working raster to put projected local Z along its horizontal axis. */
export function scanAxes({ depth, x, y }: ReturnType<typeof project>, viewport: Size) {
  const tilt = Math.hypot(depth.x, depth.y);
  const cos = tilt ? depth.x / tilt : 1;
  const sin = tilt ? depth.y / tilt : 0;

  return {
    cos,
    height: Math.ceil(Math.abs(sin) * viewport.width + Math.abs(cos) * viewport.height),
    sin,
    tilt,
    // Unit scan direction in the artwork plane, from the near edge towards the far one.
    tx: tilt ? -x.z / tilt : 1,
    ty: tilt ? -y.z / tilt : 0,
    viewport,
    width: Math.ceil(Math.abs(cos) * viewport.width + Math.abs(sin) * viewport.height),
  };
}

/**
 * Three separable [1, 2, 1] passes approximate a Gaussian on the preview copy.
 * Smooth the normals across subpixel stair steps without erasing thin peaks in the height field.
 * Scratch values stay in the unused channels of the small grayscale readback.
 */
export function prepareGrid(grid: ImageData) {
  const { data, height, width } = grid;

  for (let pass = 0; pass < 3; pass++) {
    const source = pass ? 3 : 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = (y * width + x) * 4;
        const i = p + source;
        const left = x ? i - 4 : i;
        const right = x + 1 < width ? i + 4 : i;

        data[p + 1] = (data[left] + 2 * data[i] + data[right]) / 4;
      }
    }

    for (let y = 0; y < height; y++) {
      const dy = 4 * width;
      const end = (y + 1) * dy;

      for (let p = y * dy; p < end; p += 4) {
        const above = y ? p - dy : p;
        const below = y + 1 < height ? p + dy : p;

        data[p + 3] = (data[above + 1] + 2 * data[p + 1] + data[below + 1]) / 4;
      }
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      const i = p + 3;
      const left = x ? i - 4 : i;
      const right = x + 1 < width ? i + 4 : i;
      const above = y ? i - width * 4 : i;
      const below = y + 1 < height ? i + width * 4 : i;

      data[p + 1] = 128 + (data[right] - data[left]) / 2;
      data[p + 2] = 128 + (data[below] - data[above]) / 2;
      // Constrain the adjustment to small local changes on the illustrative surface.
      data[p] += Math.max(-24, Math.min(24, (data[i] - data[p]) * 0.75));
    }
  }

  return grid;
}

function sample(data: Uint8ClampedArray, a: number, b: number, below: number, u: number, v: number) {
  const upper = data[a] + (data[b] - data[a]) * u;
  const lower = data[a + below] + (data[b + below] - data[a + below]) * u;

  return upper + (lower - upper) * v;
}

/** Parametric interval of a scanline inside an axis-aligned rectangle. */
function interval(ox: number, oy: number, tx: number, ty: number, { height, width }: Size) {
  if ((!tx && (ox < 0 || ox > width)) || (!ty && (oy < 0 || oy > height))) return null;

  const x = tx ? ((tx > 0 ? 0 : width) - ox) / tx : -Infinity;
  const y = ty ? ((ty > 0 ? 0 : height) - oy) / ty : -Infinity;
  const farX = tx ? ((tx > 0 ? width : 0) - ox) / tx : Infinity;
  const farY = ty ? ((ty > 0 ? height : 0) - oy) / ty : Infinity;

  return { entersX: x > y, far: Math.min(farX, farY), near: Math.max(x, y) };
}

interface Scan {
  axes: ReturnType<typeof scanAxes>;
  centerX: number;
  centerY: number;
  depth: number;
  grid: ImageData;
  mm: Size;
  projection: ReturnType<typeof project>;
}

/**
 * Each row cuts the height field in a profile. A point t mm along the cut projects to
 * t * cos(tilt) + height(t) * sin(tilt). Draw only the newly visible part as we move
 * away from the viewer. A tall near stroke can hide a whole interval behind it.
 */
export function rasterize(output: ImageData, { axes, centerX, centerY, depth, grid, mm, projection }: Scan) {
  const { cos, height, sin, tilt, tx, ty, viewport, width } = axes;
  const { data, height: rows, width: cols } = grid;
  const { depth: normal, scale, x, y } = projection;
  const rgb = output.data;
  const lx = light.dot(x);
  const ly = light.dot(y);
  const lz = light.dot(normal);
  const px = cols / mm.width;
  const py = rows / mm.height;
  const along = scale * normal.z;
  const rise = scale * tilt * depth;
  const density = Math.max(along, Math.min(scale * 2, Math.hypot(tx * px, ty * py)));

  for (let row = 0; row < height; row += 1) {
    const s = (row + 0.5 - centerY) / scale;
    const ox = mm.width / 2 - ty * s;
    const oy = mm.height / 2 + tx * s;

    const image = interval(ox, oy, tx, ty, mm);
    const offset = row + 0.5 - height / 2;
    const frame = interval(viewport.width / 2 - sin * offset, viewport.height / 2 + cos * offset, cos, sin, viewport);

    if (!image || !frame || frame.near >= frame.far) continue;

    // Account for the projected height when clipping, including a texel of interpolation support.
    const near = Math.max(image.near, (frame.near + width / 2 - 1 - centerX - rise) / along);
    const far = Math.min(image.far, (frame.far + width / 2 + 1 - centerX) / along);

    if (near >= far) continue;

    const count = Math.ceil((far - near) * density);
    const step = (far - near) / count;
    let start = centerX + near * along;
    let edge = Math.max(0, Math.round(start));
    let previous = 0;
    let previousLight = image.entersX ? -Math.sign(tx) * lx : -Math.sign(ty) * ly;

    for (let i = 0; i <= count && edge < width; i += 1) {
      const t = near + step * i;
      const u = Math.max(0, Math.min(cols - 1, (ox + tx * t) * px - 0.5));
      const v = Math.max(0, Math.min(rows - 1, (oy + ty * t) * py - 0.5));
      const left = Math.floor(u);
      const top = Math.floor(v);
      const a = (left + top * cols) * 4;
      const b = left + 1 < cols ? a + 4 : a;
      const below = top + 1 < rows ? cols * 4 : 0;
      const z = sample(data, a, b, below, u - left, v - top) / 255;
      const end = centerX + t * along + z * rise;
      const stop = Math.min(width, Math.round(end));

      const dx = ((sample(data, a + 1, b + 1, below, u - left, v - top) - 128) * px * depth) / 255;
      const dy = ((sample(data, a + 2, b + 2, below, u - left, v - top) - 128) * py * depth) / 255;
      const diffuse = (lz - dx * lx - dy * ly) / Math.sqrt(1 + dx * dx + dy * dy);

      if (stop > edge) {
        for (; edge < stop; edge += 1) {
          const fraction = (edge + 0.5 - start) / (end - start);
          const h = previous + (z - previous) * fraction;
          const shade = i ? previousLight + (diffuse - previousLight) * fraction : previousLight;
          const illumination = brightness(shade);
          const p = 4 * (row * width + edge);

          rgb[p] = (floor[0] + 77 * h) * illumination;
          rgb[p + 1] = (floor[1] + 56 * h) * illumination;
          rgb[p + 2] = (floor[2] + 50 * h) * illumination;
          rgb[p + 3] = 255;
        }
      }

      start = end;
      previous = z;
      previousLight = diffuse;
    }
  }
}

/** Only the bounded grayscale grid survives between frames. The editor canvas stays immutable. */
export function createRelief(
  surface: HTMLCanvasElement,
  source: HTMLCanvasElement,
  mm: Size,
  pixels: Size,
): NonNullable<Model['drawRelief']> {
  const ratio = Math.min(1, maxGrid / Math.max(pixels.width, pixels.height));

  surface.width = Math.max(1, Math.round(pixels.width * ratio));
  surface.height = Math.max(1, Math.round(pixels.height * ratio));

  const buffer = surface.getContext('2d', { willReadFrequently: true })!;

  buffer.drawImage(source, 0, 0, surface.width, surface.height);

  const grid = prepareGrid(buffer.getImageData(0, 0, surface.width, surface.height));

  return (ctx, projection, depth) => {
    // Match the material under the antialiased perimeter exactly to the unraised floor.
    const ambient = brightness(light.dot(projection.depth));

    ctx.fillStyle = 'rgb(' + floor.map((channel) => Math.round(channel * ambient)).join(',') + ')';
    ctx.fill();

    const axes = scanAxes(projection, ctx.canvas);
    const { cos, height, sin, width } = axes;
    const transform = ctx.getTransform();
    const dx = transform.e - ctx.canvas.width / 2;
    const dy = transform.f - ctx.canvas.height / 2;
    const centerX = width / 2 + dx * cos + dy * sin;
    const centerY = height / 2 - dx * sin + dy * cos;
    const output = buffer.createImageData(width, height);

    rasterize(output, { axes, centerX, centerY, depth, grid, mm, projection });

    if (surface.width !== width) surface.width = width;

    if (surface.height !== height) surface.height = height;

    buffer.putImageData(output, 0, 0);
    ctx.setTransform(cos, sin, -sin, cos, ctx.canvas.width / 2, ctx.canvas.height / 2);
    ctx.drawImage(surface, -width / 2, -height / 2);
  };
}
