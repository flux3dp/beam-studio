import alertCaller from '@core/app/actions/alert-caller';
import { BatchCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { deleteElements } from '@core/app/svgedit/operations/delete';
import { moveElements } from '@core/app/svgedit/operations/move';
import selectionManager from '@core/app/svgedit/selection';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import type { ClipboardData } from '@core/interfaces/Clipboard';

import { clipboardCore } from '../singleton';
import { useClipboardStore } from '../useClipboardStore';

import { generateSelectedElementArray } from './array';
import { generateSelectedElementCircularArray } from './circularArray';
import { cloneSelectedElements } from './clone';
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
jest.mock('@core/app/svgedit/currentFileManager', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('../singleton', () => ({
  clipboardCore: { copyElements: jest.fn(), getData: jest.fn(), getRawData: jest.fn(), getRefFromClipboard: jest.fn() },
}));
jest.mock('../helpers/paste', () => ({ handlePastedRef: async () => {} }));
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
        getCurrentDrawing: () => ({ copyElem: (elem: Element) => elem.cloneNode(true) }),
        restoreRefElems: jest.fn(),
      },
    }),
}));

const ns = 'http://www.w3.org/2000/svg';
const paste = () => pasteElements({ selectElement: false, type: 'inPlace' });
const data = (id: string): ClipboardData => ({ elements: [], id, imageData: {}, refs: {}, source: 'test' });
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
    window.svgedit.utilities = { ...window.svgedit.utilities, getElem: jest.fn() };
    mockCanvas = 'c0';
    mockLayer = document.createElementNS(ns, 'g');
    document.body.replaceChildren(mockLayer);
    mockAppend.mockImplementation((elements: Element[]) => mockLayer.append(...elements));
    jest.mocked(clipboardCore.getRawData).mockResolvedValue(data('same'));
    jest.mocked(clipboardCore.getData).mockResolvedValue([document.createElementNS(ns, 'rect')]);
    jest.mocked(selectionManager.getSelectedElements).mockReturnValue([document.createElementNS(ns, 'rect')]);
    jest.mocked(moveElements).mockReturnValue(new BatchCommand());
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

  it('still inserts on an unchanged editable layer', async () => {
    expect(await paste()).not.toBeNull();
    expect(mockAppend).toHaveBeenCalledTimes(1);
    expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);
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
    const write = Promise.withResolvers<void>();

    jest.mocked(clipboardCore.copyElements).mockReturnValueOnce(write.promise);

    const pending = action();

    mockCanvas = 'back';
    mockLayer = document.createElementNS(ns, 'g');
    write.resolve();
    await pending;
    expect(clipboardCore.getData).not.toHaveBeenCalled();
    expect(selectionManager.tempGroupSelectedElements).not.toHaveBeenCalled();
    expect(deleteElements).not.toHaveBeenCalled();
    expect(mockAppend).not.toHaveBeenCalled();
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();
  });

  it.each([duplicate, grid, circle, pasteWithDefaultPosition])(
    'cancels %p if the layer locks during decode',
    async (action) => {
      const started = Promise.withResolvers<void>();
      const read = Promise.withResolvers<Element[]>();

      jest.mocked(clipboardCore.getData).mockImplementationOnce(() => {
        started.resolve();

        return read.promise;
      });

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

  it.each([grid, circle])('reuses one read per array and removes all copies in one undo for %p', async (action) => {
    await action();
    expect(clipboardCore.getData).toHaveBeenCalledTimes(1);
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
