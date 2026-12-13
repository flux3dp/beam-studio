import NS from '@core/app/constants/namespaces';
import { installBitmaps } from '@core/app/svgedit/bitmapInstances/copy';
import { BITMAP_SYMBOL, BITMAP_USE, href, originalUrl, setHref } from '@core/app/svgedit/bitmapInstances/model';
import { BatchCommand } from '@core/app/svgedit/history/history';
import type { ClipboardElement } from '@core/interfaces/Clipboard';

import { MemoryClipboard } from './MemoryClipboard';
import { NativeClipboard } from './NativeClipboard';

const mockUuid = jest.fn();

jest.mock('uuid', () => ({ v4: () => mockUuid() }));

jest.mock('@core/app/actions/tabController', () => ({ currentId: 1 }));

jest.mock('../helpers/updateSymbolStyle', () => ({ updateSymbolStyle: jest.fn() }));

jest.mock('@core/app/svgedit/stl/getters', () => ({
  is3dProjection: (elem: Element) => elem.hasAttribute('data-stl'),
}));

const mockObjects: Record<string, unknown> = {};

jest.mock('@core/app/stores/stlStore', () => ({
  useStlStore: { getState: () => ({ objects: mockObjects }) },
}));

// every copy gets a fresh id, like the real drawing does
let nextId = 100;
const copyElemData = ({ attributes, childNodes, nodeName }: ClipboardElement): Element => {
  const elem = document.createElementNS(NS.SVG, nodeName);

  for (const attr of attributes) elem.setAttributeNS(attr.namespaceURI, attr.nodeName!, attr.value!);

  elem.id = `svg_${nextId++}`;
  for (const child of childNodes) elem.appendChild(copyElemData(child));

  return elem;
};
const mockCopyElemData = jest.fn(copyElemData);

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (args: unknown) => void) =>
    callback({ Canvas: { getCurrentDrawing: () => ({ copyElemData: mockCopyElemData }) } }),
}));

let clipboardText = '';

Object.assign(navigator, {
  clipboard: {
    readText: jest.fn(async () => clipboardText),
    writeText: jest.fn(async (text: string) => {
      clipboardText = text;
    }),
  },
});

const createProjectionRect = (id: string) => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  rect.id = id;
  rect.setAttribute('data-stl', '1');
  document.body.appendChild(rect);

  return rect;
};

