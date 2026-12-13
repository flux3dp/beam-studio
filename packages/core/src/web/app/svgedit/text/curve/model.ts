import { SVGPathData } from 'svg-pathdata';

import NS from '@core/app/constants/namespaces';

export interface Curve {
  d: string;
  source?: SVGPathElement;
  transform?: string;
}

export const supportsCurve = (text: Element) =>
  text.localName === 'text' &&
  !!text.textContent?.trim() &&
  !text.matches('[data-textpath],[data-fit-text],[data-params-label],[data-verti="true"]') &&
  text.querySelectorAll('tspan').length <= 1;

export function measureText(text: SVGTextElement) {
  const advance = text.getComputedTextLength();
  const { x, y } = text.getStartPositionOfChar(0);
  const min = Math.max(1, Math.ceil((advance * 2.04) / Math.PI) / 10);

  return { advance, cx: x + advance / 2, cy: y, diameter: Math.max(Math.ceil(advance / 10), min), min };
}

export function arcCurve({ advance, cx, cy }: ReturnType<typeof measureText>, diameter: number, down: boolean): Curve {
  // Keep the guide close to the text even when the circle would extend far beyond the bed.
  const r = diameter * 5;
  const angle = Math.min(Math.PI / 2, (advance * 0.55) / r);
  const half = r * Math.sin(angle);
  const y = cy + (down ? -1 : 1) * r * (1 - Math.cos(angle));

  return { d: `M${cx - half} ${y} A${r} ${r} 0 0 ${down ? 0 : 1} ${cx + half} ${y}` };
}

// Use SVG transforms, not screen coordinates. Hidden layers have no reliable screen CTM.
export function matrixToCanvas(node: Element | null): DOMMatrix {
  const result = new DOMMatrix();

  for (let current = node; current && current.id !== 'svgcontent'; current = current.parentElement) {
    const list = (current as SVGGraphicsElement).transform?.baseVal;

    if (!list) continue;

    for (let i = list.numberOfItems - 1; i >= 0; i--) result.preMultiplySelf(list.getItem(i).matrix);
  }

  return result;
}

export const guideFrame = 'data-text-guide-frame';

function localTransform(value: null | string) {
  const node = document.createElementNS(NS.SVG, 'g');

  if (value) node.setAttribute('transform', value);

  return matrixToCanvas(node);
}

// Keep the coordinate system in which the guide was bound. Recomputing it
// from a resized label would undo that resize whenever the source is edited.
export function updateGuideFrame(group: SVGGElement, previous: null | string, current: DOMMatrix) {
  const id = group.querySelector('path[data-text-guide]')?.getAttribute('data-text-guide');

  if (!id) return;

  const frame = group.getAttribute(guideFrame);
  const parent = group.parentElement;
  const together = parent && !parent.matches('g.layer') && parent.contains(group.ownerDocument.getElementById(id));

  if (!together) {
    if (!frame) group.setAttribute(guideFrame, previous || 'matrix(1 0 0 1 0 0)');

    return;
  }

  if (!frame) return;

  // When both objects move together, apply the common delta exactly once.
  const delta = DOMMatrix.fromMatrix(current).multiply(localTransform(previous).inverse());
  const next = delta.multiply(localTransform(frame));

  if ([next.a, next.b, next.c, next.d, next.e, next.f].every(Number.isFinite)) {
    group.setAttribute(guideFrame, next.toString());
  }
}

export function pathCurve(path: SVGPathElement, parent: Element): Curve {
  const frame = parent.getAttribute(guideFrame);
  const canvas = frame ? matrixToCanvas(parent.parentElement).multiply(localTransform(frame)) : matrixToCanvas(parent);
  const matrix = canvas.inverse().multiply(matrixToCanvas(path));

  const data = path.getAttribute('d') ?? '';

  if (matrix.isIdentity) return { d: data, source: path };

  // Chromium does not consistently reflow text on transform-only changes to a hidden path.
  // Bake the mapping into the private copy while keeping the editable source untouched.
  const { a, b, c, d, e, f } = matrix;

  if (![a, b, c, d, e, f].every(Number.isFinite)) return { d: '', source: path };

  try {
    const mapped = new SVGPathData(data).toAbs().normalizeHVZ(false).matrix(a, b, c, d, e, f).round(100000).encode();

    return { d: mapped, source: path };
  } catch {
    return { d: '', source: path };
  }
}

export function makeCurveGroup(text: SVGTextElement, curve: Curve, guideId: string) {
  const group = document.createElementNS(NS.SVG, 'g');
  const guide = document.createElementNS(NS.SVG, 'path');
  const copy = text.cloneNode(false) as SVGTextElement;
  const label = document.createElementNS(NS.SVG, 'textPath');

  group.setAttribute('data-textpath-g', '1');

  if (curve.transform) group.setAttribute('transform', curve.transform);

  for (const key of ['data-object-name', 'data-ratiofixed', 'data-group-ids', 'data-group-angles']) {
    const value = copy.getAttribute(key);

    if (value) group.setAttribute(key, value);

    copy.removeAttribute(key);
  }
  guide.id = guideId;
  guide.setAttribute('d', curve.d);
  guide.setAttribute('display', 'none');
  guide.setAttribute('stroke', 'none');
  guide.setAttribute('fill', 'none');

  if (curve.source?.id) guide.setAttribute('data-text-guide', curve.source.id);

  for (const key of ['x', 'y']) {
    copy.setAttribute('data-orig' + key, text.getAttribute(key) || '0');
    copy.removeAttribute(key);
  }
  copy.removeAttribute('transform');
  copy.setAttribute('data-textpath', '1');
  copy.setAttribute('text-anchor', 'middle');
  label.setAttribute('startOffset', '50%');
  label.setAttribute('href', '#' + guideId);
  label.setAttribute('vector-effect', 'non-scaling-stroke');
  label.textContent = text.textContent;
  copy.append(label);
  group.append(guide, copy);

  return group;
}
