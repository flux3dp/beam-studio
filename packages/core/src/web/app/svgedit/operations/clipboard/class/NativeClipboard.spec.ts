import fetchMock from 'jest-fetch-mock';

import NS from '@core/app/constants/namespaces';
import { installBitmaps } from '@core/app/svgedit/bitmapInstances/copy';
import { BITMAP_SYMBOL, BITMAP_USE, href, originalUrl, setHref } from '@core/app/svgedit/bitmapInstances/model';
import { BatchCommand } from '@core/app/svgedit/history/history';
import type { ClipboardElement } from '@core/interfaces/Clipboard';

import { useClipboardStore } from '../useClipboardStore';

import { MemoryClipboard } from './MemoryClipboard';
import { checkNativeClipboardSupport, NativeClipboard } from './NativeClipboard';

jest.mock('@core/app/svgedit/symbolDef/clipboard', () => ({ serializeSymbolPackages: async () => ({}) }));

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

describe('native clipboard support', () => {
  const originalPermissions = Object.getOwnPropertyDescriptor(navigator, 'permissions');

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(document, 'hasFocus').mockReturnValue(true);
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: jest.fn().mockResolvedValue({ state: 'prompt' }) },
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();

    if (originalPermissions) Object.defineProperty(navigator, 'permissions', originalPermissions);
    else Reflect.deleteProperty(navigator, 'permissions');
  });

  it('never replaces image or rich clipboard formats with a text probe on startup', async () => {
    // An image-only clipboard has an empty text representation. Writing that back would erase it.
    clipboardText = '';

    await expect(checkNativeClipboardSupport()).resolves.toBe(true);
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('does not restore stale text over a newer external copy', async () => {
    jest.mocked(navigator.permissions.query).mockRejectedValue(new TypeError('unrecognized permission'));
    jest.mocked(navigator.clipboard.readText).mockImplementationOnce(async () => {
      clipboardText = 'copied in another application';

      return 'older text';
    });

    await expect(checkNativeClipboardSupport()).resolves.toBe(true);
    expect(clipboardText).toBe('copied in another application');
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('waits for focus in a preloaded tab and never tests a write when focus arrives', async () => {
    jest.mocked(document.hasFocus).mockReturnValue(false);

    const focus = jest.spyOn(window, 'addEventListener');
    const result = checkNativeClipboardSupport();

    // Resolve both asynchronous permission queries.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(focus).toHaveBeenCalledWith('focus', expect.any(Function), { once: true });
    expect(navigator.clipboard.readText).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('focus'));
    await expect(result).resolves.toBe(true);
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('falls back to memory on denied reads without attempting any writes', async () => {
    jest.mocked(navigator.clipboard.readText).mockRejectedValueOnce(new Error('no clipboard access'));

    await expect(checkNativeClipboardSupport()).resolves.toBe(false);
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it.each([
    ['denied', false],
    ['granted', true],
  ] as const)('respects explicit %s permissions without touching clipboard content', async (state, supported) => {
    jest.mocked(navigator.permissions.query).mockResolvedValue({ state } as PermissionStatus);

    await expect(checkNativeClipboardSupport()).resolves.toBe(supported);
    expect(navigator.clipboard.readText).not.toHaveBeenCalled();
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });
});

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

  test('uses BX text from the paste event even if the OS now holds a second copy', async () => {
    const clipboard = new NativeClipboard();

    await clipboard.copyElements([document.createElementNS(NS.SVG, 'rect')]);

    const eventText = clipboardText;

    mockUuid.mockReturnValue('changed');
    await clipboard.copyElements([document.createElementNS(NS.SVG, 'circle')]);

    const snapshot = await clipboard.getRawData(eventText);

    expect((await clipboard.getData(snapshot!))[0].tagName).toBe('rect');
    expect(navigator.clipboard.readText).not.toHaveBeenCalled();
  });

  test('a paste event during publication waits for the new snapshot instead of using stale BX text', async () => {
    const clipboard = new NativeClipboard();

    await clipboard.copyElements([document.createElementNS(NS.SVG, 'rect')]);

    const write = clipboard.copyElements([document.createElementNS(NS.SVG, 'circle')]);
    const snapshot = await clipboard.getRawData(clipboardText);

    await write;
    expect((await clipboard.getData(snapshot!))[0].tagName).toBe('circle');
  });

  test('legacy BX without an id gets a stable signature only for that payload', async () => {
    const clipboard = new NativeClipboard();
    const legacy = (nodeName: string) =>
      'BX clip:' +
      JSON.stringify({
        elements: [{ attributes: [], childNodes: [], namespaceURI: NS.SVG, nodeName, nodeType: 1 }],
        imageData: {},
        refs: {},
      });

    clipboardText = legacy('rect');

    const first = await clipboard.getRawData();

    expect(first?.id).toBeTruthy();
    expect((await clipboard.getRawData())?.id).toBe(first?.id);
    expect((await clipboard.getData(first!))[0].tagName).toBe('rect');
    mockUuid.mockReturnValue('second');
    clipboardText = legacy('circle');
    expect((await clipboard.getRawData())?.id).not.toBe(first?.id);
  });

  test('keeps the local bitmap definition across an intervening foreign read with the same SVG ids', async () => {
    const clipboard = new NativeClipboard();

    document.body.innerHTML = `<svg id="svg_defs"><defs>
      <symbol data-bitmap="1" id="art"><image href="data:image/png;base64,LOCAL"/></symbol>
    </defs></svg><svg id="svgcontent"><g><use data-bitmap="1" href="#art"/></g></svg>`;
    await clipboard.copyElements([document.querySelector('g')!]);

    const local = await clipboard.getRawData();
    const first = await clipboard.getData(local!);
    const original = clipboard.getRefFromClipboard('#art', first);

    clipboardText = clipboardText.replace('LOCAL', 'FOREIGN').replace('data-of-this-tab', 'foreign');

    const foreign = await clipboard.getData();
    const resumed = await clipboard.getData(local!);

    expect(href(clipboard.getRefFromClipboard('#art', foreign)!.firstElementChild!)).toContain('FOREIGN');
    expect(clipboard.getRefFromClipboard('#art', resumed)).toBe(original);
    installBitmaps(resumed[0], new BatchCommand(), (id) => clipboard.getRefFromClipboard(id, resumed));
    expect(document.querySelectorAll(BITMAP_SYMBOL)).toHaveLength(1);
  });

  test('separates tabs even if the same id is present in both BX envelopes', async () => {
    const clipboard = new NativeClipboard();

    document.body.innerHTML = `<svg><symbol data-bitmap="1" id="art"><image href="data:image/png;base64,LOCAL"/></symbol>
      <use data-bitmap="1" href="#art"/></svg>`;
    await clipboard.copyElements([document.querySelector('use')!, createProjectionRect('svg_5')]);
    clipboardText = clipboardText.replace('LOCAL', 'FOREIGN').replace('"source":"1"', '"source":"2"');

    const pasted = await clipboard.getData();

    expect(href(clipboard.getRefFromClipboard('#art', pasted)!.firstElementChild!)).toContain('FOREIGN');
    expect(clipboard.getStlFromClipboard(pasted[1].id, pasted)).toBeUndefined();
  });

  test.each([MemoryClipboard, NativeClipboard])(
    '%p keeps the correct group pixels through A → B → A when both projects use the same symbol id',
    async (Backend) => {
      const clipboard = new Backend();
      const project = (color: string) => {
        const root = document.createElement('div');

        root.innerHTML = `<svg id="svg_defs"><defs>
          <symbol id="same" data-bitmap="1"><image id="pixels" href="data:image/png;base64,${color}"/></symbol>
          </defs></svg><svg id="svgcontent"><g><rect/><use data-bitmap="1" href="#same"/></g></svg>`;

        return root;
      };
      const a = project('RED');
      const b = project('BLUE');
      const paste = async () => {
        const elements = await clipboard.getData();
        const batch = new BatchCommand();
        const group = elements[0].cloneNode(true) as Element;

        installBitmaps(group, batch, (id) => clipboard.getRefFromClipboard(id, elements));

        return { batch, use: group.querySelector(BITMAP_USE)! };
      };

      document.body.replaceChildren(a);
      await clipboard.copyElements([a.querySelector('g')!]);
      document.body.replaceChildren(b);

      const copy = await paste();

      expect(originalUrl(copy.use)).toBe('data:image/png;base64,RED');
      expect(originalUrl(b.querySelector(BITMAP_USE)!)).toBe('data:image/png;base64,BLUE');
      expect(href((await paste()).use)).toBe(href(copy.use));
      expect(b.querySelectorAll(BITMAP_SYMBOL)).toHaveLength(2);
      copy.batch.unapply();
      expect(b.querySelectorAll(BITMAP_SYMBOL)).toHaveLength(1);
      copy.batch.apply();
      expect(originalUrl(copy.use)).toBe('data:image/png;base64,RED');
      document.body.replaceChildren(a);

      const returned = await paste();

      expect(originalUrl(returned.use)).toBe('data:image/png;base64,RED');
      expect(href(returned.use)).toBe('#same');
      expect(a.querySelectorAll(BITMAP_SYMBOL)).toHaveLength(1);
      expect(b.querySelectorAll(BITMAP_SYMBOL)).toHaveLength(2);
    },
  );

  test.each([
    { elements: [null], refs: {} },
    { elements: [], refs: { '#missing': null } },
    { elements: [], refs: null },
  ])('ignores damaged BX records and recovers on the next read', async (damaged) => {
    const clipboard = new NativeClipboard();

    clipboardText = `BX clip:${JSON.stringify(damaged)}`;
    await expect(clipboard.getData()).resolves.toEqual([]);
    await clipboard.copyElements([document.createElementNS(NS.SVG, 'rect')]);
    expect((await clipboard.getData())[0].tagName).toBe('rect');
  });

  test('concurrent reads of one foreign bitmap restore a single portable original', async () => {
    const source = new NativeClipboard();
    const destination = new NativeClipboard();

    document.body.innerHTML = `<svg><symbol data-bitmap="1" id="art"><image href="data:image/png;base64,X"/></symbol>
      <use data-bitmap="1" href="#art"/></svg>`;
    await source.copyElements([document.querySelector('use')!]);

    const snapshot = (await destination.getRawData())!;
    const previousCreate = URL.createObjectURL;

    snapshot.refs['#art'].childNodes[0].attributes.push({
      namespaceURI: null,
      nodeName: 'origImage',
      value: 'blob:source',
    });
    snapshot.imageData['blob:source'] = 'data:image/png;base64,WA==';
    URL.createObjectURL = jest.fn(() => 'blob:destination');
    try {
      fetchMock.mockResponse('original');

      const [first, second] = await Promise.all([destination.getData(snapshot), destination.getData(snapshot)]);
      const ref = destination.getRefFromClipboard('#art', first);

      expect(ref).toBe(destination.getRefFromClipboard('#art', second));
      expect(ref?.firstElementChild?.getAttribute('origImage')).toBe('blob:destination');
      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    } finally {
      URL.createObjectURL = previousCreate;
      fetchMock.resetMocks();
    }
  });

  test('keeps legacy grouped images usable when a closed tab left only embedded display pixels', async () => {
    const clipboard = new NativeClipboard();
    const destination = new NativeClipboard();

    document.body.innerHTML = '<svg><g><image href="data:image/png;base64,PREVIEW"/></g></svg>';
    await clipboard.copyElements([document.querySelector('g')!]);

    const snapshot = (await destination.getRawData())!;

    snapshot.elements[0].childNodes[0].attributes.push({
      namespaceURI: null,
      nodeName: 'origImage',
      value: 'blob:expired',
    });
    fetchMock.mockRejectOnce(new Error('tab closed'));

    const [group] = await destination.getData(snapshot);

    expect(originalUrl(group.querySelector('image')!)).toBe('data:image/png;base64,PREVIEW');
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

  test.each([MemoryClipboard, NativeClipboard])(
    '%p snapshots layer keys and nested groups without editing the original',
    async (Backend) => {
      const clipboard = new Backend();

      document.body.innerHTML = `<svg>
      <g class="layer"><title>Cut@@back</title><rect x="7" data-group-ids="outer inner"/></g>
      <g class="layer"><title>Score@@back</title><circle data-group-ids="outer inner"/></g>
    </svg>`;

      const source = document.querySelector('rect')!;

      await clipboard.copyElements([source, document.querySelector('circle')!]);
      expect(source.hasAttribute('data-origin-layer')).toBe(false);
      source.setAttribute('x', '99');
      source.removeAttribute('data-group-ids');

      const [copy, other] = await clipboard.getData();

      expect(copy.getAttribute('x')).toBe('7');
      expect(copy.getAttribute('data-group-ids')).toBe('outer inner');
      expect([copy, other].map((elem) => elem.getAttribute('data-origin-layer'))).toEqual(['Cut@@back', 'Score@@back']);
    },
  );

  test('a denied native write preserves the last successful offset and mesh', async () => {
    const clipboard = new NativeClipboard();

    await clipboard.copyElements([createProjectionRect('svg_5')]);
    useClipboardStore.getState().updateSignature('data-of-this-tab');
    mockUuid.mockReturnValue('denied');
    jest.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('denied'));
    await clipboard.copyElements([document.createElementNS(NS.SVG, 'circle')]);
    expect(useClipboardStore.getState()).toMatchObject({ counter: 1, signature: 'data-of-this-tab', writeVersion: 1 });

    const [pasted] = await clipboard.getData();

    expect(clipboard.getStlFromClipboard(pasted.id)).toBe(mockObjects.svg_5);
  });

  test('a later copy wins even if an earlier native write is slow', async () => {
    const clipboard = new NativeClipboard();
    const started = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();

    jest.mocked(navigator.clipboard.writeText).mockImplementationOnce(async (text) => {
      started.resolve();
      await release.promise;
      clipboardText = text;
    });

    const first = clipboard.copyElements([document.createElementNS(NS.SVG, 'rect')]);

    await started.promise;
    mockUuid.mockReturnValue('later');

    const latest = clipboard.copyElements([document.createElementNS(NS.SVG, 'circle')]);

    await Promise.resolve();
    release.resolve();
    await Promise.all([first, latest]);
    expect((await clipboard.getData())[0].tagName).toBe('circle');
    expect(useClipboardStore.getState().signature).toBe('later');
  });

  test.each([MemoryClipboard, NativeClipboard])(
    '%p reads issued during a new write do not paste the older artwork',
    async (Backend) => {
      const clipboard = new Backend();

      await clipboard.copyElements([document.createElementNS(NS.SVG, 'rect')]);

      const release = Promise.withResolvers<void>();

      jest.mocked(navigator.clipboard.writeText).mockImplementationOnce(async (text) => {
        await release.promise;
        clipboardText = text;
      });
      mockUuid.mockReturnValue('new');

      const copy = clipboard.copyElements([document.createElementNS(NS.SVG, 'circle')]);
      const paste = clipboard.getData();

      release.resolve();
      await copy;
      expect((await paste)[0].tagName).toBe('circle');
    },
  );

  test('returns no artwork when the browser denies a native read', async () => {
    const clipboard = new NativeClipboard();

    await clipboard.copyElements([document.createElementNS(NS.SVG, 'rect')]);
    jest.mocked(navigator.clipboard.readText).mockRejectedValueOnce(new Error('denied'));
    expect(await clipboard.getData()).toEqual([]);
    expect((await clipboard.getData())[0].tagName).toBe('rect');
  });

  test('pins symbols and meshes to the read that decoded their elements', async () => {
    const clipboard = new NativeClipboard();

    document.body.innerHTML = '<svg><symbol id="art"><rect width="8"/></symbol><use href="#art"/></svg>';
    await clipboard.copyElements([document.querySelector('use')!, createProjectionRect('svg_5')]);

    const local = await clipboard.getRawData();
    const first = await clipboard.getData(local!);
    const other = { ...local!, id: 'other', refs: {} };

    await clipboard.getData(other);
    expect(clipboard.getRefFromClipboard('#art', first)?.querySelector('rect')?.getAttribute('width')).toBe('8');
    expect(clipboard.getStlFromClipboard(first[1].id, first)).toBe(mockObjects.svg_5);
    expect(clipboard.getStlFromClipboard(first[1].id)).toBeUndefined();
  });

  test('a vector definition in the memory clipboard is independent of later edits', async () => {
    const clipboard = new MemoryClipboard();

    document.body.innerHTML = '<svg><symbol id="art"><rect width="8"/></symbol><use href="#art"/></svg>';
    await clipboard.copyElements([document.querySelector('use')!]);
    document.querySelector('rect')!.setAttribute('width', '15');
    expect(clipboard.getRefFromClipboard('#art')?.querySelector('rect')?.getAttribute('width')).toBe('8');
  });

  test('the memory backend keeps a usable, offset local copy when permission to flush the OS clipboard is denied', async () => {
    const clipboard = new MemoryClipboard();

    jest.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('denied'));
    await clipboard.copyElements([document.createElementNS(NS.SVG, 'rect')]);
    expect(useClipboardStore.getState()).toMatchObject({ counter: 0, signature: 'data-of-this-tab', writeVersion: 1 });
    expect((await clipboard.getData())[0].tagName).toBe('rect');
  });

  test('serializes an unshared cropped image just once across nested groups', async () => {
    const clipboard = new NativeClipboard();
    const root = document.createElementNS(NS.SVG, 'g');

    root.innerHTML =
      '<g><g><image width="40" height="20" clip-path="url(#crop)" href="data:image/png;base64,PREVIEW"/></g></g>';
    await clipboard.copyElements([root]);
    expect(clipboardText.match(/PREVIEW/g)).toHaveLength(1);

    const [copy] = await clipboard.getData();

    expect(copy.querySelector('image')?.getAttribute('clip-path')).toBe('url(#crop)');
    expect(href(copy.querySelector('image')!)).toBe('data:image/png;base64,PREVIEW');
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
    const otherTabData = { ...(await clipboard.getRawData()), id: 'data-of-other-tab', source: '2' };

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

    clipboardText = `BX clip:${JSON.stringify({ ...(await clipboard.getRawData()), id: 'other' })}`;
    await clipboard.getData();

    expect(clipboard.getStlFromClipboard(firstPaste.id)).toBeUndefined();
  });
});
