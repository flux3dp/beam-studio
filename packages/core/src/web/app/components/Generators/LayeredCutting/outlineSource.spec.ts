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

  test('lists selected descendants first, applies group transforms and never edits the source', () => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    g.innerHTML =
      '<ellipse id="second" rx="20" ry="10"/><g><rect id="first" width="10" height="20"/></g><image/><path display="none" d="M0 0Z"/>';

    const original = g.outerHTML;
    const group = g.querySelector('g')!;

    Object.defineProperty(group, 'transform', {
      value: { baseVal: { getItem: () => ({ matrix: { a: 0, b: 1, c: -1, d: 0, e: 10, f: 100 } }), numberOfItems: 1 } },
    });

    const layer = { getDisplayName: () => 'My layer', getGroup: () => g, isVisible: () => true };
    const rows = canvasObjects([{ ...layer, isVisible: () => false }, layer], [group]);

    expect(rows.map((row) => row.name)).toEqual(['first', 'second']);
    expect(rows[0]).toMatchObject({ layer: 'My layer', selected: true });
    expect(rows[0].read()!.width).toBeCloseTo(20);
    expect(rows[0].read()!.height).toBeCloseTo(10);
    expect(g.outerHTML).toBe(original);
  });
});
