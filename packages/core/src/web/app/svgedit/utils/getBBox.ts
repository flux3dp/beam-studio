import { SVGPathData } from 'svg-pathdata';
import { match } from 'ts-pattern';

import NS from '@core/app/constants/namespaces';
import { isTransparentPaint } from '@core/helpers/color/isTransparentPaint';

import { curveBounds } from '../text/curve/bounds';
import { isFitText } from '../text/textedit';
import { getTransformList } from '../transform/transformlist';

import { hasRenderedTransform, renderedLocalMatrix } from './renderedLocalMatrix';

/**
 * When an element is not attached to the rendered DOM, native getBBox() returns zeros.
 * This helper detects that case and temporarily inserts a clone into #svgroot to measure.
 */
const measureDetached = (
  elem: SVGGraphicsElement,
  bbox: { height: number; width: number; x: number; y: number },
): { height: number; width: number; x: number; y: number } => {
  if (bbox.width === 0 && bbox.height === 0 && !document.documentElement.contains(elem)) {
    const svgRoot = document.getElementById('svgroot') as null | SVGSVGElement;

    if (svgRoot) {
      const clone = elem.cloneNode(true) as SVGGraphicsElement;

      clone.setAttribute('visibility', 'hidden');
      svgRoot.appendChild(clone);

      const measured = clone.getBBox();

      clone.remove();

      return measured;
    }
  }

  return bbox;
};

const getTextBBox = (text: SVGTextElement): { height: number; width: number; x: number; y: number } => {
  // Empty rows need a glyph for vertical measurement, but it must not widen
  // narrow horizontal text (e.g. a single I followed by a blank line).
  const measureWidth =
    text.textContent &&
    !isFitText(text) &&
    !text.hasAttribute('data-textpath') &&
    text.getAttribute('data-verti') !== 'true' &&
    Array.from(text.children).some((child) => child.textContent === '');
  const original = measureWidth ? measureDetached(text, text.getBBox()) : null;
  let emptyContextIndices: number[] = [];

  if (text.childElementCount > 0) {
    for (let i = 0; i < text.children.length; i += 1) {
      if (text.children[i].textContent === '') {
        emptyContextIndices.push(i);
        text.children[i].textContent = 'a';
      }
    }
  } else if (text.textContent === '') {
    emptyContextIndices.push(0);
    text.textContent = 'a';
  }

  let bbox = measureDetached(text, text.hasAttribute('data-textpath') ? curveBounds(text) : text.getBBox());

  if (text.childElementCount > 0) {
    for (let i = 0; i < emptyContextIndices.length; i += 1) {
      let j = emptyContextIndices[i];

      text.children[j].textContent = '';
    }
  } else if (emptyContextIndices.length > 0) {
    text.textContent = '';
  }

  if (original) {
    bbox.x = original.x;
    bbox.width = original.width;
  }

  if (isFitText(text)) {
    const isVertical = text.getAttribute('data-verti') === 'true';
    const fontSize = Number.parseFloat(text.getAttribute('font-size') || '0');
    const tspanCount = text.querySelectorAll('tspan').length;
    const visualLines = Math.max(1, tspanCount);
    const lineSpacing = Number.parseFloat(text.getAttribute('data-line-spacing') || '1');

    if (isVertical) {
      const height = Number.parseFloat(text.getAttribute('data-fit-text-size') || '0');
      const dynamicWidth = fontSize * (1 + (visualLines - 1) * lineSpacing);

      bbox.y = Number.parseFloat(text.getAttribute('y') || '0');
      bbox.height = height;
      bbox.x = Number.parseFloat(text.getAttribute('x') || '0') + fontSize - dynamicWidth;
      bbox.width = dynamicWidth;
    } else {
      let x = Number.parseFloat(text.getAttribute('x') || '0');
      const width = Number.parseFloat(text.getAttribute('data-fit-text-size') || '0');
      const textAnchor = text.getAttribute('data-fit-text-align');

      if (textAnchor === 'middle' || textAnchor === 'justify') {
        x -= width / 2;
      } else if (textAnchor === 'end') {
        x -= width;
      }

      bbox.x = x;
      bbox.width = width;
      bbox.y = Number.parseFloat(text.getAttribute('y') || '0') - fontSize;
      bbox.height = fontSize * (1 + (visualLines - 1) * lineSpacing);
    }
  }

  return bbox;
};

