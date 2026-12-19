import { analyzeSvg } from './analyzeSvg';

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'image/svg+xml');
const drawing = (body: string) =>
  parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -10 6000 3000">${body}</svg>`);
const rect = '<rect width="12" height="10"/>';

it('keeps the input untouched and makes separate filled and outline drawings in the original frame', async () => {
  const doc = drawing('<g transform="translate(2 3)" fill="blue">' + rect + '<circle r="4" fill="orange"/></g>');
  const original = doc.documentElement.outerHTML;
  const result = await analyzeSvg(doc, false);

  expect(doc.documentElement.outerHTML).toBe(original);
  expect(result).toMatchObject({ colors: 2, hasFill: true, layers: 1 });
  expect(parse(result.source).querySelector('circle')?.getAttribute('fill')).toBe('orange');
  expect(parse(result.grouped!).querySelector('rect')?.getAttribute('fill')).toBe('black');

  const outline = parse(result.outline!);

  expect(outline.documentElement.getAttribute('viewBox')).toBe('-20 -10 6000 3000');
  expect(outline.querySelector('g')?.getAttribute('transform')).toBe('translate(2 3)');
  expect(outline.querySelectorAll('[fill="none"][stroke="black"][vector-effect="non-scaling-stroke"]')).toHaveLength(2);
});

it('uses stylesheet, inline and inherited colors across the Board and Tag source layers', async () => {
  // jsdom supports insertRule, but lacks constructable stylesheet replacement and rule.style.item.
  const original = CSSStyleSheet.prototype.replaceSync;

  CSSStyleSheet.prototype.replaceSync = function (css) {
    for (const rule of css.match(/[^}]+}/g) ?? []) {
      const index = this.insertRule(rule, this.cssRules.length);
      const { style } = this.cssRules[index] as CSSStyleRule;

      style.item = (i) => style[i];
    }
  };

  try {
    const doc = drawing(
      '<style>.blue{fill:#0000ff}.cut{fill:none;stroke:#ff0000;stroke-width:.2}</style>' +
        '<g id="Board"><rect class="blue" width="5" height="5"/><path class="cut" d="M7 1H12V6Z"/></g>' +
        '<g id="Tag" style="fill:#00ff00"><circle cx="20" cy="4" r="3"/><rect width="4" height="5" fill="blue"/></g>',
    );
    const result = await analyzeSvg(doc, false);

    expect(result).toMatchObject({ colors: 3, hasFill: true, layers: 2 });
    expect(result.outline).not.toContain('<style');
    expect(result.source).toContain('<style');
    expect(result.grouped).toBeUndefined();
  } finally {
    CSSStyleSheet.prototype.replaceSync = original;
  }
});

it('finds the first named group, counts repeated labels separately and combines loose shapes', async () => {
  const doc = drawing(
    '<g xmlns:i="http://www.inkscape.org/namespaces/inkscape">' +
      '<g i:groupmode="layer" i:label="A">' +
      rect +
      '<g id="child">' +
      rect +
      '</g></g>' +
      '<g class="layer"><title>A</title>' +
      rect +
      '</g>' +
      '<g id="empty"/><g id="B">' +
      rect +
      '</g></g>' +
      rect +
      rect,
  );

  expect(await analyzeSvg(doc, false)).toMatchObject({ colors: 1, layers: 4 });
});

it('ignores unused definitions and hidden or unpainted shapes, allowing visibility overrides', async () => {
  const doc = drawing(
    '<defs><g id="ignored">' +
      rect +
      '</g></defs>' +
      '<g id="off" display="none">' +
      rect +
      '</g>' +
      '<g id="clear" opacity="0">' +
      rect +
      '</g>' +
      '<g id="blank" fill="#FFF">' +
      rect +
      '</g>' +
      '<g id="hidden" visibility="hidden">' +
      rect +
      '<circle r="3" visibility="visible" fill="red"/></g>' +
      '<g fill-opacity="0" stroke="blue" stroke-width="0">' +
      rect +
      '</g><line x2="5" fill="green"/>',
  );

  expect(await analyzeSvg(doc, false)).toMatchObject({ colors: 1, layers: 1 });
});

