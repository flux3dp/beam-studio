const mockCopySelectedElements = jest.fn();

jest.mock('./copy', () => ({
  copySelectedElements: (...args: any[]) => mockCopySelectedElements(...args),
}));

const mockPasteElements = jest.fn();

jest.mock('../helpers/destination', () => ({ captureDestination: () => () => true, captureRead: () => () => true }));

jest.mock('./paste', () => ({
  pasteElements: (...args: any[]) => mockPasteElements(...args),
}));

const mockMoveElements = jest.fn();

jest.mock('@core/app/svgedit/operations/move', () => ({
  moveElements: (...args: any[]) => mockMoveElements(...args),
}));

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: () => [],
}));

jest.mock('@core/app/svgedit/stl/clipboard', () => ({
  syncStlTransformsFromRects: jest.fn(),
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

jest.mock('../../../history/undoManager', () => ({
  addCommandToHistory: jest.fn(),
}));

import { generateSelectedElementArray } from './array';

describe('generateSelectedElementArray', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPasteElements.mockImplementation(async () => ({
      cmd: { isEmpty: () => false },
      elems: [document.createElement('div')],
    }));
    mockMoveElements.mockReturnValue({ isEmpty: () => false });
  });

  test('reports progress after each filled grid position', async () => {
    const onProgress = jest.fn();

    await generateSelectedElementArray({ dx: 10, dy: 20 }, { column: 2, row: 2 }, { addToHistory: false, onProgress });

    expect(mockPasteElements).toHaveBeenCalledTimes(3);
    expect(onProgress.mock.calls).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  test('still counts a position whose paste failed', async () => {
    const onProgress = jest.fn();

    mockPasteElements.mockResolvedValueOnce(null);

    await generateSelectedElementArray({ dx: 10, dy: 20 }, { column: 3, row: 1 }, { addToHistory: false, onProgress });

    expect(onProgress.mock.calls).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  test('works without a progress callback', async () => {
    const cmd = await generateSelectedElementArray({ dx: 10, dy: 20 }, { column: 2, row: 1 }, { addToHistory: false });

    expect(cmd).not.toBeNull();
    expect(mockMoveElements).toHaveBeenCalledWith([10], [0], expect.any(Array), false, true);
  });
});