export const getUseBBoxByDataXform = (elem: SVGUseElement): { height: number; width: number; x: number; y: number } => {
  const xform = elem.getAttribute('data-xform');

  if (!xform) return measureDetached(elem, elem.getBBox());

  const x = Number.parseFloat(elem.getAttribute('x') || '0');
  const y = Number.parseFloat(elem.getAttribute('y') || '0');

  const bbox: Partial<{ height: number; width: number; x: number; y: number }> = {};

  xform.split(' ').forEach((pair) => {
    const [key, value] = pair.split('=');

    if (value === undefined) return;

    const floatValue = Number.parseFloat(value);

    if (Number.isNaN(floatValue)) return;

    match(key)
      .with('x', () => {
        bbox.x = floatValue + x;
      })
      .with('y', () => {
        bbox.y = floatValue + y;
      })
      .with('width', () => {
        bbox.width = floatValue;
      })
      .with('height', () => {
        bbox.height = floatValue;
      })
      .otherwise(() => {
        // do nothing
      });
  });

  return bbox as { height: number; width: number; x: number; y: number };
};

const getStrokeOffsetForBBox = (elem: SVGElement, inherited = 0): number => {
  if (elem.nodeType !== 1) return 0;

  const style = elem.hasAttribute('style') ? elem.style : null;

  const width = style?.strokeWidth || elem.getAttribute('stroke-width');

  if (!width && !inherited) return 0;

  if (isTransparentPaint(style?.stroke || elem.getAttribute('stroke'))) return 0;

  const alpha = style?.strokeOpacity || elem.getAttribute('stroke-opacity');

  if (alpha && Number.parseFloat(alpha) <= 0) return 0;

  if (!width || width === 'inherit') return inherited;

  const value = Number(/px$/i.test(width) ? width.slice(0, -2) : width);

  return Number.isFinite(value) && value > 0 ? value / 2 : 0;
};

// Each axis is a sinusoid after applying the affine transform. Its
// amplitude gives the true radius along that axis, including at a rotation.
export const ellipseBounds = (
  bbox: Pick<DOMRect, 'height' | 'width' | 'x' | 'y'>,
  matrix: SVGMatrix,
  offset: number,
) => {
  const { a, b, c, d, e, f } = matrix;
  const cx = bbox.x + bbox.width / 2;
  const cy = bbox.y + bbox.height / 2;
  const rx = bbox.width / 2 - offset;
  const ry = bbox.height / 2 - offset;
  const w = Math.hypot(a * rx, c * ry) + offset;
  const h = Math.hypot(b * rx, d * ry) + offset;

  return { height: h * 2, width: w * 2, x: a * cx + c * cy + e - w, y: b * cx + d * cy + f - h };
};

// A rounded rectangle is a smaller rectangle swept by a corner ellipse.
// Project both half-extents independently, then add the canvas stroke once.
export function roundedRectBounds(
  rect: SVGRectElement,
  box: Pick<DOMRect, 'height' | 'width' | 'x' | 'y'>,
  { a, b, c, d, e, f }: SVGMatrix,
  offset = 0,
) {
  const halfWidth = box.width / 2 - offset;
  const halfHeight = box.height / 2 - offset;
  const rx = Math.min(halfWidth, (rect.hasAttribute('rx') ? rect.rx : rect.ry).baseVal.value);
  const ry = Math.min(halfHeight, (rect.hasAttribute('ry') ? rect.ry : rect.rx).baseVal.value);

  if (!(rx > 0 && ry > 0)) return null;

  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const span = (u: number, v: number) =>
    Math.abs(u) * (halfWidth - rx) + Math.abs(v) * (halfHeight - ry) + Math.hypot(u * rx, v * ry) + offset;
  const w = span(a, c);
  const h = span(b, d);

  return { height: 2 * h, width: 2 * w, x: a * cx + c * cy + e - w, y: b * cx + d * cy + f - h };
}

