// The original stays intact for undo and for paths that cannot be split.
// The selection inherits the rotation as a whole after its children are created.
export const subpathAttributes = (source: SVGElement) => {
  const transform = source.getAttribute('transform') ?? '';
  const attrs: Record<string, string> = {
    fill: source.getAttribute('fill') || 'none',
    'fill-opacity': source.getAttribute('fill-opacity') || '0',
    stroke: source.getAttribute('stroke') || '#333333',
    'stroke-opacity': source.getAttribute('stroke-opacity') || '1',
    transform: transform.replace(/^\s*rotate\([^)]*\)\s*/, ''),
    'vector-effect': 'non-scaling-stroke',
  };

  for (const key of ['stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-width']) {
    const value = source.getAttribute(key);

    if (value !== null) attrs[key] = value;
  }

  return attrs;
};

// All insert commands use the same live anchor so redo preserves paint order.
export const placeSubpath = (source: SVGElement, child: SVGPathElement) => {
  source.parentNode!.insertBefore(child, source);
};
