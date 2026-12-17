import { outlineGlyphs } from '../text/outlineGlyphs';

const spanAttributes = new Set(['id', 'x', 'y', 'dx', 'dy', 'textLength', 'lengthAdjust', 'data-wrapped']);

// Work on the displayed element: fontkit reads per-character positions from live tspans.
// Unlike the canvas Convert to Path action this produces no document or history changes.
export async function outlineText(el: SVGElement): Promise<string> {
  const spans = Array.from(el.children);

  if (
    !spans.length ||
    el.hasAttribute('rotate') ||
    spans.some(
      (span) =>
        span.localName !== 'tspan' ||
        span.children.length ||
        span.getAttribute('lengthAdjust') === 'spacingAndGlyphs' ||
        span
          .getAttributeNames()
          .some(
            (attr) =>
              !spanAttributes.has(attr) &&
              !(
                attr === 'letter-spacing' &&
                span.getAttribute(attr) === '0' &&
                el.getAttribute('data-verti') === 'true'
              ) &&
              !(
                attr === 'vector-effect' &&
                span.getAttribute(attr) === 'non-scaling-stroke' &&
                el.getAttribute(attr) === 'non-scaling-stroke'
              ),
          ),
    )
  ) {
    throw new Error('Unsupported text layout');
  }

  return outlineGlyphs(el);
}
