import { CanvasElements } from '@core/app/constants/canvasElements';

import { dashArray, dashOffset } from '../dashes/pattern';
import changeAttribute from '../history/changeAttribute';

export function canFillShape(elem: Element): boolean {
  if (elem.tagName !== 'polyline') return CanvasElements.fillableElems.includes(elem.tagName);

  const { points } = elem as SVGPolylineElement;

  if (!points || points.numberOfItems < 4) return false;

  const first = points.getItem(0);
  const last = points.getItem(points.numberOfItems - 1);

  return first.x === last.x && first.y === last.y;
}

export function getPaint(elem: Element, key: 'fill' | 'fill-opacity' | 'stroke' | 'stroke-opacity' | 'stroke-width') {
  let current: Element | null = elem;

  while (current) {
    const inline = current.hasAttribute('style') && (current as SVGElement).style.getPropertyValue(key);
    const value = inline || current.getAttribute(key);

    if (value && value !== 'inherit') return value;

    current = current.parentElement;

    if (current?.localName !== 'g' || current.classList.contains('layer')) break;
  }

  return null;
}

function inheritsDashes(elem: SVGElement) {
  for (let group = elem.parentElement; group?.tagName === 'g'; group = group.parentElement) {
    const dash = (group.hasAttribute('style') && group.style.strokeDasharray) || group.getAttribute(dashArray);

    if (dash && dash !== 'inherit') return dash !== 'none';
  }

  return false;
}

// Keep history atomic per leaf. Reading declarations avoids a computed-style flush during bulk edits.
export function infillAttributes(elem: SVGElement, color: string, filled: boolean) {
  const attrs: Record<string, null | string> = filled
    ? { fill: color, 'fill-opacity': '1' }
    : { fill: 'none', 'fill-opacity': '0', stroke: color };

  if (filled) {
    attrs[dashArray] = inheritsDashes(elem) ? 'none' : null;
    attrs[dashOffset] = null;
  } else {
    // A filled shape can suppress its stroke. Restore only declarations
    // that would make the newly exposed outline invisible.
    for (const key of ['stroke-width', 'stroke-opacity'] as const) {
      if (Number.parseFloat(getPaint(elem, key) ?? '1') === 0) attrs[key] = '1';
    }
  }

  if (elem.hasAttribute('style')) {
    const style = elem.style;
    const keys = Object.keys(attrs).filter((key) => style.getPropertyValue(key));

    if (keys.length) {
      const copy = document.createElement('span').style;

      copy.cssText = style.cssText;
      for (const key of keys) copy.removeProperty(key);
      attrs.style = copy.cssText || null;
    }
  }

  return attrs;
}

export function changeInfill(elem: SVGElement, color: string, filled: boolean) {
  return changeAttribute(elem, infillAttributes(elem, color, filled));
}
