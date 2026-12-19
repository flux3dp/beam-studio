import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import selectionManager from '@core/app/svgedit/selection';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import type { TextPlacement } from '@core/helpers/svg-preprocessing/editableText';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { ImportType } from '@core/interfaces/ImportSvg';

import importSvgString from '../../importSvgString';

import { insertGuideSource, insertText } from './insertText';
import { processOutputData } from './processOutputData';

const mockCleanup = jest.fn();

jest.mock('./insertText', () => ({ insertGuideSource: jest.fn(), insertText: jest.fn() }));
jest.mock('../../importSvgString', () => jest.fn(async () => []));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) => callback({ Canvas: { cleanupElement: (element: Element) => mockCleanup(element) } }),
  getSVGEdit: () => ({
    utilities: { text2xml: (xml: string) => new DOMParser().parseFromString(xml, 'image/svg+xml') },
  }),
}));
jest.mock('@core/implementations/fileSystem', () => ({}));

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'image/svg+xml');
const svgBlob = (body: string) =>
  Object.assign(new Blob(), {
    text: async () => `<svg xmlns="http://www.w3.org/2000/svg" width="100" viewBox="0 0 100 100">${body}</svg>`,
  });
const stroke = '<path fill="none" stroke-dasharray="7.055556 3.527778" stroke-linecap="round" d="M0 0h10"/>';
const original = svgBlob('');
const options = (type: ImportType) => ({
  parentCmd: {} as IBatchCommand,
  targetModule: LayerModule.LASER_10W_DIODE,
  type,
});

beforeEach(() => {
  jest.clearAllMocks();
  document.body.innerHTML = '<svg id="svgcontent"></svg>';
});

test.each(['color', 'nolayer', 'layer'] as const)(
  'passes normalized physical strokes into the %s importer',
  async (type) => {
    await processOutputData(
      type === 'layer' ? { Artwork: svgBlob(stroke) } : { strokes: svgBlob(stroke) },
      original,
      options(type),
      type,
    );

    const [source, params] = jest.mocked(importSvgString).mock.calls[0];
    const path = (source as Document).querySelector('path')!;

    expect(path.getAttribute('stroke-dasharray')).toBe('2 1');
    expect(path.getAttribute('stroke-linecap')).toBe('round');
    expect(params.layerName).toBe(type === 'layer' ? 'Artwork' : undefined);
  },
);

test('cleans each new placement once without serializing the live document', async () => {
  const a = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  const b = document.createElementNS('http://www.w3.org/2000/svg', 'use');

  jest.mocked(importSvgString).mockResolvedValueOnce([a]).mockResolvedValueOnce([b]);

  const result = await processOutputData(
    { a: svgBlob(stroke), b: svgBlob(stroke) },
    original,
    options('layer'),
    'layer',
  );

  expect(result).toEqual([a, b]);
  expect(mockCleanup.mock.calls).toEqual([[a], [b]]);
});

test('a failed read of a later part leaves earlier layers uninserted', async () => {
  const broken = Object.assign(new Blob(), {
    text: async () => {
      throw new Error('read failed');
    },
  });

  await expect(
    processOutputData({ art: svgBlob(stroke), second: broken }, original, options('layer'), 'layer'),
  ).rejects.toThrow('read failed');
  expect(importSvgString).not.toHaveBeenCalled();
  expect(selectionManager.clearSelection).not.toHaveBeenCalled();
});

test('ignores the divider output when a new document opens while reading the last layer', async () => {
  const slow = Object.assign(new Blob(), {
    text: async () => {
      notifyDocumentReplaced();

      return svgBlob(stroke).text();
    },
  });

  await processOutputData({ art: svgBlob(stroke), second: slow }, original, options('layer'), 'layer');
  expect(importSvgString).not.toHaveBeenCalled();
  expect(selectionManager.clearSelection).not.toHaveBeenCalled();
});

test('does not put the second part on a different canvas after rendering the first', async () => {
  jest.mocked(importSvgString).mockImplementationOnce(async () => {
    useCanvasesStore.setState({ activeCanvasId: 'c-back' });

    return [];
  });

  await processOutputData({ art: svgBlob(stroke), second: svgBlob(stroke) }, original, options('layer'), 'layer');
  expect(importSvgString).toHaveBeenCalledTimes(1);
  expect(selectionManager.clearSelection).toHaveBeenCalledTimes(1);
});

