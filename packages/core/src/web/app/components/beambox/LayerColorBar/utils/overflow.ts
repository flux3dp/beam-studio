/** Sizes of the bar in CSS pixels; the stylesheet uses the same numbers. */
export const BAR_HEIGHT = 32;
export const CELL_SIZE = 28;
export const BAR_PADDING = 8;
/** the 1 px line between the palette and the document's other colours, with its margins */
export const DIVIDER_WIDTH = 9;

/**
 * How many swatches fit on a bar of `width`. Swatches are laid out in order: the palette, then a
 * divider and the extra colours when there are any. When not all of them fit, the last cell goes to
 * the More button, which holds the rest.
 * @returns the number of swatches shown on the bar itself, counted from the start
 */
export const getVisibleCount = (width: number, paletteCount: number, extraCount: number): number => {
  const total = paletteCount + extraCount;
  const available = width - BAR_PADDING * 2;
  const widthOf = (count: number) => count * CELL_SIZE + (count > paletteCount ? DIVIDER_WIDTH : 0);

  if (widthOf(total) <= available) return total;

  // not everything fits: keep one cell for the More button
  for (let count = total - 1; count > 0; count -= 1) {
    if (widthOf(count) + CELL_SIZE <= available) return count;
  }

  return 0;
};
