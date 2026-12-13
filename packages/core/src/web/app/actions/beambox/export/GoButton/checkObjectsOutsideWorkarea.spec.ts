const mockWorkarea = { height: 2000, minY: 0, width: 3000 };

jest.mock('@core/app/svgedit/workarea', () => mockWorkarea);

const mockGetBBoxFromElements = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBoxFromElements: (...args: any[]) => mockGetBBoxFromElements(...args),
}));

// decodes the three values the check reads the way the real helper does
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (layer: Element, key: string) => {
    const value = layer.getAttribute(`data-${key}`);

    if (key === 'ref') return value === '1';

    if (key === 'module') return Number(value || 1);

    return Number(value || 1);
  },
}));

import { countObjectsOutsideWorkarea } from './checkObjectsOutsideWorkarea';

// every artwork element carries its measured bounds as data-box="x,y,width,height"
const setDocument = (layers: string) => {
  document.body.innerHTML = `<svg id="svgcontent">${layers}</svg>`;
};

describe('countObjectsOutsideWorkarea', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(mockWorkarea, { height: 2000, minY: 0, width: 3000 });
    mockGetBBoxFromElements.mockImplementation(([elem]: Element[]) => {
      const box = elem.getAttribute('data-box');

      if (box === 'nan') return { height: Number.NaN, width: 10, x: 0, y: 0 };

      const [x, y, width, height] = (box ?? '0,0,0,0').split(',').map(Number);

      return { height, width, x, y };
    });
  });

  test('counts a group once when only its compensated contours cross the bed edge', () => {
    const group =
      '<g><rect x="0" y="20" width="200" height="100" fill="none"></rect>' +
      '<rect x="0" y="150" width="200" height="100" fill="none"></rect></g>';

    setDocument(`<g class="layer" data-kerf="0.2"><title>Cut</title>${group}</g>`);
    mockGetBBoxFromElements.mockReturnValue({ height: 230, width: 200, x: 0, y: 20 });

    const original = document.body.innerHTML;

    expect(countObjectsOutsideWorkarea()).toBe(1);
    expect(document.body.innerHTML).toBe(original);
    setDocument(`<g class="layer" data-kerf="0">${group}</g>`);
    expect(countObjectsOutsideWorkarea()).toBe(0);
  });

  test('measures the geometry: transformed, rotation included, the hairline outline left out', () => {
    setDocument('<g class="layer"><rect data-box="10,10,10,10"></rect></g>');
    countObjectsOutsideWorkarea();
    expect(mockGetBBoxFromElements).toHaveBeenCalledWith([expect.any(Element)], {
      ignoreRotation: false,
      withStroke: false,
    });
  });

  test.each([
    ['inside', '10,10,100,100', 0],
    ['exactly on the edges', '0,0,3000,2000', 0],
    ['within the epsilon of an edge', '-0.0000001,0,3000.0000001,2000', 0],
    ['partly outside on the right', '2990,10,20,10', 1],
    ['partly outside at the bottom', '10,1990,10,20', 1],
    ['partly outside on the left', '-5,10,10,10', 1],
    ['partly outside at the top', '10,-5,10,10', 1],
    ['wholly outside', '4000,3000,10,10', 1],
    ['a horizontal line crossing the edge', '2900,100,200,0', 1],
    ['a vertical line inside', '100,100,0,200', 0],
  ])('an object %s', (_, box, expected) => {
    setDocument(`<g class="layer"><rect data-box="${box}"></rect></g>`);
    expect(countObjectsOutsideWorkarea()).toBe(expected);
  });

  test('counts each top-level object once, groups and uses included', () => {
    setDocument(`<g class="layer">
      <title>Layer 1</title>
      <g data-box="2900,10,200,10"><rect></rect><rect></rect></g>
      <use data-box="-10,-10,20,20"></use>
      <rect data-box="10,10,10,10"></rect>
    </g>`);
    expect(countObjectsOutsideWorkarea()).toBe(2);
  });

  test('a rotated group on a locked layer counts once', () => {
    // the rotated bounds come from getBBoxFromElements with ignoreRotation: false
    setDocument(`<g class="layer" data-lock="true">
      <g data-box="2950,500,80,80" transform="rotate(45 2950 500)"><rect></rect></g>
    </g>`);
    expect(countObjectsOutsideWorkarea()).toBe(1);
  });

  test('treats an object that cannot be measured, or has nothing to measure, as inside', () => {
    setDocument(`<g class="layer">
      <rect data-box="nan"></rect>
      <g></g>
    </g>`);
    expect(countObjectsOutsideWorkarea()).toBe(0);
  });

  test('skips hidden layers and hidden objects', () => {
    setDocument(`
      <g class="layer" display="none"><rect data-box="-10,0,20,20"></rect></g>
      <g class="layer"><rect data-box="-10,0,20,20" display="none"></rect></g>`);
    expect(countObjectsOutsideWorkarea()).toBe(0);
  });

  test.each([
    ['a reference layer', 'data-ref="1"', 0],
    ['a layer repeated 0 times', 'data-repeat="0"', 0],
    ['a layer without repeat', '', 1],
    ['a layer repeated twice', 'data-repeat="2"', 1],
    ['a UV print (PDF) layer', 'data-module="-1" data-repeat="1"', 0],
    ['a printer layer', 'data-module="5"', 1],
    ['a 4-colour printer layer', 'data-module="7"', 1],
    ['a white ink layer', 'data-module="8"', 1],
    ['a varnish layer', 'data-module="9"', 1],
  ])('%s', (_, attrs, expected) => {
    setDocument(`<g class="layer" ${attrs}><rect data-box="2990,0,20,20"></rect></g>`);
    expect(countObjectsOutsideWorkarea()).toBe(expected);
  });

  test('uses the expanded work area: top expansion with a negative minY', () => {
    Object.assign(mockWorkarea, { height: 2400, minY: -400, width: 3000 });
    setDocument(`<g class="layer">
      <rect data-box="10,-400,10,10"></rect>
      <rect data-box="10,1990,10,10"></rect>
      <rect data-box="10,-401,10,10"></rect>
      <rect data-box="10,1995,10,10"></rect>
    </g>`);
    // the top of the expansion and the bottom (minY + height = 2000) are edges: one above, one below
    expect(countObjectsOutsideWorkarea()).toBe(2);
  });

  test('uses the expanded work area: rotary or auto feeder height below the model', () => {
    Object.assign(mockWorkarea, { height: 5000, minY: 0, width: 3000 });
    setDocument(`<g class="layer">
      <rect data-box="10,4000,10,990"></rect>
      <rect data-box="10,4995,10,10"></rect>
    </g>`);
    expect(countObjectsOutsideWorkarea()).toBe(1);
  });

  test('counts across layers', () => {
    setDocument(`
      <g class="layer"><rect data-box="-10,0,20,20"></rect></g>
      <g class="layer"><rect data-box="2990,0,20,20"></rect><rect data-box="0,0,20,20"></rect></g>`);
    expect(countObjectsOutsideWorkarea()).toBe(2);
  });
});
