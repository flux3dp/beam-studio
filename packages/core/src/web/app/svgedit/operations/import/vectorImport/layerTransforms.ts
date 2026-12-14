import NS from '@core/app/constants/namespaces';

// The layer divider extracts the first named group without its anonymous ancestors.
// Move a pure wrapper's transform onto every child group in the by-layer upload.
// Anonymous siblings remain together in the unlayered part and need the same transform.
export const prepareLayerTransforms = (doc: Document): string | undefined => {
  const root = doc.documentElement;

  if (!root.querySelector('g[transform]:not([id])')) return undefined;

  if (Array.from(root.querySelectorAll('style')).some((style) => /transform/i.test(style.textContent ?? ''))) {
    return undefined;
  }

  const references = new Set(
    Array.from(root.querySelectorAll('use'), (use) => use.getAttribute('href') ?? use.getAttributeNS(NS.XLINK, 'href')),
  );
  let changed = false;

  for (const wrapper of root.children) {
    if (
      wrapper.namespaceURI !== NS.SVG ||
      wrapper.localName !== 'g' ||
      wrapper.attributes.length !== 1 ||
      !wrapper.hasAttribute('transform')
    ) {
      continue;
    }

    const transforms = [wrapper.getAttribute('transform')!];
    const ancestors = [wrapper];
    let children = Array.from(wrapper.children);

    while (
      children.length === 1 &&
      children[0].namespaceURI === NS.SVG &&
      children[0].localName === 'g' &&
      !children[0].hasAttribute('id') &&
      Array.from(children[0].attributes).every(({ name }) => name === 'transform')
    ) {
      const next = children[0];

      ancestors.push(next);
      transforms.push(next.getAttribute('transform') ?? '');
      children = Array.from(next.children);
    }

    if (
      !children.some((child) => child.id) ||
      children.some(
        (child) =>
          child.namespaceURI !== NS.SVG ||
          child.localName !== 'g' ||
          (!child.id && child.querySelector('g[id]')) ||
          (child.id && references.has(`#${child.id}`)) ||
          /transform/i.test(child.getAttribute('style') ?? ''),
      )
    ) {
      continue;
    }

    for (const child of children) {
      const combined = [...transforms, child.getAttribute('transform')].filter(Boolean).join(' ');

      child.setAttribute('transform', combined);
    }

    for (const ancestor of ancestors) ancestor.removeAttribute('transform');
    changed = true;
  }

  return changed ? new XMLSerializer().serializeToString(root) : undefined;
};
