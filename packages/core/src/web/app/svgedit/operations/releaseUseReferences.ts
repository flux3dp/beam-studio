import { getSymbolImage, href, isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import CustomCommand from '@core/app/svgedit/history/CustomCommand';
import type { IBatchCommand } from '@core/interfaces/IHistory';

const links = [
  ['data-image-symbol', 'data-origin-symbol'],
  ['data-origin-symbol', 'data-image-symbol'],
] as const;

const visitUses = (root: Element, visit: (use: Element) => void) => {
  if (root.tagName === 'use') visit(root);
  else if (root.childElementCount) root.querySelectorAll('use').forEach(visit);
};

const resolve = (ref: string) => (ref.startsWith('#') && ref.length > 1 ? document.getElementById(ref.slice(1)) : null);

/** After detaching the artwork, release only its symbols. All canvases share one set of definitions. */
export const releaseUseReferences = (removed: Element[], batch: IBatchCommand, { bitmapsOnly = false } = {}): void => {
  const content = document.getElementById('svgcontent');
  const defs = document.querySelector('#svg_defs > defs');

  if (!content || !defs) return;

  const candidates = new Set<Element>();
  const collect = (use: Element) => {
    const ref = href(use);
    const target = resolve(ref);

    // Imported IDs are literal fragments, and a use can also point at ordinary artwork or a nested path.
    if (target?.parentElement !== defs || target.tagName !== 'symbol') return;

    if (use.hasAttribute('href') && use.getAttribute('href') !== ref) return;

    if (isBitmapUse(use)) {
      if (getSymbolImage(target)) candidates.add(target);
    } else if (!bitmapsOnly && target.getAttribute('data-bitmap') !== '1') {
      candidates.add(target);
    }
  };

  for (const root of removed) visitUses(root, collect);

  if (!candidates.size) return;

  // Follow nested uses and reciprocal source/preview pairs. One-way metadata can keep an
  // existing symbol alive but never authorizes deleting another node.
  for (const symbol of candidates) {
    if (getSymbolImage(symbol)) continue;

    visitUses(symbol, collect);
    for (const [attribute, reverse] of links) {
      const id = symbol.getAttribute(attribute);
      const other = id && document.getElementById(id);

      if (
        other &&
        other.parentElement === defs &&
        other.tagName === 'symbol' &&
        other.getAttribute('data-bitmap') !== '1' &&
        other.getAttribute(reverse) === symbol.id
      ) {
        candidates.add(other);
      }
    }
  }

  // The growing set also visits dependencies retained through another symbol, clip or pattern.
  const retained = new Set<Element>([content]);
  const retain = (target: Element | null) => {
    const owner = target?.parentElement === defs ? target : target?.closest('#svg_defs > defs > symbol');

    if (owner) retained.add(owner);
  };

  for (const child of defs.children) {
    if (!candidates.has(child)) retained.add(child);
  }

  for (const root of retained) {
    if (getSymbolImage(root)) continue;

    visitUses(root, (use) => {
      const ref = href(use);
      const plain = use.getAttribute('href');

      retain(resolve(ref));

      if (plain && plain !== ref) retain(resolve(plain));
    });
    for (const [attribute] of links) {
      const id = root.getAttribute(attribute);

      if (id) retain(document.getElementById(id));
    }
  }

  for (const symbol of candidates) {
    if (retained.has(symbol)) continue;

    const { nextSibling } = symbol;
    const command = new CustomCommand(
      'Release symbol definition',
      () => symbol.remove(),
      () => defs.insertBefore(symbol, nextSibling?.parentNode === defs ? nextSibling : null),
    );

    command.apply();
    batch.addSubCommand(command);
  }
};
