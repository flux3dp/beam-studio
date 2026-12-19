import paper from 'paper';

import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import type { BooleanMode, Operand, Request } from '@core/helpers/swiftray-boolean/engine';

import { elementMatrix, shapePath } from '../dashes/geometry';
import { renderedLocalMatrix } from '../utils/renderedLocalMatrix';

import { getArrangeSelection } from './arrangeSelection';

// Mirror ungroupTempGroup's last-to-first reinsertion and SelectionManager's
// document order. A shift-click can put the back object last in the temp group.
function stackingOrder(group: SVGElement): SVGElement[] {
  const members = getArrangeSelection(group) as SVGElement[];
  const layers = new Map<SVGGElement, SVGElement[]>();

  for (const member of members) {
    const layer = getObjectLayer(member)?.elem;

    if (!layer) return members;

    if (!layers.has(layer)) layers.set(layer, []);

    layers.get(layer)!.push(member);
  }

  const ordered = [...layers.keys()].sort((a, b) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  );

  return ordered.flatMap((layer) => {
    const selected = layers.get(layer)!;

    if (selected.length === 1) return selected;

    // Link nodes by predecessor. This keeps repeated insert-before operations
    // linear even in a drawing with thousands of selected shapes.
    const tail = layer as Element;
    const before = new Map<Element, Element>();
    const children = Array.from(layer.children);
    const byId = new Map(children.map((child) => [child.id, child]));
    let last: Element | undefined;

    for (const child of [...children, tail]) {
      if (last) before.set(child, last);

      last = child;
    }

    const selectedSet = new Set<Element>(selected);

    for (const item of selected.reverse()) {
      const next = item.getAttribute('data-next-sibling');
      const target = (next && byId.get(next)) || tail;
      const previous = before.get(target);

      if (previous) before.set(item, previous);

      before.set(target, item);
      byId.set(item.id, item);
    }

    const order: SVGElement[] = [];

    for (let el = before.get(tail); el; el = before.get(el)) {
      if (selectedSet.has(el)) order.push(el as SVGElement);
    }

    return order.reverse();
  });
}

// Both engines need the effective SVG corner radii. Keep ordinary operands
// on the no-clone path and never write resolved values back to the artwork.
function withCorners(el: SVGElement): SVGElement {
  if (el.localName !== 'rect') return el;

  const x = el.style.getPropertyValue('rx');
  const y = el.style.getPropertyValue('ry');

  if (!x && !y) return el;

  const rect = el.cloneNode(true) as SVGRectElement;

  if (x) rect.setAttribute('rx', x);

  if (y) rect.setAttribute('ry', y);

  return rect;
}

function needsRenderedTransform(el: SVGElement) {
  return el.style.transform || el.style.transformOrigin || el.hasAttribute('transform-origin');
}

export function paperOperand(el: SVGElement) {
  let operand = withCorners(el);

  if (el.localName === 'path' && el.style.getPropertyValue('d')) {
    operand = el.cloneNode(true) as SVGElement;
    operand.setAttribute('d', shapePath(el));
    operand.style.removeProperty('d');
  }

  if (needsRenderedTransform(el)) {
    const { a, b, c, d, e, f } = renderedLocalMatrix(el);

    if (operand === el) operand = el.cloneNode(true) as SVGElement;

    operand.style.removeProperty('transform');
    operand.style.removeProperty('transform-origin');
    operand.removeAttribute('transform-origin');
    operand.setAttribute('transform', `matrix(${a} ${b} ${c} ${d} ${e} ${f})`);
  }

  if (operand.localName === 'rect') {
    // Paper imports an omitted radius as zero instead of mirroring the other.
    const rx = operand.getAttribute('rx');
    const ry = operand.getAttribute('ry');

    if (Boolean(rx) !== Boolean(ry)) {
      if (operand === el) operand = el.cloneNode(true) as SVGElement;

      operand.setAttribute(rx ? 'ry' : 'rx', (rx || ry)!);
    }
  }

  return operand;
}

export function captureBoolean(group: SVGElement, mode: BooleanMode) {
  if (!group.matches('g[data-tempgroup="true"]') || group.style.transform) return null;

  const elements = stackingOrder(group);

  if (elements.length < 2 || (mode === 'diff' && elements.length !== 2)) return null;

  const parent = elementMatrix(group, new paper.Matrix());
  const operands: Operand[] = [];

  for (const element of [elements[0], ...elements.slice(1).reverse()]) {
    if (!element.matches('path,rect,polygon,ellipse,circle,polyline') || needsRenderedTransform(element)) return null;

    const d = shapePath(withCorners(element));

    if (!d) return null;

    const { a, b, c, d: sy, tx, ty } = elementMatrix(element, parent);
    const rule = element.style.fillRule || element.getAttribute('fill-rule') || getComputedStyle(element).fillRule;

    operands.push({ d, evenOdd: rule === 'evenodd', matrix: [a, b, c, sy, tx, ty] });
  }

  const request: Request = { mode, operands };

  return { elements, request };
}
