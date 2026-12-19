import fetchMock from 'jest-fetch-mock';

import alertCaller from '@core/app/actions/alert-caller';
import { href, setHref } from '@core/app/svgedit/bitmapInstances/model';
import { getGroupIds } from '@core/app/svgedit/group/crossLayerGroup';
import { BatchCommand } from '@core/app/svgedit/history/history';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import { deleteElements } from '@core/app/svgedit/operations/delete';
import { moveElements } from '@core/app/svgedit/operations/move';
import selectionManager from '@core/app/svgedit/selection';
import * as symbolClipboard from '@core/app/svgedit/symbolDef/clipboard';
import { handlePastedRef } from '../helpers/paste';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { ClipboardCopy, ClipboardData } from '@core/interfaces/Clipboard';

import { MemoryClipboard } from '../class/MemoryClipboard';
import { NativeClipboard } from '../class/NativeClipboard';
import { clipboardCore } from '../singleton';
import { useClipboardStore } from '../useClipboardStore';

import { generateSelectedElementArray } from './array';
import { generateSelectedElementCircularArray } from './circularArray';
import { cloneSelectedElements } from './clone';
import { copySelectedElements } from './copy';
import { cutSelectedElements } from './cut';
import { pasteElements, pasteWithDefaultPosition } from './paste';

let mockCanvas: string;
let mockLayer: SVGGElement;
const mockAppend = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getActiveCanvasId: () => mockCanvas,
  getCurrentLayer: () => ({
    appendChildren: mockAppend,
    getGroup: () => mockLayer,
    isVisible: () => mockLayer.getAttribute('display') !== 'none',
  }),
  getCurrentLayerElement: () => mockLayer,
  getLayerByName: () => null,
}));
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/actions/tabController', () => ({ currentId: 1 }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('../singleton', () => ({
  clipboardCore: {
    addRefToClipboard: jest.fn(),
    copyElements: jest.fn(),
    getData: jest.fn(),
    getRawData: jest.fn(),
    getRefFromClipboard: jest.fn(),
    getSymbolPackages: () => ({}),
  },
}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => jest.requireMock('@core/helpers/symbolMaker'));
jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: jest.fn(),
  selectOnly: jest.fn(),
  tempGroupSelectedElements: jest.fn(),
}));
jest.mock('@core/app/svgedit/operations/delete', () => ({ deleteElements: jest.fn() }));
jest.mock('@core/app/svgedit/operations/move', () => ({ moveElements: jest.fn() }));
jest.mock('@core/app/svgedit/selector', () => ({ getSelectorManager: () => ({ requestSelector: jest.fn() }) }));
jest.mock('@core/app/svgedit/transform/rotation', () => ({}));
jest.mock('@core/app/svgedit/stl/pasteConversion', () => ({}));
jest.mock('@core/app/svgedit/stl/clipboard', () => ({ syncStlTransformsFromRects: jest.fn() }));
jest.mock('@core/app/svgedit/stl/sync', () => ({}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (value: unknown) => void) =>
    callback({
      Canvas: {
        call: jest.fn(),
        getCurrentDrawing: () => ({
          copyElem: (elem: Element) => elem.cloneNode(true),
          getNextId: () => 'copied-symbol',
        }),
        getNextId: () => 'copied-symbol',
        restoreRefElems: jest.fn(),
      },
    }),
}));

const ns = 'http://www.w3.org/2000/svg';
const paste = () => pasteElements({ selectElement: false, type: 'inPlace' });
const data = (id: string): ClipboardData => ({ elements: [], id, imageData: {}, refs: {}, source: 'test' });
const prepared = (elements: Element[]): ClipboardCopy => ({
  elements,
  error: null,
  isCurrent: () => true,
  refs: {},
  stl: {},
});
const offsets = () => jest.mocked(moveElements).mock.calls.map(([x, y]) => [x, y]);
const duplicate = () => cloneSelectedElements(20, 20);
const grid = () => generateSelectedElementArray({ dx: 20, dy: 20 }, { column: 3, row: 1 });
const circle = () =>
  generateSelectedElementCircularArray({
    angles: [90, 180],
    center: { x: 0, y: 0 },
    rotateCopies: false,
    selectionCenter: { x: 10, y: 0 },
  });

