const mockGetSelectedElements = jest.fn();
const mockTempGroupSelectedElements = jest.fn();

jest.mock('../selection', () => ({
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
  tempGroupSelectedElements: (...args: any[]) => mockTempGroupSelectedElements(...args),
}));

jest.mock('../history/history', () => ({
  BatchCommand: class {
    subCommands: unknown[] = [];
    addSubCommand = (cmd: unknown) => this.subCommands.push(cmd);
    isEmpty = () => this.subCommands.length === 0;
  },
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('../history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

// every element is a 10x10 box whose top-left corner is its x / y attribute
const boxOf = (elem: Element) => ({
  height: 10,
  width: 10,
  x: Number(elem.getAttribute('x')),
  y: Number(elem.getAttribute('y')),
});

jest.mock('../utils/getBBox', () => ({
  getBBoxFromElements: jest.fn((elems: Element[]) => {
    const boxes = elems.map(boxOf);
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));

    return {
      height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
      width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
      x,
      y,
    };
  }),
}));

const mockMoveElements = jest.fn();

jest.mock('./move', () => ({
  moveElements: (...args: any[]) => mockMoveElements(...args),
}));

import { getBBoxFromElements } from '../utils/getBBox';
import { distributeSelectedElements } from './distribute';

const el = (id: string) => document.getElementById(id)!;

describe('distributeSelectedElements', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMoveElements.mockReturnValue({ isEmpty: () => false });
    // b1 and b2 are one cross-layer group, 30 wide as a whole (x 10..40, center 25)
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer">
          <rect id="a" x="0" y="0" /><rect id="b1" x="10" y="50" data-group-ids="xg" /><rect id="c" x="100" y="200" />
        </g>
        <g class="layer"><rect id="b2" x="30" y="70" data-group-ids="xg" /></g>
      </svg>`;
    mockGetSelectedElements.mockReturnValue([el('c'), el('b2'), el('a'), el('b1')]);
  });

  test('moves the group in the middle as one object, horizontally', () => {
    distributeSelectedElements('x');

    expect(getBBoxFromElements).toHaveBeenCalledWith([el('a')], { ignoreRotation: false, useShapeBounds: true });
    // centers: a 5, group 25, c 105 -> the group goes to 55
    expect(mockMoveElements).toHaveBeenCalledTimes(1);
    expect(mockMoveElements).toHaveBeenCalledWith([30, 30], [0, 0], [el('b2'), el('b1')], false);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockTempGroupSelectedElements).toHaveBeenCalledTimes(1);
  });

  test('vertically', () => {
    distributeSelectedElements('y');

    // centers: a 5, group 65 (y 50..80), c 205 -> the group goes to 105
    expect(mockMoveElements).toHaveBeenCalledWith([0, 0], [40, 40], [el('b2'), el('b1')], false);
  });

  test('a group and one other object are only two objects: nothing to distribute', () => {
    mockGetSelectedElements.mockReturnValue([el('a'), el('b1'), el('b2')]);

    expect(distributeSelectedElements('x')).toBeUndefined();
    expect(mockMoveElements).not.toHaveBeenCalled();
    expect(mockTempGroupSelectedElements).toHaveBeenCalledTimes(1);
  });

  test('as a sub command it returns the command without touching the history', () => {
    const cmd = distributeSelectedElements('x', true);

    expect(cmd).toBeDefined();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });
});
