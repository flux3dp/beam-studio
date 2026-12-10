/**
 * The small vector representation saved artwork is kept in: plain shapes and groups of them,
 * with geometry, transforms, fill and stroke, and nothing that refers outside the fragment.
 * Capture builds it from canvas elements (dropping ids, data attributes and editor state);
 * reading checks a stored fragment again, strictly, before anything of it reaches the canvas.
 */
import NS from '@core/app/constants/namespaces';

const SHAPE_ATTRIBUTES: Record<string, ReadonlyArray<string>> = {
  circle: ['cx', 'cy', 'r'],
  ellipse: ['cx', 'cy', 'rx', 'ry'],
  g: [],
  line: ['x1', 'y1', 'x2', 'y2'],
  path: ['d'],
  polygon: ['points'],
  polyline: ['points'],
  rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
};

export const SUPPORTED_TAGS = Object.keys(SHAPE_ATTRIBUTES);

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(px)?$/i;
const isNumber = (value: string): boolean => NUMBER.test(value.trim()) && Number.isFinite(Number.parseFloat(value));
const COLOR = /^(none|currentColor|transparent|#[\da-f]{3,8}|rgba?\(\s*[\d.%\s,/]+\)|[a-z]+)$/i;
const TRANSFORM_FUNCTIONS = new Set(['matrix', 'rotate', 'scale', 'skewX', 'skewY', 'translate']);

export const isTransform = (value: string): boolean => {
  if (!/^[\w\s.,()+-]*$/.test(value)) return false;

  const functions = Array.from(value.matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g));
  const rest = value.replace(/([a-zA-Z]+)\s*\(([^)]*)\)/g, '').replace(/[\s,]/g, '');

  return (
    rest === '' &&
    functions.every(
      ([, name, args]) =>
        TRANSFORM_FUNCTIONS.has(name) &&
        args
          .split(/[\s,]+/)
          .filter(Boolean)
          .every(isNumber),
    )
  );
};

const PRESENTATION_VALIDATORS: Record<string, (value: string) => boolean> = {
  'clip-rule': (value) => /^(nonzero|evenodd)$/.test(value),
  fill: (value) => COLOR.test(value.trim()),
  'fill-opacity': isNumber,
  'fill-rule': (value) => /^(nonzero|evenodd)$/.test(value),
  opacity: isNumber,
  stroke: (value) => COLOR.test(value.trim()),
  'stroke-dasharray': (value) =>
    value === 'none' ||
    value
      .split(/[\s,]+/)
      .filter(Boolean)
      .every(isNumber),
  'stroke-dashoffset': isNumber,
  'stroke-linecap': (value) => /^(butt|round|square)$/.test(value),
  'stroke-linejoin': (value) => /^(miter|round|bevel|arcs|miter-clip)$/.test(value),
  'stroke-miterlimit': isNumber,
  'stroke-opacity': isNumber,
  'stroke-width': isNumber,
  transform: isTransform,
  'vector-effect': (value) => /^(none|non-scaling-stroke)$/.test(value),
};

const GEOMETRY_VALIDATORS: Record<string, (value: string) => boolean> = {
  // path commands and numbers only: no NaN, no Infinity, no references
  d: (value) => /^[MmZzLlHhVvCcSsQqTtAa\d\s.,eE+-]*$/.test(value) && /\d/.test(value),
  points: (value) =>
    /^[\d\s.,eE+-]*$/.test(value) &&
    value
      .split(/[\s,]+/)
      .filter(Boolean)
      .every(isNumber),
};

const isValidAttribute = (tag: string, name: string, value: string): boolean => {
  if (SHAPE_ATTRIBUTES[tag]?.includes(name)) return (GEOMETRY_VALIDATORS[name] ?? isNumber)(value);

  return PRESENTATION_VALIDATORS[name]?.(value) ?? false;
};

/** What makes a selection impossible to keep as a fragment */
export type FragmentIssue = 'protected' | 'text' | 'unsupported';

