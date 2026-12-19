import { hasRenderedTransform, renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';
import type { AttributeMap } from '@core/helpers/element/attribute';

// Fontkit returns glyphs in the text element's local coordinates. A new path
// needs the same presentation, without carrying text-only CSS or handlers.
export function outlinePresentation(text: SVGTextElement, transform: null | string, fromGhost: boolean) {
  const attributes: AttributeMap = {};
  const { style } = text;
  let keepFrame = false;

  for (const key of ['opacity', 'visibility', 'display', 'stroke-opacity', 'fill-opacity']) {
    const value = style.getPropertyValue(key) || text.getAttribute(key);

    if (value) attributes[key] = value;
  }

  for (const key of ['clip-path', 'mask', 'filter']) {
    const value = style.getPropertyValue(key) || text.getAttribute(key);

    if (value && /^url\(\s*(['"]?)#[^'")\s]+\1\s*\)$/i.test(value.trim())) {
      attributes[key] = value;
      keepFrame = true;
    }
  }

  // FluxSVG supplies an independent frame and offset. For local outlines
  // replace the SVG transform list with the rendered matrix exactly once.
  if (!fromGhost && hasRenderedTransform(text)) {
    const { a, b, c, d, e, f } = renderedLocalMatrix(text);

    attributes.transform = `matrix(${a} ${b} ${c} ${d} ${e} ${f})`;
    keepFrame = true;
  } else if (transform) {
    attributes.transform = transform;
  }

  return { attributes, keepFrame };
}
