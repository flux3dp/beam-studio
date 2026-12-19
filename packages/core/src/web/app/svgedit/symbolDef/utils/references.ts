import NS from '@core/app/constants/namespaces';

export const HREF_ATTRS = ['href', 'xlink:href'];

/** attributes of imported SVG symbols that hold a bare id (svgcanvas importSvgString, symbolMaker) */
const ID_ATTRS = ['data-origin-symbol', 'data-image-symbol', 'data-text-guide'];
const URL_REF = /url\(\s*['"]?#([^'")\s]+)['"]?\s*\)/g;

// Remap selectors separately from declaration values. Hex colours can
// spell a valid ID. Classify each block once, even for long selector lists.
const SELECTOR_ID = /#(-?(?:[A-Za-z_]|\\[^\r\n])(?:[\w-]|\\[^\r\n])*)/g;

export const replaceIdsInCss = (css: string, idMap: Map<string, string>): string =>
  css.replace(/[^{}]+/g, (block, offset: number) => {
    if (css[offset + block.length] === '{' && !/^\s*@/.test(block)) {
      return block.replace(SELECTOR_ID, (match, selector: string) => {
        const id = selector.replace(/\\([^\da-fA-F\r\n])/g, '$1');
        const next = idMap.get(id);

        return next ? '#' + next : match;
      });
    }

    return block.replace(URL_REF, (match, id: string) => {
      const next = idMap.get(id);

      return next ? match.replace('#' + id, '#' + next) : match;
    });
  });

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
