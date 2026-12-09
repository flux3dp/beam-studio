jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getLayerElementByName: jest.fn() }));
jest.mock('@core/app/svgedit/workarea', () => ({ model: 'fbm1' }));

import { getReferencedIds, parseSymbolFile, renameSymbolFile, replaceReferences } from './symbolFile';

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
    expect(parsed.extraDefs.map((elem) => elem.id)).toEqual(['clip']);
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
