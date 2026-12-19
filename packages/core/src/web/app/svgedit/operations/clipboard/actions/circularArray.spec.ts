const mockPrepareSelectedCopy = jest.fn(async () => ({ isCurrent: () => true }));

jest.mock('./copy', () => ({
  prepareSelectedCopy: () => mockPrepareSelectedCopy(),
}));

const mockPasteElements = jest.fn();

jest.mock('./paste', () => ({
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

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

import { getSelectedGroupAngle, rotateWholeGroups } from '@core/app/svgedit/group/crossLayerGroup';
import { BatchCommand, InsertElementCommand } from '@core/app/svgedit/history/history';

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
    document.body.innerHTML = '';
    window.svgedit.transformlist = { getTransformList: () => null, removeElementFromListMap: jest.fn() };
    window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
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

    expect(mockPrepareSelectedCopy).toHaveBeenCalledTimes(1);
    expect(mockPasteElements).toHaveBeenCalledTimes(3);
    expect(mockPasteElements).toHaveBeenNthCalledWith(1, {
      cache: { isCurrent: expect.any(Function) },
      isSubCmd: true,
      selectElement: false,
      type: 'inPlace',
    });
    expect(mockPasteElements.mock.calls[1][0].cache).toBe(mockPasteElements.mock.calls[0][0].cache);
    expect(onProgress.mock.calls).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  test.each([true, false])(
    'retains the angle of each copied group through undo/redo (rotate %s)',
    async (rotateCopies) => {
      document.body.innerHTML = `<svg id="svgcontent">
      <g class="layer" id="front"><rect data-group-ids="source" data-group-angles="30"/></g>
      <g class="layer" id="back"><rect data-group-ids="source" data-group-angles="30"/></g>
      <g data-tempgroup="true" id="selection"/>
    </svg>`;

      const layers = ['front', 'back'].map((id) => document.getElementById(id)!);
      const selection = document.getElementById('selection')!;
      const paste = new BatchCommand();
      const copies = layers.map((layer) => {
        const copy = createElem({ 'data-group-angles': '30 -10', 'data-group-ids': 'copy nested' });

        layer.appendChild(copy);
        paste.addSubCommand(new InsertElementCommand(copy));

        return copy;
      });
      const reselect = () => {
        selection.append(...copies);

        const angle = getSelectedGroupAngle(selection);

        copies.forEach((copy, i) => layers[i].appendChild(copy));

        return angle;
      };

      mockGetRotationAngle.mockReturnValue(30);
      mockPasteElements.mockResolvedValueOnce({ cmd: paste, elems: copies });
      mockMoveElements.mockReturnValueOnce(null);

      const command = await generateSelectedElementCircularArray(
        { ...params, angles: [90], rotateCopies },
        { addToHistory: false },
      );
      const expected = rotateCopies ? 120 : 30;

      expect(mockSetRotationAngle.mock.calls.map(([, value]) => value)).toEqual(rotateCopies ? [120, 120] : []);
      expect(reselect()).toBe(expected);
      expect(copies.map((copy) => copy.getAttribute('data-group-angles'))).toEqual(Array(2).fill(`${expected} -10`));
      command!.unapply();
      expect(copies.every((copy) => !copy.isConnected)).toBe(true);
      command!.apply();
      expect(reselect()).toBe(expected);

      // Absolute panel input computes a delta from the angle recovered on reselection.
      const delta = 135 - reselect();

      expect(delta).toBe(rotateCopies ? 15 : 105);
      rotateWholeGroups(copies, delta);
      expect(reselect()).toBe(135);
      layers.forEach((layer) => expect(layer.firstElementChild?.getAttribute('data-group-angles')).toBe('30'));
    },
  );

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

  test('applies each orbit before the styled frame, measuring only the first copy', async () => {
    const parent = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const copies = [createElem(), createElem()];
    const frame = { a: 1, b: 0, c: 0, d: 1, e: 200, f: 140 } as DOMMatrix;
    const measure = jest.fn(() => frame);

    parent.getScreenCTM = () => ({ inverse: () => ({ multiply: () => frame }) }) as DOMMatrix;
    for (const copy of copies) {
      parent.append(copy);
      copy.setAttribute('style', 'transform:translate(200px,140px);fill:red');
      copy.setAttribute('transform-origin', '800 900');
      copy.getScreenCTM = measure;

      const cmd = new BatchCommand();

      cmd.addSubCommand(new InsertElementCommand(copy));
      mockPasteElements.mockResolvedValueOnce({ cmd, elems: [copy] });
    }

    const command = await generateSelectedElementCircularArray(
      { ...params, angles: [90, 180], rotateCopies: true },
      { addToHistory: false },
    );

    expect(measure).toHaveBeenCalledTimes(1);
    expect(copies[0]).toHaveAttribute('transform', 'rotate(90 0 0) matrix(1 0 0 1 200 140)');
    expect(copies[1]).toHaveAttribute('transform', 'rotate(180 0 0) matrix(1 0 0 1 200 140)');
    expect(copies[0]).not.toHaveAttribute('transform-origin');
    expect(copies[0].style.fill).toBe('red');
    expect(copies[0].style.transform).toBe('');
    command!.unapply();
    expect(copies[0]).toHaveAttribute('transform-origin', '800 900');
    expect(copies[0].style.transform).toContain('translate');
    command!.apply();
    expect(copies[0]).not.toHaveAttribute('transform-origin');
  });

  test('orbits the visible center even when replacing an off-center rotation', async () => {
    mockGetRotationAngle.mockReturnValue(30);
    // The rotated center is (90,20), the local center is (110,0).
    mockGetBBox.mockImplementation((_, options) =>
      options?.ignoreRotation === false
        ? { height: 10, width: 20, x: 80, y: 15 }
        : { height: 10, width: 20, x: 100, y: -5 },
    );
    await generateSelectedElementCircularArray(
      { ...params, angles: [180], rotateCopies: true },
      { addToHistory: false },
    );

    const [dx, dy] = mockMoveElements.mock.calls[0];

    expect(round(dx)).toEqual([-200]);
    expect(round(dy)).toEqual([-20]);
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

  test('keeps the variable text increment when a copied symbol is rebuilt', async () => {
    const instance = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const text = createElem({ 'data-vt-offset': '5' });

    instance.setAttribute('data-symbol-instance', 'copy');
    instance.setAttribute('data-symbol-vt-offset', '2');
    instance.append(text);
    mockPasteElements.mockResolvedValueOnce({ cmd: { isEmpty: () => false }, elems: [instance] });

    await generateSelectedElementCircularArray(
      { ...params, angles: [90], rotateCopies: false },
      { addToHistory: false },
    );

    expect(text.getAttribute('data-vt-offset')).toBe('6');
    expect(instance.getAttribute('data-symbol-vt-offset')).toBe('3');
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
