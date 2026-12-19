import path from 'node:path';

import NS from '@core/app/constants/namespaces';

import { serializedClass, serializedStyle } from './serializedStyle';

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

it('uses the winning inline declaration and scopes numeric custom properties to descendants', () => {
  expect(Number(open('<rect style="opacity:.2;opacity:.7"/>').getAttribute('opacity'))).toBe(0.7);

  // JSDOM drops var() on opacity during parsing. The same declarations
  // on SVG fill-opacity reach the sanitizer, including inherited values.
  const group = open(
    '<g style="--fade:.15"><g style="--fade:.4"><circle style="fill-opacity:var(--fade)"/></g>' +
      '<rect style="fill-opacity:var(--fade)"/><rect style="fill-opacity:var(--other,.25)"/></g>',
  );

  expect(Array.from(group.querySelectorAll('rect,circle'), (el) => Number(el.getAttribute('fill-opacity')))).toEqual([
    0.4, 0.15, 0.25,
  ]);
  expect(group.querySelector('[style]')).toBeNull();
  expect(group.hasAttribute('style')).toBe(false);
});

it('keeps a relative transform for its rendered reference box without copying arbitrary inline CSS', () => {
  const rect = open(
    '<rect width="300" style="transform-box:fill-box;transform:translateX(50%);background-image:url(https://invalid.test/x);opacity:.75"/>',
  ) as SVGElement;

  expect(rect.style.transform).toBe('translateX(50%)');
  expect(rect.style.transformBox).toBe('fill-box');
  expect(Number(rect.getAttribute('opacity'))).toBe(0.75);
  expect(rect.style.backgroundImage).toBe('');
});

it('keeps intersecting local clips, inherited mask paint and stretched patterns', () => {
  const defs = open(
    '<defs><clipPath id="a"/><clipPath clip-path="url(#a)" clip-rule="evenodd"/>' +
      '<mask fill="white" stroke="url(#ink)"/><pattern preserveAspectRatio="none"/></defs>',
  );
  const clip = defs.querySelectorAll('clipPath')[1];

  expect(clip.getAttribute('clip-path')).toBe('url(#a)');
  expect(clip.getAttribute('clip-rule')).toBe('evenodd');
  expect(defs.querySelector('mask')!.getAttribute('fill')).toBe('white');
  expect(defs.querySelector('mask')!.getAttribute('stroke')).toBe('url(#ink)');
  expect(defs.querySelector('pattern')!.getAttribute('preserveAspectRatio')).toBe('none');
});

it('routes local filter results and retains drop shadow settings without scripts or links', () => {
  const filter = open(
    '<filter><feGaussianBlur stdDeviation="2" in="SourceGraphic" result="blur"/>' +
      '<feDropShadow in="blur" dx="90" dy="10" stdDeviation="4" flood-color="red" onclick="bad()" href="outside"/></filter>',
  );
  const shadow = filter.querySelector('feDropShadow')!;

  expect(filter.firstElementChild!.getAttribute('in')).toBe('SourceGraphic');
  expect(filter.firstElementChild!.getAttribute('result')).toBe('blur');
  expect(['in', 'dx', 'dy', 'stdDeviation', 'flood-color'].map((key) => shadow.getAttribute(key))).toEqual([
    'blur',
    '90',
    '10',
    '4',
    'red',
  ]);
  expect(shadow.hasAttribute('href')).toBe(false);
  expect(shadow.hasAttribute('onclick')).toBe(false);
});

it('preserves glyph offset lists and individual span decorations', () => {
  const text = open('<text dx="30 60" dy="90 30"><tspan text-decoration="line-through">World</tspan></text>');

  expect(text.getAttribute('dx')).toBe('30 60');
  expect(text.getAttribute('dy')).toBe('90 30');
  expect(text.firstElementChild!.getAttribute('text-decoration')).toBe('line-through');
});

it('disallows external, escaped and variable paint URLs without removing local references', () => {
  const defs = open(
    '<defs><mask fill=" URL(https://invalid.test/x)" stroke="url(#ok) url(https://invalid.test/y)"/>' +
      '<clipPath clip-path="url(&quot;#local&quot;)"/>' +
      '<mask style="--paint:url(https://invalid.test/z);fill:var(--paint)"/>' +
      '<rect mask="image-set(&quot;https://invalid.test/x&quot; 1x)"/>' +
      '<clipPath clip-path="u\\72l(https://invalid.test/x)"/></defs>',
  );

  expect(defs.querySelector('clipPath')!.getAttribute('clip-path')).toBe('url("#local")');
  expect(defs.outerHTML).not.toContain('invalid.test');
  expect(defs.outerHTML).not.toContain('var(');
});

