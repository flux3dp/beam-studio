// Accept SVG hex, legacy CSS colors and modern slash-alpha notation. The fourth component is
// significant: the last zero in rgb(255, 0, 0) is blue, not alpha.
const transparent =
  /^(?:none|transparent|#[a-f\d]{3}0|#[a-f\d]{6}00|(?:(?:rgba?|hsla?)\([^(),]+,[^(),]+,[^(),]+,|(?:color|rgba?|hsla?|hwb|(?:ok)?l(?:ab|ch))\([^()]+\/)\s*(?:0+\.?0*|\.0+)%?\s*\))$/i;

export const isTransparentPaint = (paint: null | string | undefined): boolean =>
  Boolean(paint && transparent.test(paint.trim()));
