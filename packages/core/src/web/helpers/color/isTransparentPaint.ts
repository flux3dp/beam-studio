// Accept SVG hex and both forms of CSS rgb(). The fourth component is
// significant: the last zero in rgb(255, 0, 0) is blue, not alpha.
const transparent =
  /^(?:none|transparent|#[a-f\d]{3}0|#[a-f\d]{6}00|rgba?\((?:[^(),]+,[^(),]+,[^(),]+,|[^()]+\/)\s*(?:0+\.?0*|\.0+)%?\s*\))$/i;

export const isTransparentPaint = (paint: null | string | undefined): boolean =>
  Boolean(paint && transparent.test(paint.trim()));
