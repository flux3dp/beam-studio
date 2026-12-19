import paper from 'paper';

import { canvasObjects, outlineFromSvg } from './outlineSource';

beforeAll(() => paper.setup(document.createElement('canvas')));

describe('local silhouette sources', () => {
  test('selects only live visible vectors and uses the outer boundary of a compound path', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg">
      <defs><rect width="900" height="900"/></defs>
      <g display="none"><circle r="900"/></g>
      <script>throw Error()</script>
      <image href="https://example.invalid/test" width="200" height="200"/>
      <use href="#other"/>
      <path d="M0 4h60v40h-60z m5 5h10v10h-10z"/>
    </svg>`;
    const shape = outlineFromSvg(svg);

    expect(shape).toMatchObject({ height: 40, omitted: true, width: 60 });
    expect(shape?.d).not.toMatch(/script|image|href/);
  });

  test.each([
    '<svg><path d="M 1 1 L20 20"/></svg>',
    '<svg><image/></svg>',
    '<svg><rect></svg>',
    '<!DOCTYPE svg><svg/>',
    '<div/>',
  ])('rejects unsuitable outlines (%s)', (text) => {
    expect(outlineFromSvg(text)).toBeNull();
  });

  test.each([
    ['<rect x="-1px" y=".5px" width="60px" height="20px"/>', 60, 20],
    ['<ellipse cx="1px" cy="8px" rx="1e1px" ry="4px"/>', 20, 8],
    ['<circle r="6px"/>', 12, 12],
  ])('accepts pixel lengths in %s', (shape, width, height) => {
    const outline = outlineFromSvg(`<svg xmlns="http://www.w3.org/2000/svg">${shape}</svg>`);

    expect(outline).toMatchObject({ height, width });
  });

  test('honors a nonuniform viewBox when importing the silhouette', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="200px" height="100" viewBox="2 4 100 100" preserveAspectRatio="none"><rect x="2" y="4" width="100" height="100"/></svg>';

    expect(outlineFromSvg(svg)).toMatchObject({ height: 100, width: 200 });
    expect(outlineFromSvg(svg.replace('none', 'xMidYMid meet'))).toMatchObject({ height: 100, width: 100 });
  });

  test.each(['opacity="0"', 'style="opacity: 0"'])('ignores transparent groups with %s', (attr) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg"><g ${attr}><rect width="200" height="100"/></g><circle r="20"/></svg>`;

    expect(outlineFromSvg(svg)).toMatchObject({ height: 40, width: 40 });
  });

  test.each(['href', 'xlink:href'])(
    'includes local instances addressed by %s in the largest-contour comparison',
    (attr) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
      <defs><rect id="frame" width="200" height="100"/></defs>
      <use ${attr}="#frame" x="5"/>
      <circle r="20"/>
    </svg>`;

      expect(outlineFromSvg(svg)).toMatchObject({ height: 100, width: 200 });
      expect(outlineFromSvg(svg.replace('#frame', 'other.svg#frame'))).toMatchObject({ height: 40, width: 40 });
    },
  );

  test('bounds cyclic SVG use references', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><use id="loop" href="#loop"/></svg>';

    expect(outlineFromSvg(svg)).toBeNull();
  });

  test('lists temporary selection members by visible logical layer without changing selection', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    svg.innerHTML = `<g><circle id="other" r="5"/></g><g/><g/>
      <g data-tempgroup="true">
        <g data-original-layer="B"><rect id="a" width="10px" height="20px"/></g>
        <circle data-original-layer="A" id="b" r="5"/>
        <rect data-original-layer="Hidden" width="1" height="1"/>
        <rect data-original-layer="Missing" width="1" height="1"/>
        <rect data-imageborder="true" width="1" height="1"/>
      </g>`;

    const original = svg.outerHTML;
    const group = svg.lastElementChild!;
    const layers = ['A', 'B', 'Hidden'].map((name, i) => ({
      getDisplayName: () => `Layer ${name}`,
      getGroup: () => svg.children[i] as SVGGElement,
      getName: () => name,
      isVisible: () => name !== 'Hidden',
    }));

    Object.defineProperty(group, 'transform', {
      value: { baseVal: { getItem: () => ({ matrix: { a: 2, b: 0, c: 0, d: 1, e: 10, f: 5 } }), numberOfItems: 1 } },
    });

    const rows = canvasObjects(layers, [group]);

    expect(rows.map(({ layer, name, selected }) => [layer, name, selected])).toEqual([
      ['Layer B', 'a', true],
      ['Layer A', 'b', true],
      ['Layer A', 'other', false],
    ]);
    expect(rows[0].read()).toMatchObject({ height: 20, width: 20 });
    expect(svg.outerHTML).toBe(original);
  });

  test('lists selected descendants first, applies group transforms and never edits the source', () => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    g.innerHTML =
      '<ellipse id="second" rx="20" ry="10"/><g><rect id="first" data-object-name="Window" width="10" height="20"/></g><image/><path display="none" d="M0 0Z"/>';

    const original = g.outerHTML;
    const group = g.querySelector('g')!;

    Object.defineProperty(group, 'transform', {
      value: { baseVal: { getItem: () => ({ matrix: { a: 0, b: 1, c: -1, d: 0, e: 10, f: 100 } }), numberOfItems: 1 } },
    });

    const layer = {
      getDisplayName: () => 'My layer',
      getGroup: () => g,
      getName: () => 'My layer',
      isVisible: () => true,
    };
    const rows = canvasObjects([{ ...layer, isVisible: () => false }, layer], [group]);

    expect(rows.map((row) => row.name)).toEqual(['Window', 'second']);
    expect(rows[0]).toMatchObject({ layer: 'My layer', selected: true });
    expect(rows[0].read()!.width).toBeCloseTo(20);
    expect(rows[0].read()!.height).toBeCloseTo(10);
    expect(g.outerHTML).toBe(original);
  });
});

describe('largest visible contour in a standalone drawing', () => {
  const frame = (shape: string) =>
    outlineFromSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200">${shape}<circle r="25"/></svg>`);
  const panel = '<rect width="120" height="60" visibility="visible"/>';

  test.each(['style="transform:rotate(90deg)"', 'clip-path="url(#cut)"', 'x="10%"'])(
    'does not silently pick another contour for unresolved %s',
    (attr) => {
      expect(frame(`<rect width="180" height="60" ${attr}/>`)).toBeNull();
    },
  );

  test('honors inherited visibility, switch fallback and nested viewport scaling', () => {
    expect(frame(`<g visibility="hidden">${panel}<circle r="150"/></g>`)).toMatchObject({ width: 120 });
    expect(frame(`<switch><circle requiredExtensions="urn:test" r="150"/>${panel}</switch>`)).toMatchObject({
      width: 120,
    });
    expect(frame(`<svg width="20" height="10" viewBox="0 0 120 60">${panel}</svg>`)).toMatchObject({ width: 50 });
  });
});
