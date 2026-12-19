// convertPath expands implicit lines and normalizes all commands to absolute coordinates.
export const drawingSubpaths = (absolute: string) => absolute.split('M').filter((part) => /[LHVCSQTA]/i.test(part));

// The original stays intact for undo and for paths that cannot be split.
// Each contour retains the source coordinate system, including its exact pivot.
export const subpathAttributes = (source: SVGElement) => {
  const attrs: Record<string, string> = {
    fill: source.getAttribute('fill') || 'none',
    'fill-opacity': source.getAttribute('fill-opacity') || '0',
    stroke: source.getAttribute('stroke') || '#333333',
    'stroke-opacity': source.getAttribute('stroke-opacity') || '1',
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
    const value = source.getAttribute(key);

    if (value !== null) attrs[key] = value;
  }

  return attrs;
};

// All insert commands use the same live anchor so redo preserves paint order.
export const placeSubpath = (source: SVGElement, child: SVGPathElement) => {
  source.parentNode!.insertBefore(child, source);
};
