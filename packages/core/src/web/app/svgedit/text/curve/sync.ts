import { closedGuide, guideData, pathCurve, wrapAttribute } from './model';

export function resolveGuide(group: SVGGElement) {
  const label = group.querySelector('textPath');
  const href = label?.getAttribute('href') || label?.getAttribute('xlink:href');
  const target = href?.startsWith('#') ? group.ownerDocument.getElementById(href.slice(1)) : null;

  return target?.localName === 'path' ? (target as unknown as SVGPathElement) : group.querySelector('path');
}

export function linkedPath(guide: SVGPathElement) {
  const source = guide.ownerDocument.getElementById(guide.getAttribute('data-text-guide') || '');
  const layer = source?.closest('g.layer');

  if (!layer || source?.localName !== 'path' || source.closest('defs, [data-textpath-g]')) return null;

  if (layer.closest('svg') !== guide.closest('svg')) return null;

  if (layer.getAttribute('data-canvas-id') !== guide.closest('g.layer')?.getAttribute('data-canvas-id')) return null;

  return source as unknown as SVGPathElement;
}

// The guide is a local render cache. Keep the last geometry if the original is deleted.
// Moving just the label must not snap it back on file load.
function syncGuide(guide: SVGPathElement, source: SVGPathElement) {
  const group = guide.closest('g[data-textpath-g]');

  if (!group) return;

  const { d } = pathCurve(source, group);

  if (!d) return;

  const wrap = guide.hasAttribute(wrapAttribute) && closedGuide(d);
  const data = guideData(d, wrap);

  if (guide.hasAttribute(wrapAttribute) && wrap !== (guide.getAttribute(wrapAttribute) === '1')) {
    const label = group.querySelector('textPath');
    const offset = Number.parseFloat(label?.getAttribute('startOffset') ?? '');

    if (Number.isFinite(offset)) label?.setAttribute('startOffset', offset * (wrap ? 0.5 : 2) + '%');

    guide.setAttribute(wrapAttribute, wrap ? '1' : '0');
  }

  if (data !== guide.getAttribute('d')) guide.setAttribute('d', data);

  guide.removeAttribute('transform');
}

export function observeTextGuides(editor: HTMLElement) {
  const links = new Map<SVGPathElement, null | SVGPathElement>();
  const selector = 'path[data-text-guide]';
  const register = (guide: SVGPathElement) => {
    if (!links.has(guide)) links.set(guide, linkedPath(guide));
  };

  // Subscribe to geometry only on linked artwork and its ancestors. A document with no linked
  // text, even one with hundreds of thousands of paths, generates no records during a drag.
  const refresh = (records: MutationRecord[]) => {
    if (!records.length) return;

    const changed = new Set(records.map(({ target }) => target));

    for (const [guide, source] of links) {
      if (!source || !guide.isConnected || linkedPath(guide) !== source) continue;

      for (let node: Element | null = source; node && node.id !== 'svgcontent'; node = node.parentElement) {
        if (changed.has(node)) {
          syncGuide(guide, source);
          break;
        }
      }
    }
  };
  const geometry = new MutationObserver(refresh);

  const bind = () => {
    refresh(geometry.takeRecords());
    geometry.disconnect();
    for (const [guide, previous] of links) {
      if (!editor.contains(guide) || !guide.hasAttribute('data-text-guide')) {
        links.delete(guide);
        continue;
      }

      const source = linkedPath(guide);

      links.set(guide, source);

      if (!source) continue;

      if (previous !== source) syncGuide(guide, source);

      for (let node: Element | null = source; node && node.id !== 'svgcontent'; node = node.parentElement) {
        geometry.observe(node, { attributeFilter: node === source ? ['transform', 'd'] : ['transform'] });
      }
    }
  };

  editor.querySelectorAll<SVGPathElement>('#svgcontent ' + selector).forEach(register);
  bind();

  const structure = new MutationObserver((records) => {
    let changed = false;

    for (const record of records) {
      const target = record.target as Element;

      if (record.type === 'attributes') {
        if (target.matches(selector)) register(target as SVGPathElement);

        changed = true;
        continue;
      }

      const inCanvas = target.closest?.('#svgcontent');

      if (inCanvas && record.removedNodes.length && links.size) changed = true;

      for (const child of record.addedNodes) {
        if (!(child instanceof SVGElement) || (!inCanvas && child.id !== 'svgcontent')) continue;

        if (child.matches(selector)) register(child as SVGPathElement);

        if (child.firstElementChild && ['a', 'g', 'svg'].includes(child.localName)) {
          child.querySelectorAll<SVGPathElement>(selector).forEach(register);
        }

        if (links.size) changed = true;
      }
    }

    if (changed) bind();
  });

  structure.observe(editor, { attributeFilter: ['data-text-guide'], childList: true, subtree: true });

  return () => {
    structure.disconnect();
    geometry.disconnect();
  };
}