/** Attributes that make the shape depend on something outside it, or run something */
const isDependency = (name: string, value: string): boolean =>
  /^on/i.test(name) ||
  /(^|:)href$/i.test(name) ||
  ['clip-path', 'filter', 'marker-end', 'marker-mid', 'marker-start', 'mask'].includes(name) ||
  /url\s*\(|javascript:|expression\s*\(/i.test(value);

const TEXT_TAGS = new Set(['text', 'textPath', 'tspan']);
/** Content-free elements an imported shape may carry; they are left out */
const SKIPPED_TAGS = new Set(['desc', 'metadata', 'title']);

/**
 * Builds the fragment of one canvas element, or says why it cannot be one. Text, images,
 * symbols and uses, anything with defs references, effects or scripts, and hidden content are
 * refused as a whole.
 */
export const toFragmentElement = (source: Element): { element: Element } | { issue: FragmentIssue } => {
  const tag = source.tagName;

  if (TEXT_TAGS.has(tag)) return { issue: 'text' };

  if (!SUPPORTED_TAGS.includes(tag) || source.namespaceURI !== NS.SVG) return { issue: 'unsupported' };

  // a text-on-path group is text, whatever it holds
  if (source.getAttribute('data-textpath-g')) return { issue: 'text' };

  if (source.getAttribute('data-pass-through') || source.getAttribute('display') === 'none') {
    return { issue: 'unsupported' };
  }

  const element = document.createElementNS(NS.SVG, tag);

  for (const { name, value } of Array.from(source.attributes)) {
    if (isDependency(name, value)) return { issue: 'unsupported' };

    if (name === 'style' || name === 'visibility') {
      if (/hidden|display\s*:\s*none/i.test(value)) return { issue: 'unsupported' };
    } else if (SHAPE_ATTRIBUTES[tag].includes(name) || name in PRESENTATION_VALIDATORS) {
      if (!isValidAttribute(tag, name, value)) return { issue: 'unsupported' };

      element.setAttribute(name, value);
    }
    // anything else (ids, classes, data-*, editor state) stays behind
  }

  if (tag === 'path' && !element.getAttribute('d')) return { issue: 'unsupported' };

  for (const child of Array.from(source.children)) {
    if (!SKIPPED_TAGS.has(child.tagName)) {
      if (tag !== 'g') return { issue: 'unsupported' };

      const result = toFragmentElement(child);

      if ('issue' in result) return result;

      element.appendChild(result.element);
    }
  }

  return { element };
};

/** Encoded (UTF-8) size of a string, in bytes */
export const utf8Length = (text: string): number => {
  let bytes = 0;

  for (const char of text) {
    const code = char.codePointAt(0)!;

    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }

  return bytes;
};

export const serializeFragment = (element: Element): string => new XMLSerializer().serializeToString(element);

const isValidStoredElement = (element: Element): boolean => {
  const tag = element.tagName;

  if (element.namespaceURI !== NS.SVG || !SUPPORTED_TAGS.includes(tag)) return false;

  if (tag !== 'g' && element.children.length > 0) return false;

  const attributesValid = Array.from(element.attributes).every(
    ({ name, value }) => (name === 'xmlns' && value === NS.SVG) || isValidAttribute(tag, name, value),
  );

  return attributesValid && Array.from(element.children).every(isValidStoredElement);
};

/**
 * Reads a stored fragment back into a detached element of this document, or null when it is not
 * exactly the representation capture writes.
 */
export const parseFragment = (markup: string): null | SVGElement => {
  const doc = new DOMParser().parseFromString(`<svg xmlns="${NS.SVG}">${markup}</svg>`, 'image/svg+xml');
  const root = doc.documentElement;

  if (root.querySelector('parsererror') || root.tagName !== 'svg' || root.children.length !== 1) return null;

  const element = root.children[0];

  // stray text between elements is no part of the representation either
  const hasText = (node: Node): boolean =>
    Array.from(node.childNodes).some(
      (child) => (child.nodeType === Node.TEXT_NODE && child.textContent?.trim()) || hasText(child),
    );

  if (!isValidStoredElement(element) || hasText(root)) return null;

  return document.importNode(element, true) as SVGElement;
};
