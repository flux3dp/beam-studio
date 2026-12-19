import path from 'node:path';

import NS from '@core/app/constants/namespaces';

import { serializedStyle } from './serializedStyle';

const edit = {
  browser: { isGecko: () => false },
  getReverseNS: () => Object.fromEntries(Object.entries(NS).map(([key, value]) => [value, key])),
  NS,
  sanitize: {} as { sanitizeSvg: (element: Element) => void },
  utilities: { getHref: () => null, getUrlFromAttr: () => null },
};

beforeAll(() => {
  const lib = path.resolve(__dirname, '../../../../../public/js/lib');

  Object.assign(globalThis, { $: require(path.join(lib, 'jquery-1.11.0.min.js')), svgedit: edit });
  require(path.join(lib, 'svgeditor/sanitize.js'));
});

afterAll(() => {
  Reflect.deleteProperty(globalThis, '$');
  Reflect.deleteProperty(globalThis, 'svgedit');
});

function open(body: string) {
  const root = new DOMParser().parseFromString(`<svg xmlns="${NS.SVG}">${body}</svg>`, 'image/svg+xml').documentElement;

  edit.sanitize.sanitizeSvg(root);

  return root.firstElementChild!;
}

it('keeps line locks and regular polygon construction attributes through the shipping sanitizer', () => {
  const line = open('<line data-ratiofixed="true" x1="2" y1="3" x2="7" y2="8"/>');
  const polygon = open(
    '<polygon shape="regularPoly" sides="5" cx="10" cy="15" edge="3" orient="x" angle_offset="0.2" onclick="bad()" data-trapezoid="untrusted"/>',
  );

  expect(line.getAttribute('data-ratiofixed')).toBe('true');
  expect(
    ['shape', 'sides', 'cx', 'cy', 'edge', 'orient', 'angle_offset'].map((key) => polygon.getAttribute(key)),
  ).toEqual(['regularPoly', '5', '10', '15', '3', 'x', '0.2']);
  expect(polygon.hasAttribute('onclick')).toBe(false);
  expect(polygon.hasAttribute('data-trapezoid')).toBe(false);
});

it('keeps display, dash calibration and fitted text with individual glyph rotation', () => {
  expect(open('<rect display="none"/>').getAttribute('display')).toBe('none');
  expect(open('<path pathLength="30" stroke-dasharray="2 4"/>').getAttribute('pathLength')).toBe('30');

  const text = open('<text textLength="510" lengthAdjust="spacingAndGlyphs" rotate="0 90">AB</text>');

  expect(text.getAttribute('textLength')).toBe('510');
  expect(text.getAttribute('lengthAdjust')).toBe('spacingAndGlyphs');
  expect(text.getAttribute('rotate')).toBe('0 90');
});

it('removes only the leading editor pointer style and keeps visible declarations', () => {
  expect(serializedStyle('pointer-events:inherit')).toBe('');

  const style = serializedStyle('pointer-events:inherit;opacity:0.22;stroke-width:9;stroke:red');
  const rect = open(`<rect style="${style}"/>`);

  expect(rect.getAttribute('opacity')).toBe('0.22');
  expect(rect.getAttribute('stroke-width')).toBe('9');
  expect(rect.getAttribute('stroke')).toBe('red');
  expect(rect.hasAttribute('pointer-events')).toBe(false);
});

it('converts an absolute CSS transform and its origin to a local SVG matrix', () => {
  const original = globalThis.DOMMatrix;
  const matrix = jest.fn().mockImplementation(() => ({ a: 0, b: 1, c: -1, d: 0, e: 0, f: 0, is2D: true }));

  try {
    globalThis.DOMMatrix = matrix as unknown as typeof DOMMatrix;

    const rect = open('<rect style="transform:rotate(90deg);transform-origin:500px 500px"/>');

    expect(matrix).toHaveBeenCalledWith('rotate(90deg)');
    expect(rect.getAttribute('transform')).toBe('matrix(0 1 -1 0 1000 0)');
    expect(rect.hasAttribute('style')).toBe(false);
  } finally {
    globalThis.DOMMatrix = original;
  }
});

it('keeps nested viewport overflow, opacity and orientation when reopening a project', () => {
  const node = open(
    '<svg overflow="visible" transform="rotate(30 100 100)" opacity=".15" onclick="bad()"><rect width="10" height="20"/></svg>',
  );

  expect(node.getAttribute('overflow')).toBe('visible');
  expect(node.getAttribute('opacity')).toBe('.15');
  expect(node.getAttribute('transform')).toBe('rotate(30 100 100)');
  expect(node.hasAttribute('onclick')).toBe(false);
});

it('retains switch conditions and inherited and per-span text layout', () => {
  const node = open(
    '<switch><g requiredExtensions="urn:missing"><rect/></g><g letter-spacing="110"><text>X<tspan baseline-shift="sub">2</tspan></text></g></switch>',
  );

  expect(node.firstElementChild?.getAttribute('requiredExtensions')).toBe('urn:missing');
  expect(node.lastElementChild?.getAttribute('letter-spacing')).toBe('110');
  expect(node.querySelector('tspan')?.getAttribute('baseline-shift')).toBe('sub');
});

it('retains alpha masks, local offsets and marker overflow, without authorizing external offset references', () => {
  const defs = open(
    '<defs><mask mask-type="alpha"/><marker overflow="visible"/><filter><feOffset dx="20" dy="10" in="SourceGraphic" result="shifted" href="external" onload="bad()"/></filter></defs>',
  );
  const offset = defs.querySelector('feOffset')!;

  expect(defs.querySelector('marker')?.getAttribute('overflow')).toBe('visible');
  expect(defs.querySelector('mask')?.getAttribute('mask-type')).toBe('alpha');
  expect(offset.getAttribute('dx')).toBe('20');
  expect(offset.getAttribute('dy')).toBe('10');
  expect(offset.getAttribute('in')).toBe('SourceGraphic');
  expect(offset.getAttribute('result')).toBe('shifted');
  expect(offset.hasAttribute('href')).toBe(false);
  expect(offset.hasAttribute('onload')).toBe(false);
});
