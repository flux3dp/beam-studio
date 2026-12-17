import getRealSymbol from '@core/helpers/symbol-helper/getRealSymbol';

const vectorSelector = 'path, rect, ellipse, polygon, line, text';

const isVector = (element: Element) => {
  const fill = element.getAttribute('fill');

  return fill === 'none' || fill === '#FFF' || fill === '#FFFFFF' || element.getAttribute('fill-opacity') === '0';
};

const containsVector = (element: Element): boolean => {
  if (element.matches(vectorSelector) && isVector(element)) return true;

  if (Array.from(element.querySelectorAll(vectorSelector)).some(isVector)) return true;

  const uses = element.matches('use') ? [element] : Array.from(element.querySelectorAll('use'));

  return uses.some((use) => {
    const symbol = getRealSymbol(use);

    return (
      symbol &&
      (symbol.getAttribute('data-wireframe') === 'true' ||
        Array.from(symbol.querySelectorAll(vectorSelector)).some(isVector))
    );
  });
};

const doLayersContainsVector = (layers: Array<Element | null>): boolean =>
  layers.some((layer) => {
    if (!layer) return false;

    if (containsVector(layer)) return true;

    // A multi-selection temporarily moves artwork out of its own layer.
    const name = layer.querySelector('title')?.textContent;
    const selected = Array.from(layer.parentElement?.children ?? []).find(
      (element) => element.getAttribute('data-tempgroup') === 'true',
    );

    return (
      !!name &&
      !!selected &&
      Array.from(selected.children).some(
        (element) => element.getAttribute('data-original-layer') === name && containsVector(element),
      )
    );
  });

export default doLayersContainsVector;
