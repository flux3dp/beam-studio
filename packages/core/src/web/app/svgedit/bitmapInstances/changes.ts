import CustomCommand from '@core/app/svgedit/history/CustomCommand';
import { releaseUseReferences } from '@core/app/svgedit/operations/releaseUseReferences';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { currentBitmap, imageForUse, isBitmapUse, swapBitmap } from './model';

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

/** Pixel edits and warp only replace bitmap placements. Leave vector references alone. */
export const releaseBitmaps = (removed: Element[], batch: IBatchCommand): void => {
  releaseUseReferences(removed, batch, { bitmapsOnly: true });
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
