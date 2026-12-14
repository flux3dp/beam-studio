import NS from '@core/app/constants/namespaces';
import { type Curve, makeCurveGroup, matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { getCompatColor } from '@core/helpers/designTokens';

export function previewCurve(text: SVGTextElement, curve: Curve) {
  const content = document.getElementById('svgcontent');
  const root = document.getElementById('svgroot');

  if (!content || !root || !text.id) return;

  const overlay = document.createElementNS(NS.SVG, 'svg');
  const style = document.createElement('style');
  const parent = document.createElementNS(NS.SVG, 'g');
  const group = makeCurveGroup(text, curve, 'curve-preview-guide');
  const guide = group.querySelector('path')!;

  group.querySelector('text')!.removeAttribute('id');
  parent.setAttribute('transform', matrixToCanvas(text.parentElement).toString());
  guide.removeAttribute('display');
  guide.removeAttribute('data-text-guide');
  guide.setAttribute('stroke', getCompatColor('primary-blue'));
  guide.setAttribute('stroke-opacity', '0.65');
  guide.setAttribute('stroke-dasharray', '4 4');
  guide.setAttribute('vector-effect', 'non-scaling-stroke');

  if (curve.start !== undefined && curve.length) {
    const marker = document.createElementNS(NS.SVG, 'circle');
    const at = guide.getPointAtLength((curve.length * curve.start) / 100);

    marker.setAttribute('cx', String(at.x));
    marker.setAttribute('cy', String(at.y));
    marker.setAttribute('r', '0.5');
    marker.setAttribute('stroke', guide.getAttribute('stroke')!);
    marker.setAttribute('stroke-width', '6');
    marker.setAttribute('vector-effect', 'non-scaling-stroke');
    group.append(marker);
  }

  overlay.id = 'text-curve-preview';
  overlay.setAttribute('overflow', 'visible');
  overlay.setAttribute('pointer-events', 'none');
  overlay.setAttribute('aria-hidden', 'true');
  parent.append(group);
  overlay.append(parent);

  const attrs = ['x', 'y', 'width', 'height', 'viewBox', 'preserveAspectRatio', 'transform'];
  const sync = () => {
    for (const attr of attrs) {
      const value = content.getAttribute(attr);

      if (value === null) overlay.removeAttribute(attr);
      else overlay.setAttribute(attr, value);
    }
  };

  sync();

  const observer = new MutationObserver(sync);

  observer.observe(content, { attributeFilter: attrs });
  style.textContent = '#svgcontent #' + CSS.escape(text.id) + ', #selectorParentGroup { visibility:hidden !important }';
  document.head.append(style);
  root.append(overlay);

  return () => {
    observer.disconnect();
    style.remove();
    overlay.remove();
  };
}
