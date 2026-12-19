import type { SelectionInput } from './selection';
import { isCurrent, selectedSvg } from './selection';

const piece =
  '<rect id="piece" x="1420" y="650" width="700" height="700" rx="350" data-object-name="secret" fill="#227765"/>';
const other = '<rect id="other" x="700" y="600" width="600" height="800" rx="67" fill="#234053"/>';

function setup(body: string, layer = '', selected = '#piece'): SelectionInput {
  document.body.innerHTML =
    '<svg id="svgcontent"><g class="layer" data-power="15" ' +
    layer +
    '><title>Private</title><filter id="unused"/>' +
    body +
    '</g></svg>';

  return {
    boundary: { maxX: 3000, maxY: 2100, minX: 0, minY: 0 },
    layers: Array.from(document.querySelectorAll<SVGGElement>('g.layer')),
    selected: Array.from(document.querySelectorAll<SVGElement>(selected)),
    temp: false,
  };
}

function preview(input: SelectionInput) {
  const result = selectedSvg(input);

  if (typeof result === 'string') throw new Error(result);

  return result;
}

const svg = (input: SelectionInput) =>
  new DOMParser().parseFromString(preview(input).content, 'image/svg+xml').documentElement;

afterEach(() => {
  document.body.replaceChildren();
});

test('writes a clean, independent SVG without leaking any neighbouring objects or metadata', () => {
  const input = setup(other + piece + '<g display="none"><circle data-np="1"/></g>', 'clip-path="url(#scene_mask)"');
  const before = document.body.innerHTML;
  const item = preview(input);

  expect(item).toMatchObject({ excluded: 2, height: 70, outside: false, width: 70 });
  expect(item.content).not.toMatch(/secret|other|Private|unused|data-|id=|mask|filter|title/);

  const root = svg(input);

  expect(root.getAttribute('viewBox')).toBe('0 0 700 700');
  expect(root.getAttribute('width')).toBe('70mm');
  expect(root.children).toHaveLength(1);
  expect(root.firstElementChild?.getAttribute('transform')).toBe('matrix(1 0 0 1 -1420 -650)');
  expect(document.body.innerHTML).toBe(before);
});

test('restores original order for a reversed temporary selection without touching live objects', () => {
  const input = setup(other + piece, '', 'rect');
  const [left, right] = input.selected;
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  group.setAttribute('data-tempgroup', 'true');

  const highlight = document.createElement('style');

  highlight.textContent = '[data-tempgroup] rect { stroke: blue !important; }';
  document.body.appendChild(highlight);
  group.append(right, left);
  document.querySelector('svg')!.appendChild(group);
  for (const object of [left, right]) object.setAttribute('data-original-layer', 'Private');

  input.temp = true;
  input.selected = [group];

  const before = document.body.innerHTML;
  const item = preview(input);

  expect(item).toMatchObject({ excluded: 0, height: 80, width: 142 });
  expect(item.sources).toEqual([left, right]);
  expect(item.content).not.toContain('stroke');
  expect(svg(input).lastElementChild?.getAttribute('transform')).toBe('matrix(1 0 0 1 -700 -600)');
  expect(document.body.innerHTML).toBe(before);

  left.setAttribute('data-original-layer', 'Elsewhere');
  expect(selectedSvg(input)).toBe('unsupported');
  left.setAttribute('data-np', '1');
  expect(selectedSvg(input)).toBe('restricted');
});

test('unions a flat selection in original layer order, including a neighbouring overlap', () => {
  const input = setup(other + piece, '', 'rect');

  input.selected.reverse();
  expect(preview(input).sources.map(({ id }) => id)).toEqual(['other', 'piece']);
  expect(svg(input).getAttribute('viewBox')).toBe('0 0 1420 800');
});

test.each(['rgb(0, 0, 0)', 'rgb(255, 0, 0)', 'rgba(0, 0, 0, 0.2)'])('keeps visible %s paint', (fill) => {
  const input = setup('<circle id="piece" r="10" fill="' + fill + '"/>');

  expect(svg(input).firstElementChild?.getAttribute('fill')).toBe(fill);
});

