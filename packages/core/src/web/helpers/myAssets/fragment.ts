/**
 * The small vector representation saved artwork is kept in: plain shapes and groups of them,
 * with geometry, transforms, fill and stroke, and nothing that refers outside the fragment.
 * Capture builds it from canvas elements (dropping ids, data attributes and editor state);
 * reading checks a stored fragment again, strictly, before anything of it reaches the canvas.
 */
import NS from '@core/app/constants/namespaces';
import { dashArray, dashOffset, readDashOffset, readPattern } from '@core/app/svgedit/dashes/pattern';
import { renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';
import { isTransparentPaint } from '@core/helpers/color/isTransparentPaint';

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

// Snapshot only properties admitted by the fragment format. Inline styles
// take precedence over presentation attributes, but no CSS enters storage.
function copyInlineStyle(source: SVGElement, target: SVGElement) {
  const { style, tagName } = source;

  // Effects cannot be represented by a stored fragment, even when CSS
  // uses a self-contained shape such as inset() rather than a URL.
  if (
    (style.clipPath && style.clipPath !== 'none') ||
    (style.filter && style.filter !== 'none') ||
    (style.maskImage && style.maskImage !== 'none') ||
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.visibility === 'collapse'
  ) {
    return false;
  }

  const transform =
    source.hasAttribute('transform-origin') ||
    source.hasAttribute('transform-box') ||
    style.transform ||
    style.transformOrigin ||
    style.transformBox ||
    style.translate ||
    style.scale ||
    style.rotate ||
    style.offsetPath;

  if (transform) {
    try {
      const { a, b, c, d, e, f } = renderedLocalMatrix(source);

      target.setAttribute('transform', `matrix(${a} ${b} ${c} ${d} ${e} ${f})`);
    } catch {
      return false;
    }
  }

  for (let i = 0; i < style.length; i++) {
    const name = style.item(i);

    if (
      name === 'transform' ||
      (!SHAPE_ATTRIBUTES[tagName].includes(name) && !Object.hasOwn(PRESENTATION_VALIDATORS, name))
    ) {
      continue;
    }

    const value = style.getPropertyValue(name);

    if (!isValidAttribute(tagName, name, value)) return false;

    // The editor's numeric geometry and dash fields use SVG user units.
    target.setAttribute(name, value.replace(/px\b/gi, ''));
  }

  return true;
}

// Store physical dash lengths so both preview and output work without the
// original pathLength calibration. Only calibrated, dashed geometry needs measurement.
function resolveDashScale(source: Element, element: Element) {
  if (!source.hasAttribute('pathLength') || !element.hasAttribute(dashArray)) return true;

  const pattern = readPattern(element);

  if (!pattern.length) return true;

  const length = Number(source.getAttribute('pathLength'));

  if (!(length > 0) || typeof (source as SVGGeometryElement).getTotalLength !== 'function') return false;

  const scale = (source as SVGGeometryElement).getTotalLength() / length;
  const scaled = pattern.map((value) => value * scale);
  const offset = readDashOffset(element) * scale;

  if (!(scale > 0) || !Number.isFinite(offset) || !scaled.every(Number.isFinite)) return false;

  element.setAttribute(dashArray, scaled.join(' '));

  if (element.hasAttribute(dashOffset)) element.setAttribute(dashOffset, String(offset));

  return true;
}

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

  let styled = false;

  for (const { name, value } of Array.from(source.attributes)) {
    // Object labels are plain metadata. They never enter the stored fragment.
    if (name === 'data-object-name') continue;

    if (isDependency(name, value)) return { issue: 'unsupported' };

    if (
      name === 'transform-origin' ||
      name === 'transform-box' ||
      (name === 'style' && value !== 'pointer-events:inherit')
    ) {
      styled = true;
    }

    if (name === 'visibility') {
      if (/^(hidden|collapse)$/i.test(value.trim())) return { issue: 'unsupported' };
    } else if (SHAPE_ATTRIBUTES[tag].includes(name) || name in PRESENTATION_VALIDATORS) {
      if (!isValidAttribute(tag, name, value)) return { issue: 'unsupported' };

      element.setAttribute(name, value);
    }
    // anything else (ids, classes, data-*, editor state) stays behind
  }

  if (styled && !copyInlineStyle(source as SVGElement, element)) return { issue: 'unsupported' };

  if (tag === 'path' && !element.getAttribute('d')) return { issue: 'unsupported' };

  if (!resolveDashScale(source, element)) return { issue: 'unsupported' };

  // Do not let recolouring turn an alpha-zero fill or stroke into a solid mark.
  for (const key of ['fill', 'stroke']) {
    const paint = element.getAttribute(key);

    if (paint !== 'none' && isTransparentPaint(paint)) {
      element.setAttribute(key, 'none');
    }
  }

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
