import { href, setHref } from '@core/app/svgedit/bitmapInstances/model';
import findDefs from '@core/app/svgedit/utils/findDef';

import { embedImageBlobs } from './embedImageBlobs';

/** Prepare a detached editor fragment for rasterization. Resolve display proxies without
 * switching the live editor's symbols or adding an undo command. */
export const prepareArtworkPreview = async (artwork: SVGSVGElement): Promise<void> => {
  const defs = findDefs().cloneNode(true) as SVGDefsElement;
  const ids = new Set(Array.from(defs.querySelectorAll('[id]'), (node) => node.id));
  const symbols = new Map(
    Array.from(defs.querySelectorAll<SVGSymbolElement>('symbol[id]'), (node) => ['#' + node.id, node]),
  );
  const used = new Set<SVGSymbolElement>();
  const uses = Array.from(artwork.querySelectorAll('use'));

  // A vector symbol can contain another symbol. Process its dependencies once, even for cycles.
  for (const use of uses) {
    const ref = href(use);

    if (!ref.startsWith('#')) continue;

    const display = symbols.get(ref);
    const origin = display?.getAttribute('data-origin-symbol');
    const symbol = (origin && symbols.get('#' + origin)) || display;

    if (!symbol) {
      if (artwork.getElementById(ref.slice(1)) || ids.has(ref.slice(1))) continue;

      throw new Error('Missing artwork reference');
    }

    if (symbol !== display) setHref(use, '#' + symbol.id);

    if (used.has(symbol)) continue;

    used.add(symbol);
    uses.push(...symbol.querySelectorAll('use'));
  }

  for (const symbol of symbols.values()) {
    if (!used.has(symbol)) symbol.remove();
  }

  artwork.prepend(defs);
  await embedImageBlobs(Array.from(artwork.querySelectorAll('image')));
};