export const lineBounds = (line: SVGLineElement, { a, b, c, d, e, f }: SVGMatrix, offset: number, cap = 'round') => {
  const x1 = line.x1.baseVal.value;
  const x2 = line.x2.baseVal.value;
  const y1 = line.y1.baseVal.value;
  const y2 = line.y2.baseVal.value;
  const startX = a * x1 + c * y1 + e;
  const startY = b * x1 + d * y1 + f;
  const endX = a * x2 + c * y2 + e;
  const endY = b * x2 + d * y2 + f;

  const dx = Math.abs(endX - startX);
  const dy = Math.abs(endY - startY);
  let padX = offset;
  let padY = offset;

  // A butt cap ends at the endpoint. A square cap extends along the tangent too.
  if (offset && cap !== 'round' && (dx || dy)) {
    const unit = offset / Math.hypot(dx, dy);

    padX = unit * (dy + (cap === 'square' ? dx : 0));
    padY = unit * (dx + (cap === 'square' ? dy : 0));
  }

  return {
    height: dy + 2 * padY,
    width: dx + 2 * padX,
    x: Math.min(startX, endX) - padX,
    y: Math.min(startY, endY) - padY,
  };
};

export const polygonBounds = (points: SVGPointList, matrix: SVGMatrix, offset: number) => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < points.numberOfItems; i += 1) {
    const { x, y } = points.getItem(i).matrixTransform(matrix);

    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }

  return { height: maxY - minY + 2 * offset, width: maxX - minX + 2 * offset, x: minX - offset, y: minY - offset };
};

// The two offset edges meet beyond the vertex. Extend the centerline
// bounds only for real straight joins that survive the SVG miter limit.
function includeMiters(
  path: SVGPathData,
  offset: number,
  limit: number,
  box: { height: number; width: number; x: number; y: number },
) {
  let prev: undefined | { x: number; y: number };
  let ux = 0,
    uy = 0;
  let right = box.x + box.width;
  let bottom = box.y + box.height;

  for (const cmd of path.commands) {
    if (cmd.type === SVGPathData.LINE_TO && prev) {
      const x = cmd.x - prev.x;
      const y = cmd.y - prev.y;
      const length = Math.hypot(x, y);

      if (!length) continue;

      const vx = x / length,
        vy = y / length;
      const cross = ux * vy - uy * vx;
      const denom = 1 + ux * vx + uy * vy;

      if (cross && denom > 0 && denom * limit * limit >= 2) {
        const factor = (Math.sign(cross) * offset) / denom;
        const tipX = prev.x + (uy + vy) * factor;
        const tipY = prev.y - (ux + vx) * factor;

        box.x = Math.min(box.x, tipX);
        box.y = Math.min(box.y, tipY);
        right = Math.max(right, tipX);
        bottom = Math.max(bottom, tipY);
      }

      ux = vx;
      uy = vy;
    } else {
      ux = 0;
      uy = 0;
    }

    prev = 'x' in cmd && 'y' in cmd ? cmd : undefined;
  }
  box.width = right - box.x;
  box.height = bottom - box.y;
}

function miterLimit(element: SVGElement, offset: number) {
  if (!offset || (element.style.strokeLinejoin || element.getAttribute('stroke-linejoin')) !== 'miter') return 0;

  return Number(element.style.strokeMiterlimit || element.getAttribute('stroke-miterlimit')) || 4;
}

