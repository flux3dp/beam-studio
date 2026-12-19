import { collectSources } from './sources';

jest.mock('./boxKit', () => ({ readBoxKits: () => [] }));
jest.mock('./recipeKit', () => ({ readRecipeKits: async () => [] }));

const rect = '<rect x="1" y="1" width="30" height="20"/>';
const scene = (content: string) => {
  const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  root.innerHTML = '<g class="layer" fill="none" stroke="black">' + content + '</g>';
  document.body.appendChild(root);

  return root;
};
const outlines = async (root: SVGSVGElement) => {
  const sources = await collectSources(root, ['main'], new AbortController().signal);

  return sources.flatMap((s) => s.layers.flatMap((l) => l.outlines));
};

afterEach(() => document.body.replaceChildren());

it('skips decimal and percentage zero opacity while honoring an inline override', async () => {
  const root = scene(
    `<g opacity="0.00">${rect}</g><g opacity="0%">${rect}</g><g opacity="0" style="opacity:0.5">${rect}</g>`,
  );

  expect(await outlines(root)).toHaveLength(1);
});

it.each([
  ['xMidYMid meet', 1, 1, 30, 11],
  ['none', 2, 1, 18, 11],
  ['xMaxYMin slice', 2, 2, 18, 9],
] as const)('maps a nested SVG viewport once with %s', async (ratio, sx, sy, x, y) => {
  const root = scene(
    `<g><svg x="220" y="130" width="400" height="200" viewBox="2 2 20 20" preserveAspectRatio="${ratio}">${rect}</svg>${rect}</g>`,
  );
  const nested = root.querySelector('svg')!;

  Object.defineProperty(nested, 'viewBox', { value: { baseVal: { height: 20, width: 20, x: 2, y: 2 } } });

  const [first, sibling] = await outlines(root);

  expect(first.matrix[0]).toBeCloseTo(sx);
  expect(first.matrix[3]).toBeCloseTo(sy);
  expect(first.matrix[4]).toBeCloseTo(x);
  expect(first.matrix[5]).toBeCloseTo(y);
  expect(sibling.matrix[0]).toBeCloseTo(0.1);
  expect(sibling.matrix[4]).toBe(0);
});

it('uses the instance size for a referenced viewport without applying the viewBox twice', async () => {
  const root = scene(
    `<defs><svg id="part" width="100" height="100" viewBox="0 0 40 40">${rect}</svg></defs><use href="#part" width="400" height="400"/>`,
  );

  Object.defineProperty(root.querySelector('svg')!, 'viewBox', {
    value: { baseVal: { height: 40, width: 40, x: 0, y: 0 } },
  });

  const [first] = await outlines(root);

  expect(first.matrix[0]).toBeCloseTo(1);
  expect(first.matrix[3]).toBeCloseTo(1);
});
