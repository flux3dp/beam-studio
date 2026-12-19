import NS from '@core/app/constants/namespaces';

const paintTypes = new Set(['linearGradient', 'pattern', 'radialGradient']);
const localUrl = /url\(\s*(["']?)#([^\s"'()]+)\1\s*\)/gi;

/**
 * The divider lowercases paint values, including case-sensitive fragments in url(#SVGID_1_).
 * Keep the originals for selectors and href chains. A lowercase paint server can inherit from them
 * without cloning stop lists or assigning duplicate IDs.
 */
export function normalizeReferences(doc: Document): boolean {
  let changed = false;
  const root = doc.documentElement;
  const setLink = (node: Element, value: string) => {
    if (!root.hasAttribute('xmlns:xlink')) root.setAttributeNS(NS.XMLNS, 'xmlns:xlink', NS.XLINK);

    node.setAttributeNS(NS.XLINK, 'xlink:href', value);
    changed = true;
  };

  const styles = Array.from(doc.querySelectorAll('style'));
  const selectsHref = styles.some((style) => /\[\s*href\b/i.test(style.textContent ?? ''));

  for (const node of doc.querySelectorAll('use, linearGradient, radialGradient, pattern, textPath, image')) {
    if (node.namespaceURI !== NS.SVG) continue;

    const href = node.getAttribute('href')?.trim();

    if (!href) continue;

    // Ghost needs XLink. Avoid serializing megabytes of Base64 twice.
    // Preserve the original attribute when an author stylesheet can select it.
    if (node.localName === 'image' && /^data:/i.test(href) && !selectsHref) {
      node.removeAttribute('href');
      changed = true;
    }

    if (href === node.getAttributeNS(NS.XLINK, 'href')) continue;

    // The editor only accepts local references. Images still pass through uploadPlainSVG's file checks.
    if (href.startsWith('#') || node.localName === 'image') setLink(node, href);
  }

  // Moving or injecting definitions changes structural and sibling selectors
  // before the detached CSS cascade. Local division resolves forward references.
  if (
    styles.some((style) => /:(?:first|last|only|nth(?:-last)?)-(?:child|of-type)\b|[+~]/i.test(style.textContent ?? ''))
  ) {
    return changed;
  }

  // Cairo resolves some resources while walking the artwork, before a late defs section arrives.
  // Keep definition sections in their original relative order and leave styles in place.
  let firstDrawing: Element | undefined;

  for (const node of Array.from(root.children)) {
    if (node.namespaceURI !== NS.SVG) continue;

    if (node.localName === 'defs') {
      if (firstDrawing && node.querySelector('linearGradient, radialGradient, pattern, clipPath, mask, filter')) {
        root.insertBefore(node, firstDrawing);
        changed = true;
      }
    } else if (!['desc', 'metadata', 'style', 'title'].includes(node.localName)) {
      firstDrawing ??= node;
    }
  }

  if (!doc.querySelector('linearGradient, radialGradient, pattern')) return changed;

  const aliases = new Map<string, string>();
  const defs = doc.createElementNS(NS.SVG, 'defs');
  let sequence = 0;
  const replacePaint = (source: string, _quote: string, id: string) => {
    const target = doc.getElementById(id);

    if (!target || target.namespaceURI !== NS.SVG || !paintTypes.has(target.localName)) return source;

    if (id === id.toLowerCase()) return `url(#${id})`;

    let alias = aliases.get(id);

    if (!alias) {
      do {
        sequence += 1;
        alias = `beam-paint-${sequence}`;
      } while (doc.getElementById(alias));

      const paint = doc.createElementNS(NS.SVG, target.localName);

      paint.id = alias;
      setLink(paint, `#${id}`);
      aliases.set(id, alias);
      defs.appendChild(paint);
    }

    return `url(#${alias})`;
  };

  for (const node of doc.querySelectorAll('[fill], [stroke], [style], style')) {
    if (node.namespaceURI !== NS.SVG) continue;

    for (const attribute of ['fill', 'stroke', 'style']) {
      const raw = node.getAttribute(attribute);

      if (!raw) continue;

      const normalized = raw.replace(localUrl, replacePaint);

      if (raw !== normalized) {
        node.setAttribute(attribute, normalized);
        changed = true;
      }
    }

    if (node.localName === 'style' && node.textContent) {
      const normalized = node.textContent.replace(localUrl, replacePaint);

      if (normalized !== node.textContent) {
        node.textContent = normalized;
        changed = true;
      }
    }
  }

  // The divider registers paint servers in document order. Definitions after the painted shape
  // silently produce no fill even though a browser accepts the forward reference.
  if (defs.childElementCount) root.prepend(defs);

  return changed;
}