it('preserves the transformation pivot, nested stroke, marker fill and gradient focal radius', () => {
  const group = open(
    '<g><switch transform="translate(75)"><svg fill="none" stroke="black" stroke-width="18">' +
      '<rect transform="rotate(45)" transform-origin="400 400"/></svg></switch>' +
      '<defs><radialGradient fr="45%"/><marker fill="none" stroke="red"/></defs></g>',
  );

  expect(group.querySelector('switch')?.getAttribute('transform')).toBe('translate(75)');
  expect(group.querySelector('rect')?.getAttribute('transform-origin')).toBe('400 400');
  expect(group.querySelector('svg')?.getAttribute('stroke-width')).toBe('18');
  expect(group.querySelector('marker')?.getAttribute('fill')).toBe('none');
  expect(group.querySelector('radialGradient')?.getAttribute('fr')).toBe('45%');
});

it('keeps local filter operations and their routing without admitting arbitrary filter attributes', () => {
  const filter = open(
    '<filter><feMorphology operator="erode" radius="25" result="a" href="external"/>' +
      '<feComposite operator="in" in="a" in2="SourceGraphic" result="b"/>' +
      '<feMerge><feMergeNode in="a"/><feMergeNode in="b" onclick="bad()"/></feMerge></filter>',
  );

  expect(filter.querySelector('feMorphology')?.getAttribute('radius')).toBe('25');
  expect(filter.querySelector('feComposite')?.getAttribute('in2')).toBe('SourceGraphic');
  expect(Array.from(filter.querySelectorAll('feMergeNode'), (node) => node.getAttribute('in'))).toEqual(['a', 'b']);
  expect(filter.querySelector('[href],[onclick]')).toBeNull();
});

it('preserves spaces, contiguous runs and length calibration without adding whitespace to legacy spans', () => {
  const text = open(
    '<text>red <tspan>and</tspan> blue<tspan>!</tspan><textPath textLength="700" lengthAdjust="spacingAndGlyphs"> ABC</textPath></text>',
  );

  expect(text.textContent).toBe('red and blue! ABC');
  expect(text.querySelector('textPath')?.getAttribute('lengthAdjust')).toBe('spacingAndGlyphs');
  expect(text.querySelector('textPath')?.getAttribute('textLength')).toBe('700');
  expect(open('<text>\n  <tspan>A</tspan>\n  <tspan>B</tspan>\n</text>').textContent).toBe('AB');
});

it('retains currentColor and alpha transfer functions without expanding reference permissions', () => {
  const group = open(
    '<g><rect color="white" fill="currentColor"/><filter><feComponentTransfer in="SourceAlpha">' +
      '<feFuncA type="linear" slope="0.4" onclick="bad()"/></feComponentTransfer></filter></g>',
  );

  expect(group.querySelector('rect')?.getAttribute('color')).toBe('white');
  expect(group.querySelector('feComponentTransfer')?.getAttribute('in')).toBe('SourceAlpha');
  expect(group.querySelector('feFuncA')?.getAttribute('slope')).toBe('0.4');
  expect(group.querySelector('feFuncA')?.hasAttribute('onclick')).toBe(false);
});

it('keeps text casing but rejects externally referenced motion paths', () => {
  const text = open('<text style="text-transform:uppercase;offset-path:url(https://invalid.test/p)">abc</text>');

  expect((text as SVGElement).style.textTransform).toBe('uppercase');
  expect(text.outerHTML).not.toContain('invalid.test');
});

it('keeps layer text spacing, local markers and displacement inputs', () => {
  const group = open(
    '<g word-spacing="90" marker-end="url(#endpoint)"><filter>' +
      '<feDisplacementMap in="SourceGraphic" in2="mask" scale="80" xChannelSelector="A" yChannelSelector="A" href="outside"/>' +
      '</filter></g>',
  );

  expect(group.getAttribute('word-spacing')).toBe('90');
  expect(group.getAttribute('marker-end')).toBe('url(#endpoint)');

  const effect = group.querySelector('feDisplacementMap')!;

  expect(effect.getAttribute('in2')).toBe('mask');
  expect(effect.getAttribute('xChannelSelector')).toBe('A');
  expect(effect.hasAttribute('href')).toBe(false);
});

it('keeps the CSS white-space mode on simple labels', () => {
  const text = open('<text style="white-space:pre">A    B</text>') as SVGElement;

  expect(text.style.whiteSpace).toBe('pre');
  expect(text.textContent).toBe('A    B');
});

it('drops editor tokens in any position and keeps the artwork classes', () => {
  expect(serializedClass('se_frame engraving')).toBe('engraving');
  expect(serializedClass('cut se_selected outline')).toBe('cut outline');
  expect(serializedClass('se_frame')).toBe('');
  expect(serializedClass('rose_mark')).toBe('rose_mark');
});
