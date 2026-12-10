export interface AlphaCoverage {
  /** at least one pixel with alpha > 0 */
  hasOpaque: boolean;
  /** at least one pixel with alpha 0 */
  hasTransparent: boolean;
}

/** Which kinds of alpha an RGBA pixel buffer contains; stops as soon as it has seen both */
export const getAlphaCoverage = (rgba: ArrayLike<number>): AlphaCoverage => {
  let hasOpaque = false;
  let hasTransparent = false;

  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] === 0) hasTransparent = true;
    else hasOpaque = true;

    if (hasOpaque && hasTransparent) break;
  }

  return { hasOpaque, hasTransparent };
};

/** True when the buffer has pixels and every one of them is fully transparent */
export const isAllTransparent = (rgba: ArrayLike<number>): boolean => {
  const { hasOpaque, hasTransparent } = getAlphaCoverage(rgba);

  return hasTransparent && !hasOpaque;
};
