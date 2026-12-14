import { compound, fitInto } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { MIN_TEXT_HEIGHT_MM } from '../../../dialogs/RecipeGenerator/constants';
import type { TextInk } from '../../../dialogs/RecipeGenerator/types';
import { contour } from '../Workshop/geometry';

export const lettering = (ink: TextInk, cx: number, cy: number, width: number, height: number) => {
  const item = compound(ink);

  if (
    !fitInto(item, { height, width, x: cx - width / 2, y: cy - height / 2 }) ||
    item.bounds.height < MIN_TEXT_HEIGHT_MM - 1e-6
  ) {
    return null;
  }

  return item;
};

export const spark = (x: number, y: number, r: number) =>
  contour(`M${x} ${y - r}q0 ${r} ${r} ${r}q${-r} 0 ${-r} ${r}q0 ${-r} ${-r} ${-r}q${r} 0 ${r} ${-r}`);