test.each([
  ['butt', 10],
  ['round', 11],
  ['square', 11],
] as const)('fits a horizontal line with %s caps', (cap, width) => {
  const input = setup('<line id="piece" x2="100" stroke="black" stroke-width="10" stroke-linecap="' + cap + '"/>');

  expect(preview(input)).toMatchObject({ height: 1, outside: true, width });
  expect(svg(input).firstElementChild?.getAttribute('stroke-linecap')).toBe(cap);
});

test('uses the physical CSS pixel width of an editor hairline regardless of the preview scale', () => {
  const input = setup('<line id="piece" x2="100" stroke="rgb(0, 0, 0)" vector-effect="non-scaling-stroke"/>');
  const item = preview(input);

  expect(item.width).toBeCloseTo(10);
  expect(item.height).toBeCloseTo(25.4 / 96);
  expect(item.content).not.toContain('vector-effect');
});

test('keeps the transformed ellipse and swept stroke under a shear', () => {
  const input = setup(
    '<ellipse id="piece" rx="20" ry="10" stroke="red" stroke-width="4" transform="matrix(1 1 0 1 0 0)"/>',
  );

  Object.defineProperty(input.selected[0], 'transform', {
    value: { baseVal: { getItem: () => ({ matrix: { a: 1, b: 1, c: 0, d: 1, e: 0, f: 0 } }), numberOfItems: 1 } },
  });

  const item = preview(input);

  expect(item.width).toBeCloseTo(4.4);
  expect(item.height).toBeCloseTo(2 * Math.sqrt(5) + 0.4 * Math.SQRT2);
});

test('measures a rotated mitered rectangle about its actual outer corners', () => {
  const input = setup(
    '<rect id="piece" width="100" height="60" stroke="red" stroke-width="10" transform="rotate(45)"/>',
  );
  const a = Math.SQRT1_2;

  Object.defineProperty(input.selected[0], 'transform', {
    value: { baseVal: { getItem: () => ({ matrix: { a, b: a, c: -a, d: a, e: 0, f: 0 } }), numberOfItems: 1 } },
  });

  const result = preview(input);

  expect(result.width).toBeCloseTo(18 * a);
  expect(result.height).toBeCloseTo(18 * a);
});

test('opposite winding on separate filled contours does not cancel their painted area', () => {
  const input = setup('<path id="piece" fill="black" d="M0 0H40V40H0Z M60 0V40H100V0Z"/>');

  expect(preview(input)).toMatchObject({ height: 4, width: 10 });
  expect(svg(input).querySelector('path')?.getAttribute('d')?.match(/M/g)).toHaveLength(2);
});

test('does not round the coordinates of a path with a hole or carry handlers', () => {
  const input = setup(
    '<path id="piece" d="M0 0h40.1234v40H0ZM10 10h10v10H10Z" opacity="0.4" fill-rule="evenodd" onclick="private()"/>',
  );
  const root = svg(input);

  expect(root.getAttribute('viewBox')).toBe('0 0 40.1234 40');
  expect(root.firstElementChild?.getAttribute('fill-rule')).toBe('evenodd');
  expect(root.firstElementChild?.getAttribute('opacity')).toBe('0.4');
  expect(root.firstElementChild?.hasAttribute('onclick')).toBe(false);
});

test.each([
  '<rect id="piece" width="10" height="10" fill="rgba(0, 0, 0, 0)"/>',
  '<line id="piece" x2="10" stroke="black" stroke-width="0"/>',
  '<line id="piece" x2="10" stroke="#ff000000"/>',
  '<ellipse id="piece" rx="10" ry="0"/>',
  '<path id="piece" d="M0 0LNaN 50"/>',
  '<path id="piece" d="M1 2L3 4"/>',
  '<path id="piece" d="M0 0H40V40H0Z M0 0V40H40V0Z"/>',
  '<polygon id="piece" points="1,1 2,2 3,3"/>',
  '<line id="piece" x1="10" y1="10" x2="10" y2="10" stroke="black" stroke-linecap="round"/>',
  '<image id="piece"/>',
  '<text id="piece">Private</text>',
  '<g id="piece"><circle r="4"/></g>',
  '<rect id="piece" width="10" height="10" filter="url(#unused)"/>',
  '<rect id="piece" width="10" height="10" fill="url(#unused)"/>',
  '<rect id="piece" width="10" height="10" stroke-dasharray="10,10"/>',
  '<rect id="piece" width="10" height="10" mask="url(#unused)"/>',
  '<rect id="piece" width="10" height="10" display="none"/>',
  '<rect id="piece" width="10" height="10" data-lock="true"/>',
])('refuses the entire selection containing %s', (invalid) => {
  expect(selectedSvg(setup(other + invalid, '', '#piece, #other'))).toBe('unsupported');
});

