import type { Values } from '../types';

export const printSize = (v: Values) => {
  const [short, long] = v.paper === 0 ? [101.6, 152.4] : v.paper === 1 ? [127, 177.8] : [v.printWidth, v.printHeight];
  const width = v.orientation ? long : short;
  const height = v.orientation ? short : long;
  const openingWidth = width - 2 * v.overlap;
  const openingHeight = height - 2 * v.overlap;
  const outerWidth = openingWidth + 2 * v.border;
  const outerHeight = openingHeight + 2 * v.border + v.extra;

  return { height, openingHeight, openingWidth, outerHeight, outerWidth, width };
};
