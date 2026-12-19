import { SVGPathData } from 'svg-pathdata';

import NS from '@core/app/constants/namespaces';
import { hasRenderedTransform, renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';

export interface Curve {
  d: string;
  length?: number;
  source?: SVGGeometryElement;
  start?: number;
  transform?: string;
  wrap?: boolean;
}

function labelText(text: Element) {
  if (!text.firstElementChild) return text.textContent;

  let label = '';

  for (const child of text.childNodes) {
    if (child.nodeType === Node.TEXT_NODE || child.nodeName === 'tspan') label += child.textContent;
  }

  return label;
}

export const supportsCurve = (text: Element) =>
  text.localName === 'text' &&
  !!labelText(text)?.trim() &&
  !text.matches('[data-textpath],[data-fit-text],[data-params-label],[data-verti="true"]') &&
  text.querySelectorAll('tspan').length <= 1;

export function measureText(text: SVGTextElement) {
  const advance = text.getComputedTextLength();
  const { x, y } = text.getStartPositionOfChar(0);
  // Text length is unsigned. For a right-to-left run the first character
  // starts at the right end of the baseline.
  const count = text.getNumberOfChars?.();
  const end = count ? text.getEndPositionOfChar(count - 1).x : x + advance;
  const cx = x + (end < x ? -advance : advance) / 2;
  const min = Math.max(1, Math.ceil(advance / Math.PI) / 10);

  return { advance, cx, cy: y, diameter: Math.max(Math.ceil(advance / 10), min), min };
}

export function arcCurve(
  { advance, cx, cy, min }: ReturnType<typeof measureText>,
  diameter: number,
  down: boolean,
): Curve {
  // Keep the guide close to the text even when the circle would extend far beyond the bed.
  const r = diameter * 5;
  const angle = diameter === min ? Math.PI : Math.min(Math.PI, (advance * 0.55) / r);
  const half = angle === Math.PI ? 0 : r * Math.sin(angle);
  const y = cy + (down ? -1 : 1) * r * (1 - Math.cos(angle));

  const arc = `A${r} ${r} 0 0 ${down ? 0 : 1}`;
  // An SVG arc whose two endpoints coincide draws nothing. Split long arcs at the baseline.
  const middle = angle > Math.PI / 2 ? ` ${arc} ${cx} ${cy}` : '';

  const d = `M${cx - half} ${y}${middle} ${arc} ${cx + half} ${y}`;

  // Like a picked closed guide, a full circle needs a second lap for labels
  // crossing its seam. Use a leading anchor and center the initial run.
  if (angle === Math.PI) {
    return { d: d + 'Z', start: Math.max(0, (1 - advance / (2 * Math.PI * r)) * 50), wrap: true };
  }

  return { d };
}

// Use SVG transforms, not screen coordinates. Hidden layers have no reliable screen CTM.
export function matrixToCanvas(node: Element | null): DOMMatrix {
  const result = new DOMMatrix();

  for (let current = node; current && current.id !== 'svgcontent'; current = current.parentElement) {
    const list = (current as SVGGraphicsElement).transform?.baseVal;

    if (!list) continue;

    // The transform list contains neither CSS transforms nor a custom origin.
    // Keep detached guide geometry and ordinary SVG lists free of layout reads.
    if (current.isConnected && hasRenderedTransform(current as SVGElement)) {
      try {
        result.preMultiplySelf(renderedLocalMatrix(current as SVGElement));
        continue;
      } catch {
        // Detached or singular frames can only supply their SVG transform list.
      }
    }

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

export function pathCurve(path: SVGGeometryElement, parent: Element, data = path.getAttribute('d') ?? ''): Curve {
  const frame = parent.getAttribute(guideFrame);
  const canvas = frame ? matrixToCanvas(parent.parentElement).multiply(localTransform(frame)) : matrixToCanvas(parent);
  const { style } = path;
  let source = matrixToCanvas(path);

  // Individual CSS transforms are absent from transform.baseVal. Only ask for
  // the rendered mapping on a styled guide, never while scanning candidates.
  if (style.translate || style.rotate || style.scale || style.transform || path.hasAttribute('transform-origin')) {
    const viewport = path.closest<SVGSVGElement>('#svgcontent')?.getScreenCTM();
    const rendered = viewport && path.getScreenCTM();

    if (rendered) source = viewport.inverse().multiply(rendered);
  }

  const matrix = canvas.inverse().multiply(source);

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

export const wrapAttribute = 'data-text-guide-wrap';

export function closedGuide(d: string) {
  return /[zZ]\s*$/.test(d) && !/[mM]/.test(d.trim().slice(1));
}

// A second lap lets Chromium lay out the end of a label across the closing seam.
// Use an absolute move so a relative starting command cannot translate the second lap.
export function guideData(d: string, wrap: boolean) {
  if (!wrap) return d;

  const lap = d.trim().replace(/^m/, 'M');

  return lap + ' ' + lap;
}

export function positionCurve(curve: Curve, advance: number) {
  if (!curve.d || !Number.isFinite(advance) || advance <= 0) return null;

  const path = document.createElementNS(NS.SVG, 'path');

  path.setAttribute('d', curve.d);

  const length = path.getTotalLength();

  if (!Number.isFinite(length) || length < advance) return null;

  const wrap = closedGuide(curve.d);
  const available = (1 - advance / length) * 100;
  const max = wrap ? 100 : Math.floor(available * 10) / 10;

  return { ...curve, length, max, start: Math.min(max, Math.round(available * 5) / 10), wrap };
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
  guide.setAttribute('d', guideData(curve.d, !!curve.wrap));

  if (curve.wrap) guide.setAttribute(wrapAttribute, '1');

  guide.setAttribute('display', 'none');
  guide.setAttribute('stroke', 'none');
  guide.setAttribute('fill', 'none');

  if (curve.source?.id) guide.setAttribute('data-text-guide', curve.source.id);

  // The guide is already positioned using the first rendered glyph. Fold
  // leading offsets into the straight-text position for later detachment.
  for (const key of ['x', 'y'] as const) {
    const offset = key === 'x' ? 'dx' : 'dy';
    const delta = text.hasAttribute(offset) ? text[offset]?.baseVal[0]?.value : 0;
    const original = delta ? String((text[key]?.baseVal[0]?.value || 0) + delta) : text.getAttribute(key) || '0';

    copy.setAttribute('data-orig' + key, original);
    copy.removeAttribute(key);
    copy.removeAttribute(offset);
  }
  copy.removeAttribute('transform');
  copy.setAttribute('data-textpath', '1');

  const originalAnchor = text.getAttribute('text-anchor');

  if (originalAnchor) copy.setAttribute('data-orig-anchor', originalAnchor);

  copy.setAttribute('text-anchor', curve.start === undefined ? 'middle' : 'start');
  label.setAttribute('startOffset', (curve.start ?? 50) / (curve.wrap ? 2 : 1) + '%');
  label.setAttribute('href', '#' + guideId);
  label.setAttribute('vector-effect', 'non-scaling-stroke');

  const content = labelText(text);
  const span = text.querySelector('tspan');

  if (span && span.textContent === content) {
    for (const name of ['font-family', 'font-size', 'font-style', 'font-weight', 'letter-spacing', 'text-decoration']) {
      const value = span.style.getPropertyValue(name) || span.getAttribute(name);

      if (value) {
        copy.style.removeProperty(name);
        copy.setAttribute(name, value);
      }
    }
  }

  label.textContent = content;
  copy.append(label);
  group.append(guide, copy);

  return group;
}
