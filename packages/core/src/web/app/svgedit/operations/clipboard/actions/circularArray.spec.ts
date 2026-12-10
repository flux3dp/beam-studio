const mockCopySelectedElements = jest.fn();

jest.mock('./copy', () => ({
  copySelectedElements: (...args: any[]) => mockCopySelectedElements(...args),
}));

const mockPasteElements = jest.fn();
const mockClearCache = jest.fn();

jest.mock('./paste', () => ({
  clearCache: (...args: any[]) => mockClearCache(...args),
  pasteElements: (...args: any[]) => mockPasteElements(...args),
}));

const mockMoveElements = jest.fn();

jest.mock('@core/app/svgedit/operations/move', () => ({
  moveElements: (...args: any[]) => mockMoveElements(...args),
}));

const mockSyncStl = jest.fn();

jest.mock('@core/app/svgedit/stl/clipboard', () => ({
  syncStlTransformsFromRects: (...args: any[]) => mockSyncStl(...args),
}));

const mockGetRotationAngle = jest.fn();
const mockSetRotationAngle = jest.fn();

jest.mock('@core/app/svgedit/transform/rotation', () => ({
  getRotationAngle: (...args: any[]) => mockGetRotationAngle(...args),
  setRotationAngle: (...args: any[]) => mockSetRotationAngle(...args),
}));

const mockGetBBox = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: (...args: any[]) => mockGetBBox(...args),
}));

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    subCommands: any[] = [];

    addSubCommand(cmd: any) {
      this.subCommands.push(cmd);
    }

    isEmpty() {
      return this.subCommands.length === 0;
    }
  },
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

import { generateSelectedElementCircularArray } from './circularArray';

const createElem = (attrs: Record<string, string> = {}) => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  Object.entries(attrs).forEach(([key, value]) => elem.setAttribute(key, value));

  return elem;
};

const round = (values: number[]) => values.map((value) => Math.round(value * 1e6) / 1e6);

// the selection's centre is (110, 0); the array turns about the origin
const params = {
  center: { x: 0, y: 0 },
  selectionCenter: { x: 110, y: 0 },
};

describe('generateSelectedElementCircularArray', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPasteElements.mockImplementation(async () => ({ cmd: { isEmpty: () => false }, elems: [createElem()] }));
    mockMoveElements.mockReturnValue({ isEmpty: () => false });
    // every pasted element sits on the original: a 20 × 10 box centred on (110, 0)
    mockGetBBox.mockReturnValue({ height: 10, width: 20, x: 100, y: -5 });
    mockGetRotationAngle.mockReturnValue(0);
  });

  test('pastes one copy per angle in place, without selecting it, and reports progress', async () => {
    const onProgress = jest.fn();

    await generateSelectedElementCircularArray(
      { ...params, angles: [90, 180, 270], rotateCopies: true },
      { addToHistory: false, onProgress },
    );

    expect(mockCopySelectedElements).toHaveBeenCalledTimes(1);
    expect(mockPasteElements).toHaveBeenCalledTimes(3);
    expect(mockPasteElements).toHaveBeenNthCalledWith(1, {
      isSubCmd: true,
      selectElement: false,
      type: 'inPlace',
      useCache: false,
    });
    expect(mockPasteElements).toHaveBeenNthCalledWith(2, expect.objectContaining({ useCache: true }));
    expect(onProgress.mock.calls).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
    expect(mockClearCache).toHaveBeenCalledTimes(1);
  });

  test('rotate copies on: turns each copy through setRotationAngle and moves its centre around', async () => {
    mockGetRotationAngle.mockReturnValue(30);

    const cmd = await generateSelectedElementCircularArray(
      { ...params, angles: [90, 180], rotateCopies: true },
      { addToHistory: false },
    );

    expect(mockSetRotationAngle.mock.calls.map(([, value]) => value)).toEqual([120, -150]);
    expect(mockSetRotationAngle).toHaveBeenCalledWith(expect.anything(), 120, { parentCmd: cmd });

    // (110, 0) turned +90 (clockwise on screen) is (0, 110); turned 180 it is (-110, 0)
    const [first, second] = mockMoveElements.mock.calls;

    expect(round(first[0])).toEqual([-110]);
    expect(round(first[1])).toEqual([110]);
    expect(round(second[0])).toEqual([-220]);
    expect(round(second[1])).toEqual([0]);
    expect(first[3]).toBe(false);
  });

  test('rotate copies off: keeps the angle and moves the selection centre around', async () => {
    mockPasteElements.mockImplementation(async () => ({
      cmd: { isEmpty: () => false },
      elems: [createElem(), createElem()],
    }));

    await generateSelectedElementCircularArray(
      { ...params, angles: [-90], rotateCopies: false },
      { addToHistory: false },
    );

    expect(mockSetRotationAngle).not.toHaveBeenCalled();

    // -90 turns (110, 0) to (0, -110); both objects of the selection move together
    const [[dx, dy]] = mockMoveElements.mock.calls;

    expect(round(dx)).toEqual([-110, -110]);
    expect(round(dy)).toEqual([-110, -110]);
  });

  test('shifts the variable-text offset by the copy number', async () => {
    const vt = createElem({ 'data-vt-offset': '2' });
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const inner = createElem({ 'data-vt-offset': '0' });

    group.appendChild(inner);
    mockPasteElements
      .mockResolvedValueOnce({ cmd: { isEmpty: () => false }, elems: [vt] })
      .mockResolvedValueOnce({ cmd: { isEmpty: () => false }, elems: [group] });

    await generateSelectedElementCircularArray(
      { ...params, angles: [90, 180], rotateCopies: false },
      { addToHistory: false },
    );

    expect(vt.getAttribute('data-vt-offset')).toBe('3');
    expect(inner.getAttribute('data-vt-offset')).toBe('2');
  });

  test('still counts a copy whose paste failed', async () => {
    const onProgress = jest.fn();

    mockPasteElements.mockResolvedValueOnce(null);

    await generateSelectedElementCircularArray(
      { ...params, angles: [90, 180], rotateCopies: true },
      { addToHistory: false, onProgress },
    );

    expect(mockMoveElements).toHaveBeenCalledTimes(1);
    expect(onProgress.mock.calls).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  test('returns the command for a preview and adds it to history otherwise', async () => {
    const preview = await generateSelectedElementCircularArray(
      { ...params, angles: [90], rotateCopies: true },
      { addToHistory: false },
    );

    expect(preview).not.toBeNull();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();

    const result = await generateSelectedElementCircularArray({ ...params, angles: [90], rotateCopies: true });

    expect(result).toBeNull();
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });
});
