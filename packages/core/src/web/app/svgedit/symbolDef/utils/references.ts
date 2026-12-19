import NS from '@core/app/constants/namespaces';

export const HREF_ATTRS = ['href', 'xlink:href'];

/** attributes of imported SVG symbols that hold a bare id (svgcanvas importSvgString, symbolMaker) */
const ID_ATTRS = ['data-origin-symbol', 'data-image-symbol', 'data-text-guide'];
const URL_REF = /url\(\s*['"]?#([^'")\s]+)['"]?\s*\)/g;

const forEachReference = (elem: Element, callback: (node: Element, name: string, id: string) => void): void => {
  [elem, ...Array.from(elem.querySelectorAll('*'))].forEach((node) => {
    Array.from(node.attributes).forEach(({ name, value }) => {
      if (HREF_ATTRS.includes(name) && value.startsWith('#')) callback(node, name, value.slice(1));
      else if (ID_ATTRS.includes(name) && value) callback(node, name, value);
      else for (const match of value.matchAll(URL_REF)) callback(node, name, match[1]);
    });
  });
};

/** The ids `elem` and its descendants refer to, by href, url(#id) or the imported symbol attributes */
export const getReferencedIds = (elem: Element): string[] => {
  const ids = new Set<string>();

  forEachReference(elem, (_node, _name, id) => ids.add(id));

  // Imported symbols may keep paint and clipping references in their embedded stylesheet.
  for (const style of elem.querySelectorAll('style')) {
    for (const match of (style.textContent ?? '').matchAll(URL_REF)) ids.add(match[1]);
  }

  return Array.from(ids);
};

/**
 * Rewrites the references of `elem` and its descendants to the ids in `idMap`. Every attribute is
 * rewritten in one pass over its original value: a new id may equal an old one of the map, and one
 * id may be the beginning of another (svg_1, svg_12).
 */
export const replaceReferences = (elem: Element, idMap: Map<string, string>): void => {
  [elem, ...Array.from(elem.querySelectorAll('*'))].forEach((node) => {
    Array.from(node.attributes).forEach(({ name, value }) => {
      let replaced = value;

      if (HREF_ATTRS.includes(name) && value.startsWith('#')) {
        replaced = `#${idMap.get(value.slice(1)) ?? value.slice(1)}`;
      } else if (ID_ATTRS.includes(name)) {
        replaced = idMap.get(value) ?? value;
      } else {
        replaced = value.replace(URL_REF, (match, id: string) =>
          idMap.has(id) ? match.replace(`#${id}`, `#${idMap.get(id)}`) : match,
        );
      }

      if (replaced === value) return;

      if (name === 'xlink:href') node.setAttributeNS(NS.XLINK, name, replaced);
      else node.setAttribute(name, replaced);
    });
  });
};
