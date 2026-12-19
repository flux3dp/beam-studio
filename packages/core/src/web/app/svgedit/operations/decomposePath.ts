import { commonDashes } from '../dashes/pattern';
import { renderedLocalMatrix } from '../utils/renderedLocalMatrix';

// convertPath expands implicit lines and normalizes all commands to absolute coordinates.
export const drawingSubpaths = (absolute: string) => absolute.split('M').filter((part) => /[LHVCSQTA]/i.test(part));

// The original stays intact for undo and for paths that cannot be split.
// Each contour retains the source coordinate system, including its exact pivot.
export const subpathAttributes = (source: SVGElement) => {
  const attrs: Record<string, string> = {
    fill: source.style.fill || source.getAttribute('fill') || 'none',
    'fill-opacity': source.style.fillOpacity || source.getAttribute('fill-opacity') || '1',
    stroke: source.style.stroke || source.getAttribute('stroke') || '#333333',
    'stroke-opacity': source.style.strokeOpacity || source.getAttribute('stroke-opacity') || '1',
    transform: source.getAttribute('transform') ?? '',
    'vector-effect': 'non-scaling-stroke',
  };

  for (const key of [
    'opacity',
    'transform-origin',
    'stroke-dasharray',
    'stroke-dashoffset',
    'stroke-linecap',
    'stroke-linejoin',
    'stroke-width',
  ]) {
    const value = source.style.getPropertyValue(key) || source.getAttribute(key);

    if (value !== null) attrs[key] = value;
  }

  if (source.hasAttribute('pathLength')) Object.assign(attrs, commonDashes([source]));

  // Percentages depend on the unsplit path. Freeze that placement before
  // the individual contours acquire their own reference boxes.
  const style = source.style;

  if (
    style.transform ||
    style.transformBox ||
    style.rotate ||
    style.scale ||
    style.translate ||
    attrs['transform-origin']?.includes('%')
  ) {
    const { a, b, c, d, e, f } = renderedLocalMatrix(source);

    attrs.transform = 'matrix(' + [a, b, c, d, e, f].join(' ') + ')';
    delete attrs['transform-origin'];
  }

  return attrs;
};

// All insert commands use the same live anchor so redo preserves paint order.
export const placeSubpath = (source: SVGElement, child: SVGPathElement) => {
  source.parentNode!.insertBefore(child, source);
};