it('counts both paints on geometry, normalizes equivalent inks and preserves editable text', async () => {
  const doc = drawing(
    '<g fill="blue" stroke="red">' +
      rect +
      '</g>' +
      '<line x2="5" stroke="rgb(255,0,0)"/><text stroke="#f00" fill="orange">ABC</text>',
  );
  const result = await analyzeSvg(doc, false);

  expect(result).toMatchObject({ colors: 2, layers: 1 });
  expect(parse(result.outline!).querySelector('text')?.getAttribute('fill')).toBe('orange');
});

it('resolves local instances with inherited currentColor without touching clip geometry', async () => {
  const doc = drawing(
    '<defs><symbol id="tile"><path d="M0 0H10" stroke="currentColor" fill="none"/></symbol>' +
      '<clipPath id="c">' +
      rect +
      '</clipPath></defs>' +
      '<use href="#tile" color="blue" clip-path="url(#c)"/><use href="#tile" x="10" color="red"/>',
  );
  const result = await analyzeSvg(doc, false);

  expect(result).toMatchObject({ colors: 2, hasFill: false, layers: 1 });
  expect(parse(result.outline!).querySelector('clipPath rect')?.hasAttribute('stroke')).toBe(false);
});

it('keeps printing in full color without a wireframe', async () => {
  const result = await analyzeSvg(drawing('<g fill="red">' + rect + '</g>'), true);

  expect(result).toEqual({ layers: 1, source: expect.stringContaining('fill="red"') });
});

it('removes active and externally linked content and omits uncertain mixed artwork counts', async () => {
  const doc = drawing(
    '<script>alert(1)</script><foreignObject/><g onclick="alert(2)">' +
      rect +
      '</g>' +
      '<image href="https://example.com/image.png"/><use href="file:///drawing.svg#logo"/>',
  );
  const result = await analyzeSvg(doc, false);

  expect(result.source).not.toMatch(/script|foreignObject|onclick|https:|file:/);
  expect(result.colors).toBeUndefined();
  expect(result.layers).toBeUndefined();
  expect(doc.querySelector('script')).not.toBeNull();
});

it('omits the color estimate for paint servers', async () => {
  const result = await analyzeSvg(
    drawing('<linearGradient id="g"><stop offset="0"/></linearGradient><g fill="url(#g)">' + rect + '</g>'),
    false,
  );

  expect(result.colors).toBeUndefined();
  expect(result.layers).toBe(1);
});

it.each(['<use href="#loop" id="loop"/>', '<style>@media print{rect{fill:blue}}</style>'])(
  'retains only the original artwork for unsupported content %s',
  async (markup) => {
    expect(await analyzeSvg(drawing(rect + markup), false)).toEqual({ source: expect.stringContaining('<rect') });
  },
);

it('excludes empty geometry and provides a compact color sample for actual painted shapes', async () => {
  const doc = drawing(
    '<g id="unused" fill="red"><rect width="0" height="5"/><circle r="0"/><path d=""/></g>' +
      '<g id="shape" fill="#123456">' +
      rect +
      '</g>',
  );
  const result = await analyzeSvg(doc, false);

  expect(result).toMatchObject({ colors: 1, layers: 1, swatches: ['#123456'] });
});

it('collects paints across all instances without exposing invisible copies', async () => {
  const source = '<defs><rect id="tile" width="10" height="10"/></defs><use href="#tile" fill="blue"/>';
  const mixed = await analyzeSvg(drawing(source + '<use href="#tile" x="20" fill="none" stroke="red"/>'), false);

  expect(mixed).toMatchObject({ colors: 2, hasFill: true });
  expect(mixed.outline).toContain('non-scaling-stroke');

  const hidden = await analyzeSvg(drawing(source + '<use href="#tile" x="20" fill="none"/>'), false);

  expect(hidden).toMatchObject({ colors: 1, hasFill: true });
  expect(hidden.outline).toBeUndefined();
  expect(hidden.source).toContain('fill="none"');
});

