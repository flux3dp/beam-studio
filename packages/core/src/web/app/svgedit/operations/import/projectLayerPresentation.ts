import { setHref } from '@core/app/svgedit/utils/href';

// The editor uses display for layer visibility and recolours individual shapes on open.
// Resolve inherited layer paint before that pass, while the source layer still exists.
// The same artwork may later be moved into another layer during multi-file placement.
export function prepareProjectLayers(root: Element) {
  // Project sanitization works with xlink. Only bring local SVG 2 gradient
  // inheritance into that representation, before the whitelist runs.
  for (const gradient of root.querySelectorAll<SVGElement>('linearGradient[href], radialGradient[href]')) {
    const href = gradient.getAttribute('href')!;

    if (href.startsWith('#') && href.length > 1) setHref(gradient, href);

    gradient.removeAttribute('href');
  }

  for (const layer of Array.from(root.children)) {
    if (layer.localName !== 'g' || !layer.classList.contains('layer')) continue;

    const visibility = layer.getAttribute('visibility')?.trim().toLowerCase();

    if (visibility === 'hidden' || visibility === 'collapse') layer.setAttribute('display', 'none');

    if (!layer.hasAttribute('fill') && !layer.hasAttribute('stroke')) continue;

    for (const key of ['fill', 'stroke']) {
      const value = layer.getAttribute(key);

      if (!value || value === 'inherit') continue;

      for (const elem of Array.from(layer.children)) {
        if (elem.localName === 'title' || elem.localName === 'defs') continue;

        if (!elem.hasAttribute(key) || elem.getAttribute(key) === 'inherit') elem.setAttribute(key, value);
      }
    }
  }
}
