import { SVGPathData } from 'svg-pathdata';

import { type CornerModel, renderCorners, transformSource } from './utils/geometry';

type Box = Pick<DOMRect, 'height' | 'width' | 'x' | 'y'>;

// Physical fillets keep their radii when the sharp vertices move. Their
// tangency points move on both axes, so fit the rendered bounds, iterating
// from the original vertices each time to avoid accumulating rounding error.
export function fitCornerBounds(model: CornerModel, box: Box, width: number, height: number): CornerModel | null {
  if (!(box.width > 0 && box.height > 0 && width > 0 && height > 0)) return null;

  let sx = width / box.width;
  let sy = height / box.height;
  let best: CornerModel | null = null;
  let error = Infinity;

  for (let i = 0; i < 16; i++) {
    const matrix = { a: sx, b: 0, c: 0, d: sy, e: box.x * (1 - sx), f: box.y * (1 - sy) };
    const scaled = { ...model, source: transformSource(model.source, matrix) };
    const { maxX, maxY, minX, minY } = new SVGPathData(renderCorners(scaled)).getBounds();
    const w = maxX - minX;
    const h = maxY - minY;
    const delta = Math.max(Math.abs(w - width), Math.abs(h - height));

    // Edge limits can prevent an exact fit. Keep the closest valid shape.
    if (!(w > 0 && h > 0 && delta < error)) break;

    error = delta;
    matrix.e += box.x - minX;
    matrix.f += box.y - minY;
    best = { ...model, source: transformSource(model.source, matrix) };

    if (delta < 0.001) break;

    sx *= width / w;
    sy *= height / h;
  }

  return best;
}