it('counts auto radii, curves and stroked segments, excluding moves and fill-only edges', async () => {
  const doc = drawing(
    '<ellipse rx="5" fill="blue"/><ellipse rx="auto" ry="3" fill="red"/>' +
      '<path d="M0 0L5 6ZM2 3H8" fill="yellow"/><path d="M2 3" stroke="orange"/>' +
      '<path d="M0 0Q3 2 4 0" fill="green"/><path d="M0 0 3 4" stroke="black" fill="none"/>',
  );

  expect(await analyzeSvg(doc, false)).toMatchObject({ colors: 4, hasFill: true });
});

it.each(['<path stroke="red" d="M0 0 L"/>', '<path stroke="red" fill="none" marker-end="url(#mark)" d="M0 0L10 10"/>'])(
  'avoids advertising vector counts for incomplete or rasterized artwork %s',
  async (body) => {
    expect((await analyzeSvg(drawing(body + rect), false)).colors).toBeUndefined();
  },
);

it('keeps a local BMP in the isolated preview without permitting external images', async () => {
  const bmp = 'data:image/bmp;base64,Qk06AAAAAAAAADYAAAAoAAAAAQAAAAEAAAABABgAAAAAAAQAAAATCwAAEwsAAAAAAAAAAAAAAAAAAA==';
  const result = await analyzeSvg(
    drawing(`<image href="${bmp}"/><image href="https://example.org/other.bmp"/>`),
    false,
  );

  expect(result.source).toContain(bmp);
  expect(result.source).not.toContain('https:');
});

it('does not advertise a color removed by a transparent filter', async () => {
  const result = await analyzeSvg(
    drawing(
      '<defs><filter id="empty"><feFlood flood-opacity="0"/></filter></defs>' +
        '<rect width="20" height="20" fill="red" filter="url(#empty)"/>' +
        rect,
    ),
    false,
  );

  expect(result.colors).toBeUndefined();
});

it('recognizes direct layer titles after metadata without taking a nested title', async () => {
  const body = '<g class="layer"><desc>meta</desc><title>Cut</title>' + rect + '</g>' + rect;

  expect(await analyzeSvg(drawing(body), false)).toMatchObject({ layers: 2 });
});

it('omits uncertain estimates when hidden text has visible descendants', async () => {
  const body = '<text fill="red" visibility="hidden"><tspan visibility="visible">A</tspan></text>' + rect;
  const result = await analyzeSvg(drawing(body), false);

  expect(result.colors).toBeUndefined();
  expect(result.layers).toBeUndefined();
});

it('ignores empty polygon fills and butt caps while retaining line strokes and round dots', async () => {
  const line = '<line x1="5" x2="5" stroke="red"/>';
  const polygon = '<polygon points="0,0 10,10" fill="blue"/>';

  expect(await analyzeSvg(drawing(rect + line + polygon), false)).toMatchObject({ colors: 1 });
  expect(
    await analyzeSvg(
      drawing(
        rect +
          '<g stroke-linecap="round">' +
          line +
          '</g>' +
          polygon.replace('fill="blue"', 'fill="none" stroke="blue"'),
      ),
      false,
    ),
  ).toMatchObject({ colors: 3 });
});

it('omits uncertain estimates for a nested viewport unless overflow is visible', async () => {
  const nested = '<svg width="20" height="20"><rect x="31" width="5" height="5" fill="red"/></svg>';
  const clipped = await analyzeSvg(drawing(nested + rect), false);

  expect(clipped.colors).toBeUndefined();
  expect(clipped.layers).toBeUndefined();
  expect(clipped.source).toContain('x="31"');
  expect(await analyzeSvg(drawing(nested.replace('<svg ', '<svg overflow="visible" ') + rect), false)).toMatchObject({
    colors: 2,
  });
});

it.each(['fill-opacity', 'stroke-opacity', 'stroke-width'])(
  'omits estimates when a child text run restores %s',
  async (property) => {
    const paint = property === 'fill-opacity' ? 'fill="red"' : 'fill="none" stroke="blue"';
    const body = `<text ${paint} ${property}="0"><tspan ${property}="1">F</tspan></text>`;
    const result = await analyzeSvg(drawing(body + rect), false);

    expect(result.colors).toBeUndefined();
    expect(result.layers).toBeUndefined();
  },
);
