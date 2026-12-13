import NS from '@core/app/constants/namespaces';

// TODO: replace svgedit.utilities.getHref, svgedit.utilities.setHref with this file
/**
 * Function: getHref
 * Read both editor xlink references and SVG 2 href references
 * @param elem
 * @returns
 */
export const getHref = (elem: Element): null | string =>
  elem.getAttributeNS(NS.XLINK, 'href') || elem.getAttribute('xlink:href') || elem.getAttribute('href');

/** Imported local fragments are literal IDs. Scope detached previews to their own tree. */
export const resolveLocalHref = (elem: Element, root: Node = document): Element | null => {
  const ref = getHref(elem);

  if (!ref?.startsWith('#') || ref.length < 2) return null;

  const id = ref.slice(1);

  if (root instanceof Document || root instanceof DocumentFragment || root instanceof SVGSVGElement) {
    return root.getElementById(id);
  }

  if (root instanceof Element) {
    // A detached group has no getElementById.
    return Array.from(root.querySelectorAll('[id]')).find((node) => node.id === id) ?? null;
  }

  return null;
};

/**
 * Function: setHref
 * Sets the given element's xlink:href value
 * @param elem
 * @returns
 */
export const setHref = (elem: SVGElement, val: string): void => {
  elem.setAttributeNS(NS.XLINK, 'xlink:href', val);
};

export default {
  getHref,
  setHref,
};