test.each(['data-lock="true"', 'display="none"', 'clip-path="url(#private)"', 'mask="url(#unused)"'])(
  'rejects an unavailable layer with %s',
  (attr) => expect(selectedSvg(setup(piece, attr))).toBe('unsupported'),
);

test('rechecks artwork identity, active layer membership, appearance and license', () => {
  const input = setup(piece);
  const item = preview(input);
  const original = input.selected[0];

  expect(isCurrent(item, selectedSvg(input))).toBe(true);
  expect(isCurrent(item, selectedSvg({ ...input, layers: [] }))).toBe(false);
  original.setAttribute('x', '900');
  expect(isCurrent(item, selectedSvg(input))).toBe(false);
  original.setAttribute('x', '1420');
  input.layers[0].setAttribute('data-np', '1');
  expect(selectedSvg(input)).toBe('restricted');
  input.layers[0].removeAttribute('data-np');

  const clone = original.cloneNode(true) as SVGElement;

  original.replaceWith(clone);
  expect(isCurrent(item, selectedSvg({ ...input, selected: [clone] }))).toBe(false);
  expect(selectedSvg(input)).toBe('unsupported');
});

test('a move after preview invalidates the selection even if cropping hides the translation', () => {
  const input = setup(piece);
  const original = preview(input);
  const matrix = { a: 1, b: 0, c: 0, d: 1, e: 10, f: 20 };

  input.selected[0].setAttribute('transform', 'translate(10 20)');
  Object.defineProperty(input.selected[0], 'transform', {
    value: { baseVal: { getItem: () => ({ matrix }), numberOfItems: 1 } },
  });

  const moved = preview(input);

  expect(moved.content).toEqual(original.content);
  expect(isCurrent(original, moved)).toBe(false);
});

test('an object with a fully cancelled even-odd fill contributes no painted artwork', () => {
  const ring = 'M0 0H40V40H0Z';

  expect(selectedSvg(setup('<path id="piece" fill-rule="evenodd" d="' + ring + ring + '"/>'))).toBe('unsupported');
});

test('an open unpainted subpath does not enlarge the page of a filled path', () => {
  const input = setup('<path id="piece" d="M20 20H100V60H20Z M200 200L300 300" fill="black" stroke="none"/>');

  expect(preview(input)).toMatchObject({ height: 4, width: 8 });
});

test('allows a named vector without including its private description in the download', () => {
  const input = setup('<rect id="piece" width="50" height="70"><title>Customer</title><desc>Private</desc></rect>');
  const item = preview(input);

  expect(item).toMatchObject({ height: 7, width: 5 });
  expect(item.content).not.toMatch(/Customer|Private|<title|<desc/);
});

test('an empty move has no cap or join but remains in the exported path', () => {
  const input = setup(
    '<path id="piece" d="M500 500L700 500L700 700Z M1100 1100" fill="none" stroke="red" stroke-width="20"/>',
  );
  const item = preview(input);

  expect(item.width).toBeCloseTo(23.4142);
  expect(item.height).toBeCloseTo(23.4142);
  expect(svg(input).firstElementChild?.getAttribute('d')).toContain('1100');
});

test('uses net winding to measure coincident polygons with different starting vertices', () => {
  const path = 'M0 0 L200 0L200 200Z';
  const square = 'M900 900H1000V1000H900Z';
  const reverse = 'M1000 1000V900H900V1000Z';
  const input = (suffix: string) => setup('<path id="piece" d="' + path + square + suffix + '"/>');

  expect(preview(input(reverse))).toMatchObject({ height: 20, width: 20 });
  expect(preview(input(square + reverse))).toMatchObject({ height: 100, width: 100 });
});

