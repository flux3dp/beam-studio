jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ use_layer_color: true }) },
}));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  attributeMap: { speed: 'data-speed' },
  getData: (layer: Element, key: string) => Number(layer.getAttribute('data-' + key) ?? 1),
  innerEngravingConfigKeys: [],
}));
jest.mock('./beamArtwork', () => ({
  artworkOf: (layer: Element) =>
    Array.from(layer.children).filter((node) => !['filter', 'title'].includes(node.localName)),
}));
jest.mock('./placementMatrix', () => ({
  placementMatrix: jest.fn(() => ({ a: 0, b: 1, c: -1, d: 0, e: 50, f: 100 })),
}));

import NS from '@core/app/constants/namespaces';
import { href } from '@core/app/svgedit/bitmapInstances/model';

import type { Design } from './install';
import { placementMatrix } from './placementMatrix';
import { renderPreview } from './renderPreview';
import type { MultiFileOptions } from './types';

const settings: MultiFileOptions = {
  gapX: 2,
  gapY: 2,
  height: 150,
  mergeBy: 'settings',
  mode: 'auto',
  nesting: true,
  width: 220.5,
};
const box = { height: 40, width: 100, x: 13, y: 12 };
const place = (index: number) => ({ index, rotation: 90, x: 22, y: 44 });
const design = (layers: string, defs = '', beam = true): Design => {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="${NS.SVG}" xmlns:xlink="${NS.XLINK}"><defs>${defs}</defs>${layers}</svg>`,
    'image/svg+xml',
  );
  const file = new File([], 'sheet.beam');

  return {
    beam,
    file,
    source: {
      defs: Array.from(doc.querySelectorAll<SVGElement>('svg > defs > *')),
      layers: Array.from(doc.querySelectorAll<SVGGElement>('svg > g')),
      name: file.name,
    },
  };
};
const read = async (blob: Blob) => {
  expect(blob.type).toBe('image/svg+xml');

  const reader = new FileReader();
  const xml = await new Promise<string>((resolve, reject) => {
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
  const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');

  expect(doc.querySelector('parsererror')).toBeNull();

  return doc;
};

beforeEach(() => jest.clearAllMocks());

test('renders only the selected sheet, with original order, batch votes and the installation matrix', async () => {
  const designs = [
    design('<g data-color="#abc"><title>First</title><rect id="other"/></g>', '<symbol id="elsewhere"/>'),
    design(`<g data-color="#123"><title>Cut</title><path id="one" fill="none" stroke="red" stroke-width="0.02" transform="translate(4 3)"/></g>
      <g data-speed="30" opacity="0.5"><title>Mark</title><rect id="two"/></g>
      <g display="none"><title>Hidden</title><rect id="hidden"/></g>`),
    design('<g><title>Cut</title><circle id="three" fill="red"/></g>'),
    design('<g><title>Cut</title><rect id="nonBeam"/></g>', '', false),
  ];
  const page = [place(3), place(2), place(1)];
  const before = designs[1].source.layers[0].outerHTML;
  const live = document.body.innerHTML;
  const doc = await read(
    renderPreview(
      designs,
      designs.map(() => box),
      page,
      settings,
    ),
  );
  const root = doc.documentElement;

  expect(root.getAttribute('viewBox')).toBe('0 0 2205 1500');
  expect(root.getAttribute('width')).toBe('2205');
  expect(root.getAttribute('height')).toBe('1500');
  expect(doc.querySelector('#elsewhere,#hidden,#other')).toBeNull();
  expect(Array.from(doc.querySelectorAll('svg > g > title'), (node) => node.textContent)).toEqual([
    'Cut',
    'Mark',
    'Cut',
  ]);
  expect(Array.from(doc.querySelectorAll('[id]'), (node) => node.id)).toEqual(['one', 'three', 'two', 'nonBeam']);
  expect(doc.querySelector('#one')?.parentElement?.parentElement?.getAttribute('color')).toBe('#AABBCC');
  expect(doc.querySelector('#one')?.getAttribute('stroke')).toBe('currentColor');
  expect(doc.querySelector('#one')?.hasAttribute('stroke-width')).toBe(false);
  expect(doc.querySelector('#one')?.getAttribute('fill')).toBe('none');
  expect(doc.querySelector('#one')?.getAttribute('transform')).toBe('translate(4 3)');
  expect(doc.querySelector('#one')?.parentElement?.getAttribute('transform')).toBe('matrix(0 1 -1 0 50 100)');
  expect(doc.querySelector('#two')?.parentElement?.parentElement?.getAttribute('opacity')).toBe('0.5');
  expect(placementMatrix).toHaveBeenNthCalledWith(1, box, page[2]);
  expect(doc.querySelector('style')?.textContent).toContain('non-scaling-stroke');
  expect(designs[1].source.layers[0].outerHTML).toBe(before);
  expect(document.body.innerHTML).toBe(live);
  expect(page.map(({ index }) => index)).toEqual([3, 2, 1]);
});

test('separate pages keep positions, original print colours and the source layer names', async () => {
  const designs = [
    design('<g><title>Cut</title><path id="previous"/></g>'),
    design(`<g data-fullcolor="1"><title>Cut</title><rect id="ink" x="56" fill="#812328"/></g>
       <g><title>Score</title><line stroke="#ef0000"/></g>`),
  ];
  const doc = await read(renderPreview(designs, [], [place(1)], { ...settings, mode: 'separate' }));

  expect(placementMatrix).not.toHaveBeenCalled();
  expect(doc.querySelector('[transform],#previous')).toBeNull();
  expect(doc.querySelector('#ink')?.getAttribute('fill')).toBe('#812328');
  expect(doc.querySelector('#ink')?.getAttribute('x')).toBe('56');
  expect(doc.querySelectorAll('svg > g')).toHaveLength(2);
});

test('restores vector symbols and retains only embedded display pixels, including bitmap uses', async () => {
  const data = 'data:image/png;base64,iVBORw0KGgo=';
  const source = design(
    `<g data-color="#123456"><title>Cut</title>
       <use id="shape" xlink:href="#source_image"/><use id="copy" data-bitmap="1" href="#photo"/>
       <image id="direct" xlink:href="${data}" origImage="blob:original"/>
     </g>`,
    `<symbol id="source"><path d="M0 0L2 5" fill="none" stroke="blue"/></symbol>
     <symbol id="source_image" data-origin-symbol="source"><image href="blob:cached"/></symbol>
     <symbol id="photo" data-bitmap="1"><image href="${data}"/></symbol>`,
  );
  const originals = source.source.defs.map((node) => node.outerHTML);
  const doc = await read(renderPreview([source], [box], [place(0)], settings));

  expect(href(doc.getElementById('shape')!)).toBe('#source');
  expect(doc.querySelector('#source path')?.getAttribute('stroke')).toBe('currentColor');
  expect(doc.querySelector('#source_image')).toBeNull();
  expect(href(doc.getElementById('copy')!)).toBe('#photo');
  expect(href(doc.querySelector('#photo image')!)).toBe(data);
  expect(href(doc.getElementById('direct')!)).toBe(data);

  const tint = doc.querySelector('filter')!;

  expect(doc.getElementById('direct')?.getAttribute('filter')).toBe(`url(#${tint.id})`);
  expect(doc.getElementById('copy')?.getAttribute('filter')).toBe(`url(#${tint.id})`);
  expect(doc.documentElement.outerHTML).not.toContain('blob:');
  expect(source.source.defs.map((node) => node.outerHTML)).toEqual(originals);
});

test('blocks activity and external resources without breaking local clips or references', async () => {
  const source = design(
    `<g><title>Print</title><g onload="run()" xml:base="https://untrusted/" clip-path="url(#frame)">
      <script>run()</script><animate href="#frame"/><foreignObject/><image href="https://untrusted/"/>
      <image href="data:image/svg+xml;base64,AA=="/><use xlink:href="javascript:run()"/>
      <rect style="fill:url(https://untrusted/)"/><style>@import 'https://untrusted/';</style>
    </g></g>`,
    '<clipPath id="frame"><circle r="13"/></clipPath>',
  );
  const doc = await read(renderPreview([source], [box], [place(0)], settings));

  expect(doc.documentElement.outerHTML).not.toMatch(
    /run\(\)|untrusted|javascript|foreignObject|animate|data:image\/svg/,
  );
  expect(doc.querySelector('[clip-path]')?.getAttribute('clip-path')).toBe('url(#frame)');
  expect(doc.getElementById('frame')).not.toBeNull();
});
