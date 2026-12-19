export const getTransformList = (
  elem: SVGGradientElement | SVGGraphicsElement | SVGPatternElement,
): null | SVGTransformList => {
  // https://developer.mozilla.org/en-US/docs/Web/API/SVGTransform
  // svg transform should be supported by most of the modern browsers
  if (!elem) return null;

  if ('transform' in elem) return elem.transform.baseVal;

  if ('gradientTransform' in elem) return elem.gradientTransform.baseVal;

  if ('patternTransform' in elem) return elem.patternTransform.baseVal;

  return null;
};

/** Does the unrotated frame include more than a translation? */
export const hasSizeTransform = (element: SVGElement): boolean => {
  const list = getTransformList(element as SVGGraphicsElement);

  if (!list) return false;

  for (let i = 0; i < list.numberOfItems; i++) {
    const { matrix, type } = list.getItem(i);

    if (type !== 4 && (matrix.a !== 1 || matrix.b || matrix.c || matrix.d !== 1)) return true;
  }

  return false;
};

export default {
  getTransformList,
};