// Empty corners of a local frame can extend well beyond the transformed outline.
export const pathBounds = (d: string, { a, b, c, d: sy, e, f }: SVGMatrix, offset: number, limit = 0) => {
  try {
    const path = new SVGPathData(d).toAbs().normalizeHVZ(false).matrix(a, b, c, sy, e, f);
    const { maxX, maxY, minX, minY } = path.getBounds();

    if (![minX, minY, maxX, maxY].every(Number.isFinite)) return null;

    const box = {
      height: maxY - minY + 2 * offset,
      width: maxX - minX + 2 * offset,
      x: minX - offset,
      y: minY - offset,
    };

    if (limit && offset) includeMiters(path, offset, limit, box);

    return box;
  } catch {
    // Fall back to the browser's frame for incomplete or unsupported path data.
    return null;
  }
};

// A rotated group's empty corners (or those of a rotated line inside
// a selection) are not part of the artwork. Descend only while axes mix,
// using native frames without parsing paths or editing text.
export function groupBounds(
  group: SVGGElement,
  parent: SVGMatrix,
  withStroke = false,
  inherited = withStroke ? getStrokeOffsetForBBox(group) : 0,
): null | Pick<DOMRect, 'height' | 'width' | 'x' | 'y'> {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const child of group.children) {
    if (
      !(child instanceof SVGGraphicsElement) ||
      child.getAttribute('display') === 'none' ||
      child.style.display === 'none'
    ) {
      continue;
    }

    const list = child.transform.baseVal;
    let matrix = parent;

    if (child.isConnected && hasRenderedTransform(child)) {
      try {
        matrix = parent.multiply(renderedLocalMatrix(child));
      } catch {
        return null;
      }
    } else {
      for (let i = 0; i < list.numberOfItems; i++) {
        matrix = matrix.multiply(list.getItem(i).matrix);
      }
    }

    let bounds;
    let pad = withStroke ? getStrokeOffsetForBBox(child, inherited) : 0;

    if (child.tagName === 'g' && (matrix.b || matrix.c)) {
      bounds = groupBounds(child as SVGGElement, matrix, withStroke, pad);

      if (!bounds) continue;

      pad = 0;
    } else if (child.tagName === 'line') {
      bounds = lineBounds(
        child as SVGLineElement,
        matrix,
        pad,
        child.style.strokeLinecap ||
          child.getAttribute('stroke-linecap') ||
          group.style.strokeLinecap ||
          group.getAttribute('stroke-linecap') ||
          'butt',
      );
      pad = 0;
    } else if (child.tagName === 'path' && (matrix.b || matrix.c || miterLimit(child, pad))) {
      bounds = pathBounds(child.getAttribute('d') ?? '', matrix, pad, miterLimit(child, pad));

      if (!bounds) continue;

      pad = 0;
    } else {
      const box = child.getBBox();

      if (!box.width && !box.height) continue;

      if (child.tagName === 'ellipse' || child.tagName === 'circle') {
        bounds = ellipseBounds(box, matrix, 0);
      } else {
        const { a, b, c, d, e, f } = matrix;
        const width = Math.abs(a * box.width) + Math.abs(c * box.height);
        const height = Math.abs(b * box.width) + Math.abs(d * box.height);
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;

        bounds = { height, width, x: a * cx + c * cy + e - width / 2, y: b * cx + d * cy + f - height / 2 };
      }
    }

    minX = Math.min(minX, bounds.x - pad);
    minY = Math.min(minY, bounds.y - pad);
    maxX = Math.max(maxX, bounds.x + bounds.width + pad);
    maxY = Math.max(maxY, bounds.y + bounds.height + pad);
  }

  return minX === Infinity ? null : { height: maxY - minY, width: maxX - minX, x: minX, y: minY };
}

interface GetBBoxOptions {
  ignoreRotation?: boolean;
  ignoreTransform?: boolean;
  /** Already resolved local placement, including CSS that overrides the SVG list. */
  localMatrix?: DOMMatrix;
  /** Optional containing layer frame when capturing artwork in scene units. */
  parentMatrix?: DOMMatrix;
  useShapeBounds?: boolean;
  withStroke?: boolean;
}

