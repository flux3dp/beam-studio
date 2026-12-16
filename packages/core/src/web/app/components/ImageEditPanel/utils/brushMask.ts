import type Konva from 'konva';
import { SceneCanvas } from 'konva/lib/Canvas';
import { Circle } from 'konva/lib/shapes/Circle';
import { Line } from 'konva/lib/shapes/Line';

import type { LineItem } from '../store';

export const brushProps = ({ points, restore, strokeWidth }: LineItem) => {
  const common = { globalCompositeOperation: restore ? 'destination-out' : 'source-over', listening: false } as const;

  // Some canvas renderers skip a zero-length stroke, even with round caps.
  if (points.length === 4 && points[0] === points[2] && points[1] === points[3]) {
    return { ...common, fill: '#000', radius: strokeWidth / 2, x: points[0], y: points[1] };
  }

  return {
    ...common,
    lineCap: 'round',
    lineJoin: 'round',
    points,
    stroke: '#000',
    strokeWidth,
    tension: 0.5,
  } as const;
};

const TILE_SIZE = 512;

// Apply the brush mask to the filtered source at image resolution. Neither the
// stage transform nor the selection overlay belongs in the wand's sample.
export const readWandSource = (mask: Konva.Group, source: HTMLCanvasElement): ImageData => {
  const { height, width } = source;

  if (!mask.hasChildren()) return source.getContext('2d')!.getImageData(0, 0, width, height);

  const canvas = new SceneCanvas({ height, pixelRatio: 1, width, willReadFrequently: true });
  const context = canvas.getContext();

  mask.drawScene(canvas, mask);
  context.globalCompositeOperation = 'source-out';
  context.drawImage(source, 0, 0);

  return context.getImageData(0, 0, width, height);
};

// Erase affects visible pixels. Restore affects the complementary subset of
// the filtered source. Probe in image coordinates only on release.
export const strokeChangesImage = (mask: Konva.Group, source: HTMLCanvasElement, line: LineItem): boolean => {
  const props = brushProps(line);
  const stroke = 'radius' in props ? new Circle(props) : new Line(props);

  stroke.globalCompositeOperation(line.restore ? 'destination-in' : 'source-out');

  try {
    const bounds = stroke.getClientRect();
    const x = Math.max(0, Math.floor(bounds.x));
    const y = Math.max(0, Math.floor(bounds.y));
    const width = Math.min(source.width, Math.ceil(bounds.x + bounds.width)) - x;
    const height = Math.min(source.height, Math.ceil(bounds.y + bounds.height)) - y;

    if (width <= 0 || height <= 0) return false;

    // Bound the scratch canvas even for long diagonal strokes and stop at the first hit.
    const canvas = new SceneCanvas({
      height: Math.min(height, TILE_SIZE),
      pixelRatio: 1,
      width: Math.min(width, TILE_SIZE),
      willReadFrequently: true,
    });
    const context = canvas.getContext();

    for (let top = y; top < y + height; top += TILE_SIZE) {
      for (let left = x; left < x + width; left += TILE_SIZE) {
        const w = Math.min(TILE_SIZE, x + width - left);
        const h = Math.min(TILE_SIZE, y + height - top);

        context.clear();
        context.save();
        context.translate(-left, -top);
        mask.drawScene(canvas, mask);
        stroke.drawScene(canvas);
        context.restore();
        context.save();
        context.globalCompositeOperation = 'destination-in';
        context.drawImage(source, left, top, w, h, 0, 0, w, h);
        context.restore();

        const { data } = context.getImageData(0, 0, w, h);

        for (let i = 3; i < data.length; i += 4) {
          if (data[i]) return true;
        }
      }
    }

    return false;
  } finally {
    stroke.destroy();
  }
};