test.each([
  ['scale:1.25', 1.25, 0, 0, 25, 37.5],
  ['transform-box:fill-box', 2, -2075, -500, 40, 60],
] as const)('uses the local browser transform for %s', (style, scale, e, f, width, height) => {
  const input = setup(`<rect id="piece" style="${style}" x="2075" y="500" width="200" height="300"/>`);
  const matrix = { a: scale, b: 0, c: 0, d: scale, e, f };
  const inverse = { multiply: () => matrix };
  const readStyle = window.getComputedStyle;
  // jsdom omits individual transform properties and SVG screen matrices.
  const mock = jest.spyOn(window, 'getComputedStyle').mockImplementation((node) => {
    const css = readStyle(node);

    if (node === input.selected[0]) {
      Object.defineProperty(css, style.startsWith('scale') ? 'scale' : 'transformBox', { value: style.split(':')[1] });
    }

    return css;
  });

  try {
    Object.defineProperty(input.layers[0], 'getScreenCTM', { value: () => ({ inverse: () => inverse }) });
    Object.defineProperty(input.selected[0], 'getScreenCTM', { value: () => matrix });
    expect(preview(input)).toMatchObject({ height, outside: false, width });
  } finally {
    mock.mockRestore();
  }
});

test('ignores a straight filled subpath with repeated and collinear vertices but keeps its original commands', () => {
  const input = setup('<path id="piece" d="M500 500H700V700Z M1000 1000L1000 1000L1200 1200L1400 1400Z"/>');

  expect(preview(input)).toMatchObject({ height: 20, width: 20 });
  expect(svg(input).firstElementChild?.getAttribute('d')).toContain('1400');
});

test('a point with butt caps contributes no bounds, but lines and round dots remain', () => {
  const stroked = (d: string, cap: string) =>
    setup(
      `<path id="piece" fill="none" stroke="red" stroke-width="20" stroke-linecap="${cap}" stroke-linejoin="round" d="M500 500H700V700Z ${d}"/>`,
    );
  const dot = 'M1200 1200L1200 1200';
  const control = preview(stroked('', 'butt'));

  expect(preview(stroked(dot, 'butt'))).toMatchObject({ height: control.height, width: control.width });
  expect(preview(stroked(dot, 'round')).width).toBeGreaterThan(70);
  expect(preview(stroked('M1100 1100L1200 1200', 'butt')).width).toBeGreaterThan(70);
});

test('includes the motion-path rotation in selection dimensions', () => {
  const input = setup('<rect id="piece" width="200" height="300"/>');
  const matrix = { a: 0, b: 1, c: -1, d: 0, e: 700, f: 500 };
  const read = window.getComputedStyle;
  const css = jest.spyOn(window, 'getComputedStyle').mockImplementation((node) => {
    const style = read(node);

    if (node === input.selected[0]) Object.defineProperty(style, 'offsetPath', { value: 'path("M0 0L900 900")' });

    return style;
  });

  try {
    Object.defineProperty(input.layers[0], 'getScreenCTM', {
      value: () => ({ inverse: () => ({ multiply: () => matrix }) }),
    });
    Object.defineProperty(input.selected[0], 'getScreenCTM', { value: () => matrix });
    expect(preview(input)).toMatchObject({ height: 20, width: 30 });
    expect(css).toHaveBeenCalledTimes(2);
  } finally {
    css.mockRestore();
  }
});

