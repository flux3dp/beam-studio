import alertCaller from '@core/app/actions/alert-caller';
import undoManager from '@core/app/svgedit/history/undoManager';

import { clipboardCore } from '../singleton';
import { useClipboardStore } from '../useClipboardStore';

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
jest.mock('@core/app/svgedit/history/history', () => ({
  BaseHistoryCommand: class {},
  BatchCommand: class {
    addSubCommand = jest.fn();
  },
  InsertElementCommand: class {},
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('../singleton', () => ({
  clipboardCore: { getData: jest.fn(), getRawData: jest.fn(), getRefFromClipboard: jest.fn() },
}));
jest.mock('../helpers/paste', () => ({ handlePastedRef: async () => {} }));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/operations/move', () => ({}));
jest.mock('@core/app/svgedit/selector', () => ({}));
jest.mock('@core/app/svgedit/stl/pasteConversion', () => ({}));
jest.mock('@core/app/svgedit/stl/clipboard', () => ({}));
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

describe('paste destination', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCanvas = 'c0';
    mockLayer = document.createElementNS(ns, 'g');
    jest.mocked(clipboardCore.getData).mockResolvedValue([document.createElementNS(ns, 'rect')]);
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
    window.svgedit.utilities = { ...window.svgedit.utilities, getElem: jest.fn() };
    expect(await paste()).not.toBeNull();
    expect(mockAppend).toHaveBeenCalledTimes(1);
    expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);
  });
});
