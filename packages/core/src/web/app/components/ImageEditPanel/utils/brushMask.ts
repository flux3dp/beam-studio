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

// Only read pixels when releasing a restore stroke. Intersect its footprint with
// the previous erasures and the filtered source, independent of pan and zoom.
export const canRestoreStroke = (mask: Konva.Group, source: HTMLCanvasElement, line: LineItem): boolean => {
  const props = brushProps(line);
  const stroke = 'radius' in props ? new Circle(props) : new Line(props);

  stroke.globalCompositeOperation('destination-in');

  try {
    const bounds = stroke.getClientRect();
    const x = Math.max(0, Math.floor(bounds.x));
    const y = Math.max(0, Math.floor(bounds.y));
    const width = Math.min(source.width, Math.ceil(bounds.x + bounds.width)) - x;
    const height = Math.min(source.height, Math.ceil(bounds.y + bounds.height)) - y;

    if (width <= 0 || height <= 0) return false;

    const canvas = new SceneCanvas({ height, pixelRatio: 1, width, willReadFrequently: true });
    const context = canvas.getContext();

    context.save();
    context.translate(-x, -y);
    mask.drawScene(canvas, mask);
    stroke.drawScene(canvas);
    context.restore();
    context.globalCompositeOperation = 'destination-in';
    context.drawImage(source, x, y, width, height, 0, 0, width, height);

    const { data } = context.getImageData(0, 0, width, height);

    for (let i = 3; i < data.length; i += 4) {
      if (data[i]) return true;
    }

    return false;
  } finally {
    stroke.destroy();
  }
};