describe('NativeClipboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
    clipboardText = '';
    mockUuid.mockReturnValue('data-of-this-tab');
    Object.keys(mockObjects).forEach((key) => delete mockObjects[key]);
    mockObjects.svg_5 = { id: 'svg_5', kind: 'mesh' };
  });

  test('decodes the captured payload without rereading a changed native clipboard', async () => {
    const clipboard = new NativeClipboard();

    await clipboard.copyElements([document.createElementNS(NS.SVG, 'rect')]);

    const snapshot = await clipboard.getRawData();

    clipboardText = '';

    const [element] = await clipboard.getData(snapshot!);

    expect(element.tagName).toBe('rect');
    expect(navigator.clipboard.readText).toHaveBeenCalledTimes(1);
    expect(await clipboard.getData()).toEqual([]);
  });

  test('memory clipboard refuses to substitute new elements under an old signature', async () => {
    const clipboard = new MemoryClipboard();
    const original = document.createElementNS(NS.SVG, 'rect');
    const replacement = document.createElementNS(NS.SVG, 'circle');

    await clipboard.copyElements([original]);

    const snapshot = await clipboard.getRawData();

    expect(await clipboard.getData(snapshot!)).toEqual([original]);
    mockUuid.mockReturnValue('replacement');
    await clipboard.copyElements([replacement]);
    expect(await clipboard.getData(snapshot!)).toEqual([]);
    expect(await clipboard.getData()).toEqual([replacement]);
  });

  test('carries a nested bitmap across tabs once and keeps an independent original after the source disappears', async () => {
    const source = new NativeClipboard();
    const destination = new NativeClipboard();
    const group = document.createElementNS(NS.SVG, 'g');
    const image = document.createElementNS(NS.SVG, 'image');

    image.id = 'photo';
    image.setAttribute('width', '20');
    image.setAttribute('height', '10');
    image.setAttribute('origImage', 'blob:source');
    setHref(image, 'data:image/png;base64,PREVIEW');
    group.appendChild(image);

    const previousFetch = global.fetch;
    const previousCreate = URL.createObjectURL;
    const mockFetch = jest.fn(async () => ({
      blob: async () => new Blob(['original'], { type: 'image/png' }),
      ok: true,
    }));

    global.fetch = mockFetch as unknown as typeof fetch;
    URL.createObjectURL = jest.fn(() => 'blob:destination');

    try {
      await source.copyElements([group]);
      expect(clipboardText.match(/PREVIEW/g)).toHaveLength(1);
      expect(mockFetch).toHaveBeenCalledWith('blob:source');

      const [localCopy] = await source.getData();

      expect(localCopy.querySelector(BITMAP_USE)).toBeTruthy();
      expect(URL.createObjectURL).not.toHaveBeenCalled();

      document.body.innerHTML = '<svg id="svg_defs"><defs/></svg><svg id="svgcontent"/>';

      const target = document.getElementById('svgcontent')!;
      const paste = async () => {
        const [element] = await destination.getData();

        installBitmaps(element, new BatchCommand(), (id) => destination.getRefFromClipboard(id));
        target.appendChild(element);

        return element.querySelector(BITMAP_USE)!;
      };
      const first = await paste();
      const second = await paste();

      expect(originalUrl(first)).toBe('blob:destination');
      expect(href(first)).toBe(href(second));
      expect(document.querySelectorAll(BITMAP_SYMBOL)).toHaveLength(1);
      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch).toHaveBeenLastCalledWith(expect.stringContaining('data:image/png;base64,'));
    } finally {
      global.fetch = previousFetch;
      URL.createObjectURL = previousCreate;
    }
  });

  test('re-keys the cached mesh onto the element handed back for the data this tab wrote', async () => {
    const clipboard = new NativeClipboard();

    await clipboard.copyElements([createProjectionRect('svg_5')]);

    const [pasted] = await clipboard.getData();

    expect(pasted.id).not.toBe('svg_5');
    expect(clipboard.getStlFromClipboard(pasted.id)).toBe(mockObjects.svg_5);
    expect(clipboard.getStlFromClipboard('svg_5')).toBeUndefined();
  });

  test('matches no mesh for data written by another tab, even when the ids collide', async () => {
    const clipboard = new NativeClipboard();

    await clipboard.copyElements([createProjectionRect('svg_5')]);

    // another tab copied a different 3D object whose rect happens to be svg_5 there too
    const otherTabData = { ...JSON.parse(clipboardText.substring(8)), id: 'data-of-other-tab', source: '2' };

    clipboardText = `BX clip:${JSON.stringify(otherTabData)}`;

    const [pasted] = await clipboard.getData();

    expect(pasted).toBeDefined();
    expect(clipboard.getStlFromClipboard(pasted.id)).toBeUndefined();
  });

  test('forgets the previous paste mapping when the clipboard content changes', async () => {
    const clipboard = new NativeClipboard();

    await clipboard.copyElements([createProjectionRect('svg_5')]);

    const [firstPaste] = await clipboard.getData();

    expect(clipboard.getStlFromClipboard(firstPaste.id)).toBe(mockObjects.svg_5);

    clipboardText = `BX clip:${JSON.stringify({ ...JSON.parse(clipboardText.substring(8)), id: 'other' })}`;
    await clipboard.getData();

    expect(clipboard.getStlFromClipboard(firstPaste.id)).toBeUndefined();
  });
});
