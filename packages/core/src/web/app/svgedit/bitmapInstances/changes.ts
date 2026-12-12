import CustomCommand from '@core/app/svgedit/history/CustomCommand';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { BITMAP_USE, currentBitmap, getSymbolImage, href, imageForUse, isBitmapUse, swapBitmap } from './model';

/** Representation changes are part of the enclosing edit. They are never new artwork for array selection. */
export const replaceBitmap = (oldNode: SVGElement, newNode: SVGElement, batch: IBatchCommand) => {
  const command = new CustomCommand(
    'Replace bitmap representation',
    () => swapBitmap(oldNode, newNode),
    () => swapBitmap(newNode, oldNode),
  );

  command.apply();
  batch.addSubCommand(command);
};

/** Call after removing the artwork. Scan the document once even for a large array deletion. */
export const releaseBitmaps = (removed: Element[], batch: IBatchCommand): void => {
  const refs = new Set<string>();

  for (const root of removed) {
    if (isBitmapUse(root)) refs.add(href(root));
    else for (const use of root.querySelectorAll(BITMAP_USE)) refs.add(href(use));
  }

  if (!refs.size) return;

  const content = document.getElementById('svgcontent');

  content?.querySelectorAll(BITMAP_USE).forEach((other) => refs.delete(href(other)));

  for (const ref of refs) {
    if (!ref.startsWith('#')) continue;

    const symbol = document.getElementById(ref.slice(1));
    const defs = symbol?.parentElement;

    if (!symbol || !getSymbolImage(symbol) || defs?.tagName !== 'defs') continue;

    const command = new CustomCommand(
      'Release bitmap definition',
      () => symbol.remove(),
      () => defs.appendChild(symbol),
    );

    command.apply();
    batch.addSubCommand(command);
  }
};

/** Call at the write boundary, after a dialog succeeds and before recording its attribute changes. */
export const writableBitmap = (elem: Element, batch: IBatchCommand): Element => {
  const current = currentBitmap(elem);

  if (!isBitmapUse(current)) return current;

  const image = imageForUse(current);

  if (!image) throw new Error('Missing bitmap source');

  replaceBitmap(current as SVGElement, image, batch);
  releaseBitmaps([current], batch);

  return image;
};
