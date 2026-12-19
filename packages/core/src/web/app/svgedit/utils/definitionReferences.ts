import { getHref } from './href';

const presentation = ['fill', 'stroke', 'filter', 'marker-start', 'marker-mid', 'marker-end', 'clip-path', 'mask'];

// A local reference in a style remains live even if the node also has a
// presentation attribute. Avoid scanning path data and embedded image bytes.
export const definitionReferences = (root: Element): Set<string> => {
  const references = new Set<string>();

  const collect = (value: null | string) => {
    if (!value || !/url\(/i.test(value)) return;

    for (const match of value.matchAll(/url\(\s*['"]?#([^'")\s]+)['"]?\s*\)/gi)) references.add(match[1]);
  };

  for (const node of root.getElementsByTagNameNS(root.namespaceURI, '*')) {
    for (const key of presentation) collect(node.getAttribute(key));

    collect(node.getAttribute('style'));

    if (node.localName === 'style') collect(node.textContent);

    const href = getHref(node);

    if (href?.startsWith('#')) references.add(href.slice(1));
  }

  return references;
};
