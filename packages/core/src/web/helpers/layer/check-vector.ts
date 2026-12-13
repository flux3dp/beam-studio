import getRealSymbol from '@core/helpers/symbol-helper/getRealSymbol';

const doElementContainVector = (elem: Element) => {
  const vectors = elem.querySelectorAll('path, rect, ellipse, polygon, line, text');
  let res = false;

  for (let i = 0; i < vectors.length; i += 1) {
    const vector = vectors[i];
    const fill = vector.getAttribute('fill');
    const fillOpacity = vector.getAttribute('fill-opacity');

    if (fill === 'none' || fill === '#FFF' || fill === '#FFFFFF' || fillOpacity === '0') {
      res = true;
      break;
    }
  }

  return res;
};

const doLayersContainsVector = (layers: Array<Element | null>): boolean => {
  let res = false;

  for (let i = 0; i < layers.length; i += 1) {
    const layer = layers[i];

    if (layer) {
      if (doElementContainVector(layer)) {
        res = true;
        break;
      }

      const uses = layer.querySelectorAll('use');

      for (let j = 0; j < uses.length; j += 1) {
        const use = uses[j];
        const symbol = getRealSymbol(use);

        if (symbol && (symbol.getAttribute('data-wireframe') === 'true' || doElementContainVector(symbol))) {
          res = true;
          break;
        }
      }

      if (res) {
        break;
      }
    }
  }

  return res;
};

export default doLayersContainsVector;
