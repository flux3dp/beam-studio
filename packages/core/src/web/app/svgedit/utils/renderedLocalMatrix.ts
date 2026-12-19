export const hasRenderedTransform = (element: SVGElement) =>
  element.hasAttribute('transform-origin') || Boolean(element.style.transform || element.style.transformOrigin);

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
