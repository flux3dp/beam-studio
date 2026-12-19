export const hasIndividualTransform = (style: CSSStyleDeclaration) =>
  Boolean(style.rotate || style.translate || style.scale);

export const hasRenderedTransform = (element: SVGElement) =>
  element.hasAttribute('transform-origin') ||
  Boolean(element.style.transform || element.style.transformOrigin || hasIndividualTransform(element.style));

// Position and size expressed as CSS override the same SVG attributes. Keep
// such elements in their own coordinate system while moving or ungrouping.
export const hasInlineGeometry = (element: SVGElement) => {
  if (!element.hasAttribute('style')) return false;

  const { style } = element;

  return Boolean(
    style.width ||
      style.height ||
      ['x', 'y', 'cx', 'cy', 'r', 'rx', 'ry', 'd'].some((attr) => style.getPropertyValue(attr)),
  );
};

// Transfer the rendered frame to an SVG transform exactly once. An inline
// transform would override it, and an explicit pivot would offset it again.
export function placementAttributes(element: SVGElement, prefix: string, { a, b, c, d, e, f }: DOMMatrix) {
  const attrs: Record<string, null | string> = {
    transform: `${prefix} matrix(${a} ${b} ${c} ${d} ${e} ${f})`,
    'transform-origin': null,
  };

  if (element.style.transform || element.style.transformOrigin || hasIndividualTransform(element.style)) {
    const style = document.createElement('span').style;

    style.cssText = element.style.cssText;
    style.removeProperty('transform');
    style.removeProperty('transform-origin');
    style.removeProperty('transform-box');
    style.removeProperty('translate');
    style.removeProperty('rotate');
    style.removeProperty('scale');
    attrs.style = style.cssText || null;
  }

  return attrs;
}

// SVGTransformList omits CSS transforms, motion paths and the transform
// reference point. Cancel the parent mapping to get the node's local matrix,
// independent of canvas zoom. Call only when a rendered transform is needed.
export function renderedLocalMatrix(element: SVGElement) {
  const parent = element.parentElement as unknown as null | SVGGraphicsElement;
  const outer = parent?.getScreenCTM?.();
  const inner = (element as SVGGraphicsElement).getScreenCTM?.();

  if (!outer || !inner || outer.is2D === false || inner.is2D === false) throw new Error('Missing 2D SVG transform');

  const matrix = outer.inverse().multiply(inner);
  const { a, b, c, d, e, f } = matrix;

  if (![a, b, c, d, e, f].every(Number.isFinite) || a * d === b * c) throw new Error('Invalid SVG transform');

  return matrix;
}
