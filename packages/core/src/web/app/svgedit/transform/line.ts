import { hasRenderedTransform, renderedLocalMatrix } from '../utils/renderedLocalMatrix';

import { svgLength } from './svgLength';
import { getTransformList } from './transformlist';

type Line = { x1: number; x2: number; y1: number; y2: number };

function mapEndpoints({ x1, x2, y1, y2 }: Line, { a, b, c, d, e, f }: SVGMatrix): Line {
  return {
    x1: a * x1 + c * y1 + e,
    x2: a * x2 + c * y2 + e,
    y1: b * x1 + d * y1 + f,
    y2: b * x2 + d * y2 + f,
  };
}

export function lineEndpoints(line: Element): Line {
  const local = {
    x1: svgLength(line, 'x1'),
    x2: svgLength(line, 'x2'),
    y1: svgLength(line, 'y1'),
    y2: svgLength(line, 'y2'),
  };

  if (line.isConnected && hasRenderedTransform(line as SVGLineElement)) {
    return mapEndpoints(local, renderedLocalMatrix(line as SVGLineElement));
  }

  const list = getTransformList(line as SVGLineElement);

  return list?.numberOfItems ? mapEndpoints(local, window.svgedit.math.transformListToTransform(list).matrix) : local;
}

// Write both endpoints in one history command. For a pure rotation the editor
// expects the pivot at the midpoint, which changes when one endpoint moves.
export function lineAttributes(line: SVGLineElement, positions: Line): null | Record<string, null | string> {
  const list = getTransformList(line);
  const attributes: Record<string, null | string> = {};

  if (list?.numberOfItems) {
    let matrix = window.svgedit.math.transformListToTransform(list).matrix;

    if (list.numberOfItems === 1 && list.getItem(0).type === SVGTransform.SVG_TRANSFORM_ROTATE) {
      const rotation = line.ownerSVGElement!.createSVGTransform();
      const angle = list.getItem(0).angle;
      const cx = (positions.x1 + positions.x2) / 2;
      const cy = (positions.y1 + positions.y2) / 2;

      rotation.setRotate(angle, cx, cy);
      matrix = rotation.matrix;
      attributes.transform = `rotate(${angle} ${cx} ${cy})`;

      // The new midpoint is already in canvas coordinates. Do not apply
      // the original transform-origin to it a second time.
      if (line.hasAttribute('transform-origin')) attributes['transform-origin'] = null;

      if (line.style.transformOrigin) {
        const style = document.createElement('span').style;

        style.cssText = line.style.cssText;
        style.removeProperty('transform-origin');
        attributes.style = style.cssText || null;
      }
    }

    if (!(matrix.a * matrix.d - matrix.b * matrix.c)) return null;

    positions = mapEndpoints(positions, matrix.inverse());
  }

  for (const [key, value] of Object.entries(positions)) attributes[key] = String(value);

  return attributes;
}