/**
 * Gets the bounding box of an SVG element, with options to include or ignore transforms.
 * @param elem - the element to get the bounding box for.
 * @param opts.ignoreRotation - Only take effect when `opts.ignoreTransform` is false. Whether to ignore rotation transforms when calculating the bounding box.
 * @param opts.ignoreTransform - whether to ignore transforms when calculating the bounding box.
 * @param opts.withStroke - whether to include the stroke width in the bounding box calculation.
 * @returns the bounding box of the element, with or without transforms applied based on the options.
 */
export const getBBox = (
  elem: SVGElement,
  {
    ignoreRotation = true,
    ignoreTransform = false,
    localMatrix,
    parentMatrix,
    useShapeBounds = false,
    withStroke = false,
  }: GetBBoxOptions = {},
): { height: number; width: number; x: number; y: number } => {
  const { tagName } = elem;
  let bbox: { height: number; width: number; x: number; y: number };

  try {
    bbox = match(tagName)
      .with('use', () => getUseBBoxByDataXform(elem as SVGUseElement))
      .with('text', () => getTextBBox(elem as SVGTextElement))
      .with('g', () => {
        if (elem.hasAttribute('data-textpath-g') && elem.querySelector(':scope > path[display="none"]')) {
          const label = elem.querySelector<SVGTextElement>(':scope > text[data-textpath]');

          if (label) return getTextBBox(label);
        }

        return measureDetached(elem as SVGGElement, (elem as SVGGElement).getBBox());
      })
      .otherwise(() => measureDetached(elem as SVGGraphicsElement, (elem as SVGGraphicsElement).getBBox()));
  } catch (error) {
    console.error('Error in getBBox for element', elem, error);
    try {
      bbox = (elem as SVGGraphicsElement).getBBox();
    } catch (error) {
      console.error('Error in getBBox fallback for element', elem, error);

      return { height: 0, width: 0, x: 0, y: 0 };
    }
  }

  const offset = withStroke ? getStrokeOffsetForBBox(elem) : 0;

  if (offset) {
    bbox.x -= offset;
    bbox.y -= offset;
    bbox.width += offset * 2;
    bbox.height += offset * 2;
  }

  if (!ignoreTransform) {
    const tlist = getTransformList(elem as SVGGraphicsElement);
    const svg = document.createElementNS(NS.SVG, 'svg');

    if (tlist) {
      let matrix = localMatrix ?? svg.createSVGMatrix();
      let lastRotationIdx = -1;

      if (ignoreRotation) {
        for (let i = 0; i < tlist.numberOfItems; i++) {
          if (tlist.getItem(i).type === 4) {
            lastRotationIdx = i;
            break;
          }
        }
      }

      // Include CSS placement when fitting a selection in the viewport.
      let rendered = Boolean(localMatrix);

      if (!rendered && !ignoreRotation && (withStroke || useShapeBounds) && hasRenderedTransform(elem)) {
        try {
          matrix = renderedLocalMatrix(elem);
          rendered = true;
        } catch {
          // Detached elements only have the attribute list available.
        }
      }

      // Ignore only the editor rotation. A leading translation still places the frame.
      for (let i = tlist.numberOfItems - 1; !rendered && i >= 0; i--) {
        if (i === lastRotationIdx) continue;

        matrix = tlist.getItem(i).matrix.multiply(matrix);
      }

      if (parentMatrix) matrix = parentMatrix.multiply(matrix);

      if (
        useShapeBounds &&
        tagName === 'g' &&
        (matrix.b ||
          matrix.c ||
          (withStroke && elem.querySelector(':scope > [stroke-width], :scope > [style*="stroke-width"]')) ||
          elem.querySelector(':scope > :is(line,ellipse,circle)[transform], :scope > [transform-origin]'))
      ) {
        const bounds = groupBounds(elem as SVGGElement, matrix, withStroke, offset);

        if (bounds) return bounds;
      }

      if (
        useShapeBounds &&
        (tagName === 'ellipse' || tagName === 'circle') &&
        (localMatrix || parentMatrix || tlist.numberOfItems)
      ) {
        return ellipseBounds(bbox, matrix, offset);
      }

      if (
        useShapeBounds &&
        tagName === 'rect' &&
        (matrix.b || matrix.c) &&
        (elem.hasAttribute('rx') || elem.hasAttribute('ry'))
      ) {
        const bounds = roundedRectBounds(elem as SVGRectElement, bbox, matrix, offset);

        if (bounds) return bounds;
      }

      if (useShapeBounds && tagName === 'line' && !ignoreRotation) {
        return lineBounds(
          elem as SVGLineElement,
          matrix,
          offset,
          elem.style.strokeLinecap || elem.getAttribute('stroke-linecap') || 'butt',
        );
      }

      if (useShapeBounds && tagName === 'path' && (matrix.b || matrix.c || miterLimit(elem, offset))) {
        const bounds = pathBounds(elem.getAttribute('d') ?? '', matrix, offset, miterLimit(elem, offset));

        if (bounds) return bounds;
      }

      // Both open and closed polylines attain their extrema at vertices.
      if (useShapeBounds && (tagName === 'polygon' || tagName === 'polyline') && (matrix.b || matrix.c)) {
        const { points } = elem as SVGPolygonElement | SVGPolylineElement;

        if (points.numberOfItems) return polygonBounds(points, matrix, offset);
      }

      const { maxX, maxY, minX, minY } = [
        [bbox.x, bbox.y],
        [bbox.x + bbox.width, bbox.y],
        [bbox.x, bbox.y + bbox.height],
        [bbox.x + bbox.width, bbox.y + bbox.height],
      ]
        .map((point) => {
          const svgPoint = svg.createSVGPoint();

          svgPoint.x = point[0];
          svgPoint.y = point[1];

          const transformedPoint = svgPoint.matrixTransform(matrix);

          return [transformedPoint.x, transformedPoint.y];
        })
        .reduce(
          (acc, point) => {
            const [x, y] = point;

            if (x < acc.minX) acc.minX = x;

            if (y < acc.minY) acc.minY = y;

            if (x > acc.maxX) acc.maxX = x;

            if (y > acc.maxY) acc.maxY = y;

            return acc;
          },
          { maxX: -Infinity, maxY: -Infinity, minX: Infinity, minY: Infinity },
        );

      bbox.x = minX;
      bbox.y = minY;
      bbox.width = maxX - minX;
      bbox.height = maxY - minY;
    }
  }

  return {
    height: bbox.height,
    width: bbox.width,
    x: bbox.x,
    y: bbox.y,
  };
};