describe('paste destination', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.svgedit.utilities = { ...window.svgedit.utilities, getElem: jest.fn(), getHref: href };
    mockCanvas = 'c0';
    mockLayer = document.createElementNS(ns, 'g');
    document.body.replaceChildren(mockLayer);
    mockAppend.mockImplementation((elements: Element[]) => mockLayer.append(...elements));
    jest.mocked(clipboardCore.getRawData).mockResolvedValue(data('same'));
    jest.mocked(clipboardCore.getData).mockResolvedValue([document.createElementNS(ns, 'rect')]);
    jest.mocked(clipboardCore.copyElements).mockImplementation(async (elements) => prepared(elements));
    jest.mocked(selectionManager.getSelectedElements).mockReturnValue([document.createElementNS(ns, 'rect')]);
    jest.mocked(moveElements).mockReturnValue(new BatchCommand());
  });

  test('retints pasted groups without resetting stroke widths and fill opacity', async () => {
    const group = document.createElementNS(ns, 'g');

    group.innerHTML = '<path fill-opacity="0.3" stroke-width="12"/>';
    jest.mocked(clipboardCore.getData).mockResolvedValue([group]);
    await pasteElements({ type: 'inPlace' });

    expect(updateElementColor).toHaveBeenCalledWith(mockLayer.firstElementChild, {
      preserveFillOpacity: true,
      preserveStrokeWidth: true,
    });
  });

  test('restores the originals to their layers before recording the copy positions', async () => {
    await pasteElements({ type: 'inPlace' });
    expect(selectionManager.getSelectedElements).toHaveBeenCalledWith(true);
    expect(jest.mocked(selectionManager.getSelectedElements).mock.invocationCallOrder[0]).toBeLessThan(
      mockAppend.mock.invocationCallOrder[0],
    );
  });

  describe('copy and cut with the native backend', () => {
    let selected: SVGElement[];

    beforeEach(() => {
      selected = [document.createElementNS(ns, 'circle'), document.createElementNS(ns, 'path')];
      mockLayer.append(...selected);
      jest.mocked(selectionManager.getSelectedElements).mockReturnValue(selected);
      jest.mocked(clipboardCore.copyElements).mockImplementation(new NativeClipboard().copyElements);
      Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue(undefined) } });
    });

    afterEach(() => {
      jest.mocked(clipboardCore.copyElements).mockReset();
    });

    it('retains the original multi-selection and reports a denied Cut without deletion or history', async () => {
      jest.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('denied'));
      await cutSelectedElements();
      expect(deleteElements).not.toHaveBeenCalled();
      expect(selectionManager.tempGroupSelectedElements).toHaveBeenCalledTimes(1);
      expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
      expect(alertCaller.popUp).toHaveBeenCalledTimes(1);
    });

    it('keeps a cut group intact when its original image could not be serialized', async () => {
      const group = document.createElementNS(ns, 'g');
      const image = document.createElementNS(ns, 'image');

      image.setAttribute('width', '100');
      image.setAttribute('height', '100');
      image.setAttribute('origImage', 'blob:expired');
      setHref(image, 'data:image/png;base64,PREVIEW');
      group.append(image);
      mockLayer.append(group);
      jest.mocked(selectionManager.getSelectedElements).mockReturnValue([group]);
      fetchMock.mockRejectOnce(new Error('missing original'));
      await cutSelectedElements();
      expect(deleteElements).not.toHaveBeenCalled();
      expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
      expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
      expect(alertCaller.popUp).toHaveBeenCalledTimes(1);
    });

    it.each([duplicate, grid, circle])(
      'uses the captured artwork in %p when a denied write leaves stale data',
      async (action) => {
        jest.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('denied'));
        await action();
        expect(clipboardCore.getData).not.toHaveBeenCalled();
        expect(mockLayer.querySelectorAll('rect')).toHaveLength(0);
        expect(mockLayer.querySelectorAll('circle')).toHaveLength(action === duplicate ? 2 : 3);
        expect(mockLayer.querySelectorAll('path')).toHaveLength(action === duplicate ? 2 : 3);
        expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);
      },
    );

    it('a newer Copy cancels a delayed Cut of the same selection', async () => {
      const write = Promise.withResolvers<void>();

      jest.mocked(navigator.clipboard.writeText).mockReturnValueOnce(write.promise);

      const cut = cutSelectedElements();

      await Promise.resolve();

      const copy = copySelectedElements();

      write.resolve();
      await Promise.all([cut, copy]);
      expect(deleteElements).not.toHaveBeenCalled();
      expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
      expect(selectionManager.tempGroupSelectedElements).toHaveBeenCalledTimes(1);
    });

    it('does not delete a selection that was edited during the write', async () => {
      const write = Promise.withResolvers<void>();

      jest.mocked(navigator.clipboard.writeText).mockReturnValueOnce(write.promise);

      const cut = cutSelectedElements();

      selected[0].setAttribute('cx', '100');
      useHistoryStore.setState((state) => ({ version: state.version + 1 }));
      write.resolve();
      await cut;
      expect(deleteElements).not.toHaveBeenCalled();
      expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
    });

    it.each([duplicate, grid, circle, cutSelectedElements, copySelectedElements])(
      'leaves a replacement selection on the same layer untouched after a delayed %p',
      async (action) => {
        const write = Promise.withResolvers<void>();

        jest.mocked(navigator.clipboard.writeText).mockReturnValueOnce(write.promise);

        const pending = action();

        jest.mocked(selectionManager.getSelectedElements).mockReturnValue([selected[1]]);
        write.resolve();
        await pending;
        expect(selectionManager.selectOnly).not.toHaveBeenCalled();
        expect(selectionManager.tempGroupSelectedElements).not.toHaveBeenCalled();
        expect(deleteElements).not.toHaveBeenCalled();
        expect(mockAppend).not.toHaveBeenCalled();
        expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
      },
    );

    it('undo and redo of an older paste leave a later copy at its first offset', async () => {
      const prior = await pasteWithDefaultPosition();

      await copySelectedElements();

      const { signature } = useClipboardStore.getState();

      prior!.cmd.unapply(undefined);
      expect(useClipboardStore.getState()).toMatchObject({ counter: 0, signature });
      prior!.cmd.apply(undefined);
      expect(useClipboardStore.getState()).toMatchObject({ counter: 0, signature });
      jest.mocked(clipboardCore.getRawData).mockResolvedValueOnce(data(signature!));
      await pasteWithDefaultPosition();
      expect(offsets().at(-1)).toEqual([[100], [100]]);
    });
  });

  it('rejects a canvas switch or a new document with the same IDs during a read', async () => {
    const first = paste();

    mockCanvas = 'back';
    expect(await first).toBeNull();

    const second = paste();

    mockLayer = document.createElementNS(ns, 'g');
    expect(await second).toBeNull();
    expect(mockAppend).not.toHaveBeenCalled();
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
  });

  it('cancels when the SVG root is replaced before layer state and document identity catch up', async () => {
    const oldRoot = document.createElementNS(ns, 'svg');

    oldRoot.id = 'svgcontent';
    document.body.append(oldRoot);
    oldRoot.append(mockLayer);

    const pending = pasteWithDefaultPosition();

    oldRoot.replaceWith(oldRoot.cloneNode(true));
    expect(await pending).toBeNull();
    expect(mockAppend).not.toHaveBeenCalled();
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
    expect(useClipboardStore.getState().signature).toBeNull();
  });

  it('does not advance the paste signature when the first native read loses its destination', async () => {
    jest
      .mocked(clipboardCore.getRawData)
      .mockResolvedValue({ elements: [], id: 'new', imageData: {}, refs: {}, source: 'test' });

    const result = pasteWithDefaultPosition();

    mockCanvas = 'back';
    expect(await result).toBeNull();
    expect(clipboardCore.getData).not.toHaveBeenCalled();
    expect(useClipboardStore.getState().signature).toBeNull();
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
  });

  it('rejects a hidden or locked destination', async () => {
    mockLayer.setAttribute('data-lock', 'true');
    expect(await paste()).toBeNull();
    mockLayer.removeAttribute('data-lock');
    mockLayer.setAttribute('display', 'none');
    expect(await paste()).toBeNull();
    expect(mockAppend).not.toHaveBeenCalled();
  });

  it('rejects the whole batch before inserting anything if the clipboard lost a bitmap', async () => {
    const use = document.createElementNS(ns, 'use');

    use.setAttribute('data-bitmap', '1');
    use.setAttribute('href', '#missing');
    jest.mocked(clipboardCore.getData).mockResolvedValue([document.createElementNS(ns, 'rect'), use]);
    expect(await paste()).toBeNull();
    expect(alertCaller.popUp).toHaveBeenCalledTimes(1);
    expect(mockAppend).not.toHaveBeenCalled();
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
  });

  it('installs the symbol package from a keyboard paste before resolving the instance', async () => {
    document.body.insertAdjacentHTML('beforeend', '<svg id="svg_defs"><defs/></svg>');

    const packages = { stamp: 'serialized symbol' };
    const elem = document.createElementNS(ns, 'g');

    elem.setAttribute('data-symbol-instance', 'old');
    elem.setAttribute('data-symbol-ref', 'stamp');

    const elements = [elem];

    jest.mocked(clipboardCore.getData).mockResolvedValueOnce(elements);

    const read = jest.spyOn(clipboardCore, 'getSymbolPackages').mockReturnValueOnce(packages);
    const install = jest.spyOn(symbolClipboard, 'addPastedSymbolDefs').mockResolvedValueOnce(undefined);

    try {
      await pasteWithDefaultPosition();
      expect(install).toHaveBeenCalledWith(elements, packages, expect.any(BatchCommand));
    } finally {
      install.mockRestore();
      read.mockRestore();
    }
  });

  it('repairs pass-through clipping references despite indentation or comments', async () => {
    const group = document.createElementNS(ns, 'g');

    group.setAttribute('data-pass-through', '1');
    group.innerHTML = '  <clipPath id="fresh"/> <!-- note --> <rect clip-path="url(#old)"/>';
    await handlePastedRef(group);
    expect(group.querySelector('rect')).toHaveAttribute('clip-path', 'url(#fresh)');
  });

  it('rolls back ordinary paste if a later object fails to append', async () => {
    jest
      .mocked(clipboardCore.getData)
      .mockResolvedValueOnce([document.createElementNS(ns, 'rect'), document.createElementNS(ns, 'path')]);
    mockAppend
      .mockImplementationOnce((elements: Element[]) => mockLayer.append(...elements))
      .mockImplementationOnce(() => {
        throw new Error('failed append');
      });
    await expect(pasteWithDefaultPosition()).rejects.toThrow('failed append');
    expect(mockLayer.childElementCount).toBe(0);
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
  });

  it.each([grid, circle])('reverts array copies when positioning a later copy throws for %p', async (action) => {
    jest
      .mocked(moveElements)
      .mockReturnValueOnce(null)
      .mockImplementationOnce(() => {
        throw new Error('failed move');
      });
    await expect(action()).rejects.toThrow('failed move');
    expect(mockLayer.childElementCount).toBe(0);
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
  });

  it('still inserts on an unchanged editable layer', async () => {
    expect(await paste()).not.toBeNull();
    expect(mockAppend).toHaveBeenCalledTimes(1);
    expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);
  });

  it('keeps nested groups independent across canvases with matching display names through undo, redo and XML reload', async () => {
    document.body.innerHTML = `<svg id="svgcontent">
      <g class="layer"><title>Cut</title><rect data-group-ids="whole pair" data-group-angles="10 15"/></g>
      <g class="layer" display="none"><title>Score</title><circle data-group-ids="whole pair" data-group-angles="10 15"/>
        <path data-group-ids="whole" data-group-angles="10"/></g>
      <g class="layer" data-canvas-id="back" data-layer-verbal-name="Cut"><title>Cut@@back</title></g>
    </svg>`;

    const originals = Array.from(document.querySelectorAll('[data-group-ids]'));
    const clipboard = new MemoryClipboard();

    await clipboard.copyElements(originals);
    mockCanvas = 'back';
    mockLayer = document.querySelector('g[data-canvas-id="back"]')!;
    jest.mocked(clipboardCore.getData).mockImplementation(clipboard.getData);

    const first = await paste();
    const second = await paste();
    const [whole, pair] = getGroupIds(first!.elems[0]);

    expect(whole).not.toBe('whole');
    expect(pair).not.toBe('pair');
    expect(first!.elems.map(getGroupIds)).toEqual([[whole, pair], [whole, pair], [whole]]);
    expect(getGroupIds(second!.elems[0])[0]).not.toBe(whole);
    second!.cmd.unapply(undefined);
    expect(mockLayer.querySelectorAll('[data-group-ids]')).toHaveLength(3);
    second!.cmd.apply(undefined);
    expect(mockLayer.querySelectorAll('[data-group-ids]')).toHaveLength(6);

    const xml = new XMLSerializer().serializeToString(document.getElementById('svgcontent')!);
    const scene = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;

    window.svgedit.getReverseNS = () => ({});
    window.svgedit.browser = { isGecko: () => false };
    window.svgedit.utilities.getUrlFromAttr = () => null;
    require('../../../../../../../public/js/lib/svgeditor/sanitize.js');
    window.svgedit.sanitize.sanitizeSvg(scene);

    const reopened = scene.querySelector('g[data-canvas-id="back"]')!;

    expect(Array.from(reopened.querySelectorAll('[data-group-ids]'), getGroupIds)).toEqual([
      ...first!.elems.map(getGroupIds),
      ...second!.elems.map(getGroupIds),
    ]);
    expect(reopened.querySelector('rect')?.getAttribute('data-group-angles')).toBe('10 15');
    expect(originals.map(getGroupIds)).toEqual([['whole', 'pair'], ['whole', 'pair'], ['whole']]);
  });

  it('undo can remove the vector definition before its asynchronous preview completes', async () => {
    const svg = document.createElementNS(ns, 'svg');
    const defs = document.createElementNS(ns, 'defs');
    const ref = document.createElementNS(ns, 'symbol');
    const use = document.createElementNS(ns, 'use');
    const preview = Promise.withResolvers<null>();

    svg.id = 'svg_defs';
    svg.appendChild(defs);
    document.body.appendChild(svg);
    ref.id = 'source';
    setHref(use, '#source');
    jest.mocked(symbolMaker.makeImageSymbol).mockReturnValueOnce(preview.promise);
    jest.mocked(clipboardCore.getData).mockResolvedValueOnce([use]);
    jest.mocked(clipboardCore.getRefFromClipboard).mockReturnValueOnce(ref);

    const result = await paste();

    expect(defs.childElementCount).toBe(1);
    expect(href(result!.elems[0])).toBe('#copied-symbol');
    result!.cmd.unapply(undefined);
    expect(defs.childElementCount).toBe(0);
    preview.resolve(null);
    await preview.promise;
    result!.cmd.apply(undefined);
    expect(defs.childElementCount).toBe(1);
    expect(mockLayer.childElementCount).toBe(1);
  });

  it('commits rapid pastes in gesture order and restores each offset on undo and redo', async () => {
    useClipboardStore.getState().reset('same');

    const firstRead = Promise.withResolvers<ClipboardData>();

    jest.mocked(clipboardCore.getRawData).mockReturnValueOnce(firstRead.promise);

    const first = pasteWithDefaultPosition();
    const second = pasteWithDefaultPosition();

    expect(clipboardCore.getRawData).toHaveBeenCalledTimes(2);
    firstRead.resolve(data('same'));

    const [a, b] = await Promise.all([first, second]);

    expect(offsets()).toEqual([
      [[100], [100]],
      [[200], [200]],
    ]);
    expect(undoManager.addCommandToHistory).toHaveBeenNthCalledWith(1, a!.cmd);
    expect(undoManager.addCommandToHistory).toHaveBeenNthCalledWith(2, b!.cmd);
    b!.cmd.unapply(undefined);
    expect(mockLayer.childElementCount).toBe(1);
    expect(useClipboardStore.getState().counter).toBe(1);
    b!.cmd.apply(undefined);
    expect(mockLayer.childElementCount).toBe(2);
    expect(useClipboardStore.getState().counter).toBe(2);
    b!.cmd.unapply(undefined);
    await pasteWithDefaultPosition();
    expect(offsets().at(-1)).toEqual([[200], [200]]);
  });

  it('uses each original payload when the clipboard changes and resets offsets for other tabs', async () => {
    useClipboardStore.getState().reset('same');

    const first = data('same');
    const other = data('other');

    jest.mocked(clipboardCore.getRawData).mockResolvedValueOnce(first).mockResolvedValue(other);

    const [, switched] = await Promise.all([pasteWithDefaultPosition(), pasteWithDefaultPosition()]);

    expect(jest.mocked(clipboardCore.getData).mock.calls).toEqual([[first], [other]]);
    expect(offsets()).toEqual([
      [[100], [100]],
      [[0], [0]],
    ]);
    expect(useClipboardStore.getState()).toMatchObject({ counter: 0, signature: 'other' });
    switched!.cmd.unapply(undefined);
    expect(useClipboardStore.getState()).toMatchObject({ counter: 1, signature: 'same' });
    switched!.cmd.apply(undefined);
    await pasteWithDefaultPosition(20, 10);
    expect(offsets().at(-1)).toEqual([[20], [10]]);
  });

  it('skips rejected and empty reads without consuming offsets or poisoning the next paste', async () => {
    useClipboardStore.getState().reset('same');
    jest.mocked(clipboardCore.getRawData).mockRejectedValueOnce(new Error('permission'));
    jest.mocked(clipboardCore.getData).mockResolvedValueOnce([]);

    const failed = pasteWithDefaultPosition();
    const empty = pasteWithDefaultPosition();
    const next = pasteWithDefaultPosition();

    await expect(failed).rejects.toThrow('permission');
    expect(await empty).toBeNull();
    expect(await next).not.toBeNull();
    expect(offsets()).toEqual([[[100], [100]]]);
    expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);
  });

  it('checks waiting targets before decode and allows a new document to paste immediately', async () => {
    const read = Promise.withResolvers<ClipboardData>();

    jest.mocked(clipboardCore.getRawData).mockReturnValueOnce(read.promise);

    const pending = pasteWithDefaultPosition();
    const queued = pasteWithDefaultPosition();

    notifyDocumentReplaced();
    expect(await pasteWithDefaultPosition()).not.toBeNull();
    read.resolve(data('same'));
    expect(await Promise.all([pending, queued])).toEqual([null, null]);
    expect(clipboardCore.getData).toHaveBeenCalledTimes(1);
    expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);
  });

  it.each([duplicate, grid, circle, cutSelectedElements])('does not retarget %p during a write', async (action) => {
    const write = Promise.withResolvers<ClipboardCopy>();

    jest.mocked(clipboardCore.copyElements).mockReturnValueOnce(write.promise);

    const pending = action();

    mockCanvas = 'back';
    mockLayer = document.createElementNS(ns, 'g');
    write.resolve(prepared([document.createElementNS(ns, 'rect')]));
    await pending;
    expect(clipboardCore.getData).not.toHaveBeenCalled();
    expect(selectionManager.tempGroupSelectedElements).not.toHaveBeenCalled();
    expect(deleteElements).not.toHaveBeenCalled();
    expect(mockAppend).not.toHaveBeenCalled();
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
  });

  it.each([duplicate, grid, circle, pasteWithDefaultPosition])(
    'cancels %p if the layer locks during copy or decode',
    async (action) => {
      const started = Promise.withResolvers<void>();
      const read = Promise.withResolvers<Element[]>();

      const pendingElements = () => {
        started.resolve();

        return read.promise;
      };

      if (action === pasteWithDefaultPosition) {
        jest.mocked(clipboardCore.getData).mockImplementationOnce(pendingElements);
      } else {
        jest.mocked(clipboardCore.copyElements).mockImplementationOnce(async () => prepared(await pendingElements()));
      }

      const pending = action();

      await started.promise;
      mockLayer.setAttribute('data-lock', 'true');
      read.resolve([document.createElementNS(ns, 'rect')]);
      expect(await pending).toBeNull();
      expect(mockAppend).not.toHaveBeenCalled();
      expect(useClipboardStore.getState().counter).toBe(0);
      expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
    },
  );

  it('keeps the Duplicate offset and one undo step when the target remains editable', async () => {
    const result = await duplicate();

    expect(offsets()).toEqual([[20, 20]]);
    expect(mockLayer.childElementCount).toBe(1);
    expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);
    result!.cmd.unapply(undefined);
    expect(mockLayer.childElementCount).toBe(0);
  });

  it.each([grid, circle])('reuses one snapshot per array and removes all copies in one undo for %p', async (action) => {
    await action();
    expect(clipboardCore.copyElements).toHaveBeenCalledTimes(1);
    expect(clipboardCore.getData).not.toHaveBeenCalled();
    expect(mockLayer.childElementCount).toBe(2);
    expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);
    jest.mocked(undoManager.addCommandToHistory).mock.calls[0][0].unapply(undefined);
    expect(mockLayer.childElementCount).toBe(0);
  });

  it.each(['grid', 'circle'])('rolls back only the unfinished %s when its target changes mid-array', async (mode) => {
    const source = mockLayer;
    const newerEdit = document.createElementNS(ns, 'circle');
    const onProgress = () => {
      mockCanvas = 'back';
      mockLayer = document.createElementNS(ns, 'g');
      mockLayer.appendChild(newerEdit);
    };

    if (mode === 'grid') {
      await generateSelectedElementArray({ dx: 20, dy: 20 }, { column: 3, row: 1 }, { onProgress });
    } else {
      await generateSelectedElementCircularArray(
        { angles: [90, 180], center: { x: 0, y: 0 }, rotateCopies: false, selectionCenter: { x: 10, y: 0 } },
        { onProgress },
      );
    }

    expect(mockAppend).toHaveBeenCalledTimes(1);
    expect(source.childElementCount).toBe(0);
    expect(Array.from(mockLayer.children)).toEqual([newerEdit]);
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
  });
});

it('allows the caller to revert a failed paste, including the partially appended node and bitmap definition', async () => {
  const batch = new BatchCommand();
  const clipboard = new MemoryClipboard();

  document.body.innerHTML = `<svg id="svg_defs"><defs/></svg><svg id="svgcontent"><g class="layer">
    <rect id="a"/><image id="b" href="data:image/png;base64,AAAA" width="10" height="10"/>
  </g></svg>`;
  mockLayer = document.querySelector('g.layer')!;
  mockCanvas = 'front';

  const cache = (await clipboard.copyElements(Array.from(mockLayer.children)))!;
  const before = document.body.innerHTML;

  window.svgedit.utilities.getElem = (id: string) => document.getElementById(id);
  mockAppend
    .mockImplementationOnce((nodes: Element[]) => mockLayer.append(...nodes))
    .mockImplementationOnce((nodes: Element[]) => {
      mockLayer.append(...nodes);
      throw new Error('interrupted append');
    });
  await expect(pasteElements({ cache, parentCmd: batch, selectElement: false, type: 'inPlace' })).rejects.toThrow(
    'interrupted append',
  );
  batch.unapply();
  expect(document.body.innerHTML).toBe(before);
});
