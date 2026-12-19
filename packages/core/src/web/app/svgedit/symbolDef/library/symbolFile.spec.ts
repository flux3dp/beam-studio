jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getLayerElementByName: jest.fn() }));
jest.mock('@core/app/svgedit/workarea', () => ({ model: 'fbm1' }));

import {
  buildSymbolFile,
  collectReferencedDefs,
  getReferencedIds,
  parseSymbolFile,
  renameSymbolFile,
  replaceIdsInCss,
  replaceReferences,
} from './symbolFile';

const file = `<?xml version="1.0" encoding="utf-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" data-symbol-file-version="1" data-workarea="ado1">
  <metadata><thumbnail>data:image/png;base64,AAA</thumbnail></metadata>
  <g class="layer" data-color="#ff0000" data-speed="20"><title>Cut</title></g>
  <defs>
    <symbol data-symbol-def="def-1" data-symbol-name="Badge" data-symbol-version="1">
      <g data-symbol-layer="Cut"><rect width="10" height="10" /></g>
    </symbol>
    <clipPath id="clip"><rect width="5" height="5" /></clipPath>
  </defs>
</svg>`;

const svg = (markup: string): Element =>
  new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${markup}</svg>`,
    'image/svg+xml',
  ).documentElement;

describe('test symbolFile', () => {
  beforeAll(() => {
    // the real whitelist, with the few helpers of svgedit it reads
    const { NS } = window.svgedit;

    Object.assign(window.svgedit, {
      browser: { ...window.svgedit.browser, isGecko: () => false },
      getReverseNS: () => Object.fromEntries(Object.entries(NS).map(([name, uri]) => [uri, name.toLowerCase()])),
      utilities: {
        getHref: (elem: Element) => elem.getAttributeNS(NS.XLINK, 'href') ?? elem.getAttribute('href'),
        getUrlFromAttr: (value: string) => /^url\(\s*['"]?([^'")\s]+)/.exec(value)?.[1] ?? null,
        setHref: (elem: Element, value: string) => elem.setAttributeNS(NS.XLINK, 'xlink:href', value),
      },
    });
    require('../../../../../../public/js/lib/svgeditor/sanitize.js');
  });

  test('getReferencedIds finds href, url() and imported symbol ids', () => {
    const root = svg(
      '<g clip-path="url(#clip)"><use xlink:href="#sym" data-origin-symbol="orig" /><rect fill="url(\'#grad\')" /></g>',
    );

    expect(getReferencedIds(root).sort()).toEqual(['clip', 'grad', 'orig', 'sym']);
  });

  test('replaceReferences rewrites only the mapped ids', () => {
    const root = svg('<g clip-path="url(#clip)"><use xlink:href="#sym" /><use href="#other" /></g>');

    replaceReferences(
      root,
      new Map([
        ['clip', 'svg_9'],
        ['sym', 'svg_10'],
      ]),
    );

    expect(root.querySelector('g')!.getAttribute('clip-path')).toBe('url(#svg_9)');
    expect(root.querySelectorAll('use')[0].getAttribute('xlink:href')).toBe('#svg_10');
    expect(root.querySelector('use[href]')!.getAttribute('href')).toBe('#other');
  });

  test('parseSymbolFile reads the definition, layers, extra defs and thumbnail', () => {
    const parsed = parseSymbolFile(file)!;

    expect(parsed.id).toBe('def-1');
    expect(parsed.name).toBe('Badge');
    expect(parsed.workarea).toBe('ado1');
    expect(parsed.thumbnail).toBe('data:image/png;base64,AAA');
    expect(parsed.layers).toHaveLength(1);
    expect(parsed.layers[0].getAttribute('data-color')).toBe('#ff0000');
    expect(parsed.layers[0].querySelector('title')!.textContent).toBe('Cut');
    expect(parsed.def.getAttribute('data-symbol-version')).toBe('1');
    expect(parsed.extraDefs.map((elem) => elem.id)).toEqual(['clip']);
  });

  test('checks the embedded symbol version and keeps reading legacy definitions', () => {
    expect(parseSymbolFile(file.replace('data-symbol-version="1"', 'data-symbol-version="2"'))).toBeNull();
    expect(parseSymbolFile(file.replace('data-symbol-version="1"', ''))?.name).toBe('Badge');
  });

  test('metadata in nested groups cannot replace visible artwork', () => {
    const replace = (content: string) => file.replace('<rect width="10" height="10" />', content);

    expect(parseSymbolFile(replace('<g><g><title>Empty</title></g></g>'))).toBeNull();
    expect(parseSymbolFile(replace('<g><g><title>Full</title><rect /></g></g>'))?.name).toBe('Badge');
  });

  test('parseSymbolFile refuses a definition without a layer group', () => {
    const damaged = file.replace('<g data-symbol-layer="Cut">', '<g>');

    expect(damaged).not.toBe(file);
    expect(parseSymbolFile(damaged)).toBeNull();
  });

  test('parseSymbolFile leaves out what is not a canvas object in a layer group, nested content kept', () => {
    const withExtras = file.replace(
      '<g data-symbol-layer="Cut">',
      '<g data-symbol-layer="Cut"><title>Cut</title><desc>note</desc><g id="grp"><title>kept</title><rect /></g>',
    );
    const parsed = parseSymbolFile(withExtras)!;
    const content = Array.from(parsed.def.querySelector('[data-symbol-layer="Cut"]')!.children);

    expect(content.map((child) => child.tagName)).toEqual(['g', 'rect']);
    // only the direct children are the objects that get laid out
    expect(parsed.def.querySelector('#grp > title')).not.toBeNull();
  });

  test('parseSymbolFile drops a layer group left empty, and refuses the file when none is left', () => {
    const oneEmpty = file.replace(
      '<g data-symbol-layer="Cut">',
      '<g data-symbol-layer="Score"><title>Score</title></g><g data-symbol-layer="Cut">',
    );
    const parsed = parseSymbolFile(oneEmpty)!;

    expect(Array.from(parsed.def.children).map((group) => group.getAttribute('data-symbol-layer'))).toEqual(['Cut']);

    const allEmpty = file.replace('<rect width="10" height="10" />', '<title>only</title>');

    expect(allEmpty).not.toBe(file);
    expect(parseSymbolFile(allEmpty)).toBeNull();
  });

  test('parseSymbolFile takes out what the canvas whitelist does not allow', () => {
    const hostile = file
      .replace(
        '<rect width="10" height="10" />',
        '<rect width="10" height="10" onclick="alert(1)" /><script>alert(2)</script>',
      )
      .replace(
        '<clipPath id="clip">',
        '<clipPath id="clip" onload="alert(3)"><foreignObject><iframe src="https://example.com" /></foreignObject>',
      )
      .replace('data-speed="20">', 'data-speed="20" onmouseover="alert(4)">')
      .replace('</symbol>', '<use xlink:href="https://example.com/x.svg#a" /></symbol>');
    const parsed = parseSymbolFile(hostile)!;
    const all = [parsed.def, ...parsed.extraDefs, ...parsed.layers].flatMap((elem) => [
      elem,
      ...Array.from(elem.querySelectorAll('*')),
    ]);

    expect(all.flatMap((elem) => elem.getAttributeNames()).filter((name) => name.startsWith('on'))).toEqual([]);
    expect(all.map((elem) => elem.tagName).filter((tag) => ['iframe', 'script', 'use'].includes(tag))).toEqual([]);
    // the symbol itself is whole
    expect(parsed.name).toBe('Badge');
    expect(parsed.thumbnail).toBe('data:image/png;base64,AAA');
    expect(parsed.def.querySelector('[data-symbol-layer="Cut"] > rect')!.getAttribute('width')).toBe('10');
    expect(parsed.layers[0].getAttribute('data-speed')).toBe('20');
    expect(parsed.extraDefs.map((elem) => elem.id)).toEqual(['clip']);
  });

  test('parseSymbolFile sanitizes a definition wherever the file hides it', () => {
    const symbol =
      '<symbol data-symbol-def="d" data-symbol-name="N"><g data-symbol-layer="L"><script>alert(1)</script><rect onclick="alert(2)" /></g></symbol>';
    const head =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg" data-symbol-file-version="1">';
    const hasHostile = (elem: Element) =>
      !!elem.querySelector('script, iframe, foreignObject') ||
      [elem, ...Array.from(elem.querySelectorAll('*'))].some((node) =>
        node.getAttributeNames().some((name) => name.startsWith('on')),
      );

    // defs inside a group that is no layer: found nowhere but at the top, and clean if it were
    const nested = new DOMParser().parseFromString(`${head}<g><defs>${symbol}</defs></g></svg>`, 'image/svg+xml');

    expect(
      parseSymbolFile(`${head}<g><defs>${symbol}<foreignObject><iframe /></foreignObject></defs></g></svg>`),
    ).toBeNull();
    expect(nested.querySelector('script')).not.toBeNull(); // the fixture is hostile
    // a prefixed defs is not the defs of a symbol file
    expect(parseSymbolFile(`${head}<s:defs>${symbol}</s:defs></svg>`)).toBeNull();

    const parsed = parseSymbolFile(`${head}<defs>${symbol}<g><script>alert(3)</script></g></defs></svg>`)!;

    expect(hasHostile(parsed.def)).toBe(false);
    expect(parsed.extraDefs.some(hasHostile)).toBe(false);
  });

  test('parseSymbolFile keeps the original of an image and drops what points outside the file', () => {
    const parsed = parseSymbolFile(
      file
        .replace(
          '<rect width="10" height="10" />',
          `<image id="in" xlink:href="data:image/png;base64,BBB" origImage="data:image/png;base64,CCC" />
           <image id="out" xlink:href="https://example.com/a.png" origImage="https://example.com/b.png" />
           <g><a id="link" xlink:href="javascript:alert(1)"><rect /></a></g>`,
        )
        .replace(
          '<clipPath id="clip">',
          `<style>@import url(https://example.com/x.css); body { display: none }</style>
           <symbol id="svg_5"><style>@import url(https://example.com/y.css);#svg_5 .a { fill: red }</style></symbol>
           <clipPath id="clip">`,
        )
        .replace('data:image/png;base64,AAA', 'https://example.com/thumb.png'),
    )!;
    const byId = (id: string) => parsed.def.querySelector(`[id="${id}"]`)!;

    expect(byId('in').getAttribute('xlink:href')).toBe('data:image/png;base64,BBB');
    expect(byId('in').getAttribute('origImage')).toBe('data:image/png;base64,CCC');
    expect(byId('out').getAttributeNames()).toEqual(['id']);
    expect(byId('link').getAttributeNames()).toEqual(['id']);
    // only the CSS of an imported SVG symbol stays, and it loads nothing
    expect(parsed.extraDefs.map((elem) => elem.tagName)).toEqual(['symbol', 'clipPath']);
    expect(parsed.extraDefs[0].querySelector('style')!.textContent).toBe('#svg_5 .a { fill: red }');
    expect(parsed.thumbnail).toBe('');
  });

  test('replaceReferences rewrites each attribute once: new ids may equal old ones or begin like them', () => {
    const root = svg('<g filter="url(#svg_1) url(#svg_12)" clip-path="url(#svg_2)"><use xlink:href="#svg_1" /></g>');

    replaceReferences(
      root,
      new Map([
        ['svg_1', 'svg_2'],
        ['svg_2', 'svg_12'],
        ['svg_12', 'svg_1'],
      ]),
    );

    expect(root.querySelector('g')!.getAttribute('filter')).toBe('url(#svg_2) url(#svg_1)');
    expect(root.querySelector('g')!.getAttribute('clip-path')).toBe('url(#svg_12)');
    expect(root.querySelector('use')!.getAttribute('xlink:href')).toBe('#svg_2');
  });

  test('replaceIdsInCss rewrites id selectors and url() references, whole ids only', () => {
    const idMap = new Map([
      ['def3', 'svg_4'],
      ['svg_1', 'svg_12'],
      ['svg_12', 'svg_3'],
    ]);

    expect(
      replaceIdsInCss('#svg_1 .st0{fill:url(#def3);stroke:#ff0000} #svg_12>#def30{clip-path:url(#svg_12)}', idMap),
    ).toBe('#svg_12 .st0{fill:url(#svg_4);stroke:#ff0000} #svg_3>#def30{clip-path:url(#svg_3)}');
  });

  test('parseSymbolFile rejects other files and versions', () => {
    expect(parseSymbolFile('not xml')).toBeNull();
    expect(parseSymbolFile('<svg xmlns="http://www.w3.org/2000/svg"><defs /></svg>')).toBeNull();
    expect(parseSymbolFile(file.replace('data-symbol-file-version="1"', 'data-symbol-file-version="2"'))).toBeNull();
  });

  test('renameSymbolFile renames the definition and keeps the rest', () => {
    const parsed = parseSymbolFile(renameSymbolFile(file, 'Logo'))!;

    expect(parsed.name).toBe('Logo');
    expect(parsed.id).toBe('def-1');
    expect(parsed.layers).toHaveLength(1);
  });
});

describe('portable symbol artwork', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test('an unreadable original picture cannot be saved as a temporary URL in a portable symbol', async () => {
    const root = svg(
      '<symbol data-symbol-def="s"><g data-symbol-layer="Cut"><image href="data:image/png;base64,AA" origImage="blob:gone"/></g></symbol>',
    );
    const previous = globalThis.fetch;

    globalThis.fetch = jest.fn().mockResolvedValue({ blob: async () => new Blob(['missing']), ok: false });
    try {
      const write = () =>
        buildSymbolFile({
          def: root.querySelector('symbol')!,
          extraDefs: [],
          layers: new Map(),
          thumbnail: '',
          workarea: 'fbm1',
        });

      await expect(write()).rejects.toThrow();
      globalThis.fetch = jest
        .fn()
        .mockResolvedValue({ blob: async () => new Blob(['A'], { type: 'image/png' }), ok: true });

      const restored = parseSymbolFile(await write());

      expect(restored?.def.querySelector('image')?.getAttribute('origImage')).toBe('data:image/png;base64,QQ==');
      expect(root.querySelector('image')?.getAttribute('origImage')).toBe('blob:gone');
    } finally {
      globalThis.fetch = previous;
    }
  });

  test('keeps a nested gradient inside its owner instead of exporting the same id twice', () => {
    document.body.innerHTML = `<svg><defs>
      <symbol id="badge"><use href="#logo"/></symbol>
      <symbol id="logo"><linearGradient id="ink"/><path fill="url(#ink)"/></symbol>
    </defs></svg>`;

    expect(collectReferencedDefs(document.getElementById('badge')!).map((node) => node.id)).toEqual(['logo']);
  });

  test('exports a gradient referenced only by an imported symbol stylesheet', () => {
    document.body.innerHTML = `<svg><defs>
      <symbol id="badge"><use href="#logo"/></symbol>
      <symbol id="logo"><style>#logo path { fill: url("#ink"); }</style><path/></symbol>
      <linearGradient id="ink"/>
    </defs></svg>`;

    expect(collectReferencedDefs(document.getElementById('badge')!).map((node) => node.id)).toEqual(['logo', 'ink']);
  });

  test('rewriting a selector or paint reference never changes a matching hex color', () => {
    const css = '#abc .mark { stroke: #abc; fill: url(#abc) }';

    expect(replaceIdsInCss(css, new Map([['abc', 'svg_9']]))).toBe('#svg_9 .mark { stroke: #abc; fill: url(#svg_9) }');
  });
});
