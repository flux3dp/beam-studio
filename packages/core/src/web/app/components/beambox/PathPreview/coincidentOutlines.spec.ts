import { findCoincidentOutlines } from './coincidentOutlines';

const a = '<path id="a" d="M0 0H20V20H0Z"/>';
const b = '<path id="b" d="M20 20V0H0V20H20z"/>';
const layer = (shapes: string, attributes = '') =>
  `<g class="layer" stroke="#000000" fill="none" ${attributes}>${shapes}</g>`;
const scene = (body: string) => {
  const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  root.innerHTML = body;

  return root;
};

it('finds the same whole boundary from different starting points and directions, preserving the scene', () => {
  const root = scene(layer(a + b + '<rect id="c" width="20" height="20"/>'));
  const before = root.outerHTML;
  const groups = findCoincidentOutlines(root, '');

  expect(groups.map((g) => g.members.map((el) => el.id))).toEqual([['a', 'b', 'c']]);
  expect(root.outerHTML).toBe(before);
});

it.each([
  'data-common-line="1"',
  'data-lock="true"',
  'data-strength="0"',
  'data-repeat="0"',
  'display="none"',
  'data-ref="true"',
  'opacity="0"',
  'stroke-dasharray="1 1"',
  'clip-path="url(#clip)"',
])('omits %s layers', (attr) => {
  expect(findCoincidentOutlines(scene(layer(a + b, attr)), '')).toEqual([]);
});

it('excludes unsupported paths, gaps, separate layers and inactive canvases', () => {
  const shapes = [
    '<path d="M0 0H20V20H0V0.15"/>',
    '<path d="M0 0H20"/>',
    '<path d="M0 0H20V20H0Z M0 0H1"/>',
    '<path fill="blue" d="M0 0H20V20H0Z"/>',
    '<path style="visibility:hidden" d="M0 0H20V20H0Z"/>',
    '<rect width="20" height="20" rx="1"/>',
    '<g>' + b + '</g>',
    '<rect x="0.001" width="20" height="20"/>',
  ];
  const root = scene(layer(a + shapes.join('')) + layer(b) + layer(a + b, 'data-canvas="other"'));

  expect(findCoincidentOutlines(root, ':not([data-canvas])')).toEqual([]);
  expect(findCoincidentOutlines(root, '[data-canvas="other"]')).toHaveLength(1);
});

it('takes local transforms into account', () => {
  const root = scene(layer(a + '<rect x="10" width="20" height="20" transform="translate(-10 0)"/>'));
  const matrix = { a: 1, b: 0, c: 0, d: 1, e: -10, f: 0 };

  Object.defineProperty(root.querySelector('rect'), 'transform', {
    value: { baseVal: { getItem: () => ({ matrix }), numberOfItems: 1 } },
  });
  expect(findCoincidentOutlines(root, '')).toHaveLength(1);
  matrix.e = 10;
  expect(findCoincidentOutlines(root, '')).toHaveLength(0);
});
