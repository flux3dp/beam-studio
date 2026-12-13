import { resolveLocalHref } from '@core/app/svgedit/utils/href';

const getRealSymbol = (elem: Element): Element | null => {
  const refElem = resolveLocalHref(elem);

  if (!refElem) return null;

  const originId = refElem.getAttribute('data-origin-symbol');

  if (originId) {
    const originalSymbol = document.getElementById(originId);

    if (originalSymbol) return originalSymbol;
  }

  return refElem;
};

export default getRealSymbol;
