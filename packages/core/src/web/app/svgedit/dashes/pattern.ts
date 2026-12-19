import type ISVGPathElement from '@core/interfaces/ISVGPathElement';

export const dashArray = 'stroke-dasharray';
export const dashOffset = 'stroke-dashoffset';
export const dashShapes = 'path,rect,circle,ellipse,line,polyline,polygon';
export const dashedShapeSelector = `:is(${dashShapes})[${dashArray}]:not([stroke-dasharray="none"])`;
export const dashed = [20, 10];
export const dotted = [1, 10];

// SVG user units and px are equivalent. Reject other units rather than dropping them.
function lengthInPixels(raw: string) {
  const value = /px$/i.test(raw) ? raw.slice(0, -2) : raw;

  return value ? Number(value) : Number.NaN;
}

function dashValue(elem: Element, name: string) {
  const inline = elem.hasAttribute('style') && (elem as SVGElement).style.getPropertyValue(name);

  return (inline || elem.getAttribute(name))?.trim();
}

export const readDashOffset = (elem: Element) => lengthInPixels(dashValue(elem, dashOffset) || '0');

export function readPattern(element: Element): number[] {
  const raw = dashValue(element, dashArray);

  if (!raw || raw === 'none') return [];

  const values = raw.split(/[\s,]+/).map(lengthInPixels);

  if (values.some((n) => !Number.isFinite(n) || n < 0) || !values.some(Boolean)) return [];

  return values.length % 2 ? [...values, ...values] : values;
}

export function hasDashedShapes(root: Element): boolean {
  return Array.from(root.querySelectorAll(dashedShapeSelector)).some((elem) => readPattern(elem).length > 0);
}

/** A zero-length SVG dot has no laser travel. Borrow at most 0.1 mm from its gap. */
export function cuttingPattern(values: number[]): number[] {
  const result = [...values];

  for (let i = 0; i < result.length; i += 2) {
    if (result[i] === 0) {
      result[i] = Math.min(1, result[i + 1] / 2);
      result[i + 1] -= result[i];
    }
  }

  return result;
}

export function hasComplexPath(element: Element): boolean {
  if (element.tagName !== 'path') return false;

  const segments = (element as ISVGPathElement).pathSegList;
  let count = 0;

  for (let i = 0; i < segments.numberOfItems; i += 1) {
    if (segments.getItem(i).pathSegType !== 1 && ++count > 1000) return true;
  }

  return false;
}

export function commonDashes(elements: Element[]): Record<string, string> {
  if (!elements.length) return {};

  const pattern = readPattern(elements[0]).join(' ');
  const phase = readDashOffset(elements[0]);

  if (!pattern || !Number.isFinite(phase)) return {};

  for (const element of elements.slice(1)) {
    if (readPattern(element).join(' ') !== pattern || readDashOffset(element) !== phase) return {};
  }

  return phase ? { [dashArray]: pattern, [dashOffset]: String(phase) } : { [dashArray]: pattern };
}
