export function copyPathMetadata(source: Element, target: Element) {
  for (const attr of ['data-object-name', 'data-ratiofixed']) {
    const value = source.getAttribute(attr);

    if (value !== null) target.setAttribute(attr, value);
  }
}

// Traverse nested groups without creating separate undo transactions.
export function* groupLeaves(elements: ArrayLike<Element>): Generator<Element> {
  for (const elem of Array.from(elements)) {
    if (!elem) break;

    if (elem.tagName === 'g') yield* groupLeaves(elem.children);
    else yield elem;
  }
}

// The simplifier mutates the path in place. Return the undo value only if it changed.
export function simplifyForHistory(element: SVGElement, simplify: (elem: SVGElement) => string) {
  const before = element.getAttribute('d');

  if (!before) return null;

  const after = simplify(element);

  if (!after) element.setAttribute('d', before);

  return after && after !== before ? before : null;
}

const paintAttributes = [
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linejoin',
  'stroke-linecap',
  'stroke-opacity',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'visibility',
];

// Resolve declarations on the source once. Do not force a style or layout flush per child.
export function declaredPaint(source: SVGElement): Record<string, string> {
  const result: Record<string, string> = {};
  const style = source.hasAttribute('style') ? source.style : undefined;

  for (const key of paintAttributes) {
    const value = style?.getPropertyValue(key) || source.getAttribute(key);

    if (value && value !== 'inherit') result[key] = value;
  }

  return result;
}

// SVG opacity is a non-inherited presentation property. Inline CSS wins
// over an attribute. Read it locally without forcing a style recalculation.
export function declaredOpacity(element: SVGElement): number {
  const raw = element.style?.opacity || element.getAttribute('opacity');

  if (!raw) return 1;

  const value = raw.endsWith('%') ? Number(raw.slice(0, -1)) / 100 : Number(raw);

  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
}