test.each([
  ['<rect id="piece" width="200" height="150"/>', 'width', '100px', 10, 15],
  ['<rect id="piece" width="200" height="150"/>', 'rx', '70px', 20, 15],
  ['<ellipse id="piece" rx="80" ry="100"/>', 'cx', '420px', 16, 20],
  ['<path id="piece" d="M0 0H200V150H0Z"/>', 'd', 'path("M0 0H100V250H0Z")', 10, 25],
] as const)('uses resolved CSS geometry on %s (%s)', (body, property, value, width, height) => {
  const input = setup(body);
  const read = window.getComputedStyle;
  // jsdom does not resolve SVG geometry properties from a stylesheet.
  const mock = jest.spyOn(window, 'getComputedStyle').mockImplementation((node) => {
    const css = read(node);
    const get = css.getPropertyValue.bind(css);

    if (node === input.selected[0]) css.getPropertyValue = (key) => (key === property ? value : get(key));

    return css;
  });

  try {
    const item = preview(input);

    expect(item).toMatchObject({ height, width });
    expect(item.content).not.toContain('class=');

    if (property === 'rx') expect(item.content).toContain('rx="70"');

    if (property === 'cx') expect(item.origin.x).toBe(340);
  } finally {
    mock.mockRestore();
  }
});

test('uses a stylesheet transform relative to the parent independently of screen zoom', () => {
  const input = setup('<rect id="piece" class="scale" width="200" height="150"/>');
  const matrix = { a: 1.5, b: 0, c: 0, d: 2, e: 0, f: 0 };
  const style = document.createElement('style');

  style.textContent = '.scale { transform: scale(1.5, 2) }';
  document.body.appendChild(style);
  Object.defineProperty(input.layers[0], 'getScreenCTM', {
    value: () => ({ inverse: () => ({ multiply: () => matrix }) }),
  });
  Object.defineProperty(input.selected[0], 'getScreenCTM', { value: () => matrix });
  expect(preview(input)).toMatchObject({ height: 30, width: 30 });
});

test.each([
  ['.edge { stroke:red; stroke-width:40px }', true],
  ['#svgcontent .edge { stroke:red }', true],
  ['.paint > rect { fill:blue }', true],
  ['.paint { fill-rule:evenodd }', true],
  ['.other > rect { fill:blue } .unrelated { stroke:red }', false],
] as const)('checks for ambiguous temporary selection paint in %s', (rule, unsupported) => {
  const input = setup(other + piece, '', 'rect');
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const sheet = new CSSStyleSheet();
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');

  for (const block of rule.match(/[^}]+}/g)!) sheet.insertRule(block, sheet.cssRules.length);
  Object.defineProperty(style, 'sheet', { value: sheet });
  group.setAttribute('data-tempgroup', 'true');
  group.append(...input.selected);
  input.layers[0].classList.add('paint');
  input.selected[0].classList.add('edge');
  document.querySelector('svg')!.append(style, group);
  for (const object of input.selected) object.setAttribute('data-original-layer', 'Private');
  input.temp = true;
  input.selected = [group];

  const before = document.body.innerHTML;

  if (unsupported) expect(selectedSvg(input)).toBe('unsupported');
  else expect(preview(input)).toMatchObject({ height: 80, width: 142 });

  expect(document.body.innerHTML).toBe(before);
});

test.each(['square', 'round'])('includes the full %s cap of a zero-length stroked subpath', (cap) => {
  const input = setup(
    `<path id="piece" fill="none" stroke="red" stroke-width="60" stroke-linecap="${cap}" d="M500 500L700 500M1100 500L1100 500"/>`,
  );

  expect(preview(input)).toMatchObject({ height: 6, origin: { x: 470, y: 470 }, width: 66 });
});

test.each([
  'Q1150 550 1200 600',
  'Q1150 550 1200 600 T1300 700',
  'C1150 550 1175 575 1200 600',
  'C1150 550 1175 575 1200 600 S1250 650 1300 700',
])('keeps collinear %s commands without growing a fill-only page', (segment) => {
  const input = setup(`<path id="piece" d="M500 500H700V650H500Z M1100 500${segment}"/>`);
  const item = preview(input);

  expect(item).toMatchObject({ height: 15, width: 20 });
  expect(item.content).toContain('1100');
});

test('includes a quadratic contour when its control lies off the endpoint line', () => {
  const input = setup('<path id="piece" d="M500 500H700V650H500Z M1100 500Q1150 600 1200 600"/>');

  expect(preview(input)).toMatchObject({ height: 15, width: 70 });
});