export const getBBoxFromElements = (
  elems: SVGGraphicsElement[],
  getBBoxOptions?: GetBBoxOptions,
): { height: number; width: number; x: number; y: number } => {
  if (!elems.length) {
    return { height: 0, width: 0, x: 0, y: 0 };
  }

  const { maxX, maxY, minX, minY } = elems.reduce(
    (acc, elem) => {
      const bbox = getBBox(elem, getBBoxOptions);

      // If the element has no size, ignore it. (avoid min x and y to be 0)
      if (bbox.width === 0 && bbox.height === 0) return acc;

      if (bbox.x < acc.minX) acc.minX = bbox.x;

      if (bbox.y < acc.minY) acc.minY = bbox.y;

      if (bbox.x + bbox.width > acc.maxX) acc.maxX = bbox.x + bbox.width;

      if (bbox.y + bbox.height > acc.maxY) acc.maxY = bbox.y + bbox.height;

      return acc;
    },
    { maxX: -Infinity, maxY: -Infinity, minX: Infinity, minY: Infinity },
  );

  if (maxX === -Infinity || maxY === -Infinity || minX === Infinity || minY === Infinity) {
    return { height: 0, width: 0, x: 0, y: 0 };
  }

  return { height: maxY - minY, width: maxX - minX, x: minX, y: minY };
};
