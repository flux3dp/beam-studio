import NS from '@core/app/constants/namespaces';

export const BITMAP_USE = 'use[data-bitmap="1"]';
export const PWM_BITMAP = `image[data-pwm="1"], ${BITMAP_USE}[data-pwm="1"]`;
export const BITMAP_SYMBOL = 'symbol[data-bitmap="1"]';

export const isBitmapUse = (elem?: Element | null): boolean =>
  elem?.tagName === 'use' && elem.getAttribute('data-bitmap') === '1';

export const isBitmap = (elem?: Element | null): boolean => elem?.tagName === 'image' || isBitmapUse(elem);

// Only the editor's layer and printing tints are replaceable. An artwork
// filter can move pixels or clip them in the image's user coordinate system.
export const hasBitmapArtworkFilter = (elem: Element): boolean => {
  const filter = elem.getAttribute('filter')?.trim();
  const id = filter && /^url\(\s*(['"]?)#([^'")\s]+)\1\s*\)$/i.exec(filter)?.[2];

  return Boolean(id && !/^(?:filter#[\da-f]+|printing-color-filter-[cmy])$/i.test(id));
};

export const href = (elem: Element): string =>
  elem.getAttribute('href') ?? elem.getAttributeNS(NS.XLINK, 'href') ?? elem.getAttribute('xlink:href') ?? '';

export const setHref = (elem: Element, value: string): void => {
  elem.removeAttribute('href');
  elem.removeAttribute('xlink:href');
  elem.setAttributeNS(NS.XLINK, 'xlink:href', value);
};

export const getSymbolImage = (symbol?: Element | null): null | SVGImageElement => {
  if (symbol?.tagName !== 'symbol' || symbol.getAttribute('data-bitmap') !== '1' || symbol.childElementCount !== 1) {
    return null;
  }

  const child = symbol.firstElementChild;

  return child?.tagName === 'image' ? (child as SVGImageElement) : null;
};

export const bitmapSource = (elem: Element): Element | null => {
  if (!isBitmapUse(elem)) return elem;

  const ref = href(elem);

  if (!ref.startsWith('#')) return null;

  const id = ref.slice(1);
  const root = elem.getRootNode() as Document | DocumentFragment;

  return getSymbolImage(root.getElementById?.(id) ?? elem.ownerDocument.getElementById(id));
};

export const originalUrl = (elem: Element): string => {
  const image = bitmapSource(elem);

  return image ? image.getAttribute('origImage') || href(image) : '';
};

const copyPlacement = (from: Element, to: Element) => {
  for (const attr of from.attributes) {
    if (['data-bitmap', 'href', 'origImage', 'xlink:href'].includes(attr.name)) continue;

    to.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
  }

  for (const title of from.querySelectorAll(':scope > title')) to.appendChild(title.cloneNode(true));
};

export const makeUse = (image: Element, symbolId: string): SVGUseElement => {
  const use = image.ownerDocument.createElementNS(NS.SVG, 'use');

  copyPlacement(image, use);
  use.setAttribute('data-bitmap', '1');
  setHref(use, '#' + symbolId);

  return use;
};

/** A plain image at the placement's current geometry, never the definition node itself. */
export const imageForUse = (use: Element, source = bitmapSource(use)): null | SVGImageElement => {
  if (!isBitmapUse(use) || !source || !href(source)) return null;

  const image = use.ownerDocument.createElementNS(NS.SVG, 'image');

  copyPlacement(use, image);
  image.setAttribute('preserveAspectRatio', 'none');
  image.setAttribute('origImage', source.getAttribute('origImage') || href(source));
  setHref(image, href(source));

  return image;
};

/** A preview or editor callback can still hold the DOM object from before a reversible swap. */
const replacement = new WeakMap<Element, SVGElement>();

export const swapBitmap = (from: SVGElement, to: SVGElement): void => {
  from.replaceWith(to);
  replacement.delete(to);
  replacement.set(from, to);
};

export const currentBitmap = <T extends Element>(elem: T): SVGElement | T => {
  let current: Element = elem;

  while (replacement.has(current)) current = replacement.get(current)!;

  return current as SVGElement | T;
};