test('invalid XML in a later part prevents partial insertion', async () => {
  const broken = Object.assign(new Blob(), { text: async () => '<svg><path>' });

  await expect(
    processOutputData({ art: svgBlob('<path d="M0 0h1"/>'), second: broken }, original, options('layer'), 'layer'),
  ).rejects.toThrow('Invalid divided SVG');
  expect(importSvgString).not.toHaveBeenCalled();
});

test('keeps CDATA text as data instead of injecting its content into XML markup', async () => {
  const body = '<style><![CDATA[/* <path/> & */ .fil0 {fill:red}]]></style><rect class="fil0"/>';

  await processOutputData({ colors: svgBlob(body) }, original, options('color'), 'color');

  const source = jest.mocked(importSvgString).mock.calls[0][0] as Document;

  expect(source.querySelector('style')?.textContent).toContain('<path/> &');
  expect(source.querySelector('path')).toBeNull();
});

const surface = (width: number, height: number, body = '') =>
  Object.assign(new Blob(), {
    text: async () => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"
      viewBox="0 0 ${width} ${height}">${body}</svg>`,
  });
const rectSize = (doc: Document) => {
  const rect = doc.querySelector('rect')!;

  return ['x', 'y', 'width', 'height'].map((name) => Number(rect.getAttribute(name)));
};

test.each([
  [200, 100, 'url(#linear-pattern-0)'],
  [5000, 1000, 'url(#linear-pattern-3)'],
  [254, 127, 'url(#radial-pattern-1)'],
  [254, 127, 'rgb(100%, 0%, 0%)'],
])('corrects only the full-page divider background for %s × %s, %s', async (width, height, fill) => {
  const rect = `<rect x="${-width / 10}" y="${-height / 10}" width="${1.2 * width}" height="${1.2 * height}" fill="${fill}"/>`;

  await processOutputData({ Paint: surface(width, height, rect) }, original, options('layer'), 'layer');

  const doc = jest.mocked(importSvgString).mock.calls[0][0] as Document;

  expect(rectSize(doc)).toEqual([0, 0, width, height]);
  expect(doc.querySelector('rect')?.getAttribute('fill')).toBe(fill);
});

test.each(['color', 'nolayer'] as const)(
  'uses the precise %s viewport when the fill surface was truncated',
  async (type) => {
    const colors = surface(
      253,
      126,
      '<rect x="-25.3" y="-12.6" width="303.6" height="151.2" fill="url(#linear-pattern-0)"/>',
    );

    await processOutputData({ colors, strokes: surface(254, 127) }, original, options(type), type);

    const doc = jest.mocked(importSvgString).mock.calls[1][0] as Document;

    expect(rectSize(doc)).toEqual([0, 0, 254, 127]);
  },
);

test.each([
  '<rect x="-20" y="-10" width="240" height="120" fill="#f00"/>',
  '<rect x="-20" y="-10" width="240" height="120" fill="url(#linear-pattern-0)" transform="scale(1.1)"/>',
  '<rect x="-20" y="-10" width="240" height="120" fill="rgb(0%, 0%, 0%)" stroke="blue"/>',
  '<rect x="-20" y="-10" width="240" height="120" fill="rgb(0%, 0%, 0%)" clip-path="url(#ink)"/>',
  '<rect x="-20" y="-10" width="241" height="120" fill="url(#linear-pattern-0)"/>',
  '<g><rect x="-20" y="-10" width="240" height="120" fill="url(#linear-pattern-0)"/></g>',
])('does not crop a user-defined oversize shape, %s', async (body) => {
  await processOutputData({ Paint: surface(200, 100, body) }, original, options('layer'), 'layer');

  const doc = jest.mocked(importSvgString).mock.calls[0][0] as Document;

  expect(rectSize(doc)).toEqual(rectSize(parse(`<svg>${body}</svg>`)));
});

const guidePlacement = { guide: { d: 'M0 0H100', index: 6, offset: 0, percent: true } } as TextPlacement;
const markedPath =
  '<path data-guide-index="6" fill="none" stroke="rgb(100%, 0%, 0%)" d="M0 0H10" transform="scale(10)"/>';

test('keeps a single editable path when multiple labels precede their source layer', async () => {
  jest.mocked(insertText).mockImplementation(() => {
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    label.innerHTML = '<path display="none"/><text><textPath>Label</textPath></text>';

    return label;
  });

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

  path.id = 'generated-source';
  jest.mocked(insertGuideSource).mockReturnValue(path);

  const labels = Object.assign(svgBlob(''), { texts: [guidePlacement, guidePlacement] });
  const result = await processOutputData(
    { Labels: labels, Lines: svgBlob(markedPath + '<path d="M0 0H100"/>') },
    original,
    options('layer'),
    'layer',
  );

  expect(result).toHaveLength(3);
  expect(insertGuideSource).toHaveBeenCalledTimes(1);
  expect(insertGuideSource).toHaveBeenCalledWith(
    expect.objectContaining({ d: guidePlacement.guide!.d, stroke: 'rgb(100%, 0%, 0%)' }),
    expect.objectContaining({ layerName: 'Lines' }),
  );
  for (const label of result.slice(0, 2)) {
    expect(label.querySelector('path')?.getAttribute('data-text-guide')).toBe(path.id);
  }

  const drawing = jest.mocked(importSvgString).mock.calls[1][0] as Document;

  expect(drawing.querySelectorAll('path')).toHaveLength(1);
  expect(drawing.querySelector('path')?.getAttribute('d')).toBe('M0 0H100');
});

test.each([
  ['print', LayerModule.PRINTER, markedPath],
  ['composite', LayerModule.LASER_10W_DIODE, '<g clip-path="url(#clip)">' + markedPath + '</g>'],
  ['unrelated', LayerModule.LASER_10W_DIODE, markedPath.replace('index="6"', 'index="8"')],
  ['gradient', LayerModule.LASER_10W_DIODE, markedPath.replace('rgb(100%, 0%, 0%)', 'url(#color)')],
] as const)('keeps the %s path inside its symbol and strips the import marker', async (_, targetModule, xml) => {
  const strokes = Object.assign(svgBlob(xml), { texts: [guidePlacement] });

  jest.mocked(insertText).mockReturnValue(document.createElementNS('http://www.w3.org/2000/svg', 'g'));
  await processOutputData({ strokes }, original, { ...options('color'), targetModule }, 'color');

  const source = jest.mocked(importSvgString).mock.calls[0][0] as Document;

  expect(source.querySelector('path')?.hasAttribute('data-guide-index')).toBe(false);
  expect(insertGuideSource).not.toHaveBeenCalled();
});

test('assigns one fresh group namespace per file to fills, strokes, guide paths and editable labels', async () => {
  const read = async () => {
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const art = '<path d="M0 0L2 2" data-source-groups="2 7"/>';
    const guide = markedPath.replace('<path ', '<path data-source-groups="2" ');
    const strokes = Object.assign(svgBlob(guide + art), { grouped: true as const });
    const colors = Object.assign(svgBlob(art), {
      grouped: true as const,
      texts: [{ ...guidePlacement, sourceGroups: '2 7' }],
    });

    jest.mocked(insertText).mockReturnValue(label);
    jest.mocked(insertGuideSource).mockReturnValue(path);
    await processOutputData({ colors, strokes }, original, options('color'), 'color');

    const chain = label.getAttribute('data-group-ids')!.split(' ');

    expect(chain).toHaveLength(2);
    expect(chain[0]).not.toEqual(chain[1]);
    expect(chain[0]).toMatch(/^xg_/);
    expect(path.getAttribute('data-group-ids')).toBe(chain[0]);

    for (const [doc, params] of jest.mocked(importSvgString).mock.calls.slice(-2)) {
      const drawing = doc as Document;

      expect(drawing.querySelector('[data-source-groups]')).toBeNull();
      expect(params.sourceGroups?.get(drawing.querySelector('path')!)).toEqual(chain);
    }

    return chain;
  };
  const a = await read();
  const b = await read();

  expect(a.some((id) => b.includes(id))).toBe(false);
});

test.each([
  [false, '2 3'],
  [true, '2 3 xyz'],
  [true, '2 1'],
  [true, 'xg_123'],
  [true, '2 90001'],
] as const)('ignores untrusted or invalid group identities (%s, %s)', async (grouped, value) => {
  const colors = Object.assign(
    svgBlob(`<path d="M0 0L1 1" data-source-groups="${value}"/>`),
    grouped ? { grouped } : {},
  );

  await processOutputData({ colors }, original, options('color'), 'color');

  const [doc, params] = jest.mocked(importSvgString).mock.calls[0];

  expect((doc as Document).querySelector('[data-source-groups]')).toBeNull();
  expect(params.sourceGroups).toBeUndefined();
});

test('inserts numeric source layers in the supplied drawing order', async () => {
  const parts = Object.fromEntries(
    ['13', '2', '1'].map((name, layerOrder) => [name, Object.assign(svgBlob(stroke), { layerOrder })]),
  );

  await processOutputData(parts, original, options('layer'), 'layer');
  expect(jest.mocked(importSvgString).mock.calls.map(([, params]) => params?.layerName)).toEqual(['13', '2', '1']);
});
