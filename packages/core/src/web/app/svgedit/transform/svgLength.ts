// Numeric attributes need no layout. Ask SVG to resolve only lengths with a unit
// so panel edits use the same coordinates as the drawing, including pt and cm.
export const svgLength = (element: Element, key: string, fallback?: string): number => {
  const attr = fallback && !element.hasAttribute(key) ? fallback : key;
  const value = Number(element.getAttribute(attr));

  if (Number.isFinite(value)) return value;

  return (element as unknown as Record<string, SVGAnimatedLength>)[attr]?.baseVal?.value ?? 0;
};
