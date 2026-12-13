const mockGetBBoxFromElements = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBoxFromElements: (...args: unknown[]) => mockGetBBoxFromElements(...args),
}));

const mockMoveCmd = { isEmpty: () => false };
const mockMoveElements = jest.fn(() => mockMoveCmd);

jest.mock('@core/app/svgedit/operations/move', () => ({
  moveElements: (...args: unknown[]) => mockMoveElements(...(args as [])),
}));

const mockGetLastCommand = jest.fn();
const mockGetRevision = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  getLastCommand: () => mockGetLastCommand(),
  getRevision: () => mockGetRevision(),
}));

jest.mock('@core/app/svgedit/workarea', () => ({
  boundary: { maxX: 3000, maxY: 2100, minX: 0, minY: 0 },
  model: 'fbm1',
  zoomRatio: 0.2,
}));

let mockShowRulers = false;

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ show_rulers: mockShowRulers }) },
}));

import { BatchCommand } from '@core/app/svgedit/history/history';

import { CASCADE_STEP, computePlacement, placeNewContent, resetPlacementSequence } from './placeNewContent';

const bed = { maxX: 3000, maxY: 2100, minX: 0, minY: 0 };

describe('computePlacement', () => {
  const item = { height: 500, width: 500, x: 0, y: 0 };

  test('centres in the visible part of the work area', () => {
    const { center } = computePlacement(item, { height: 2000, width: 3000, x: 500, y: 250 }, bed, null);

    expect(center).toEqual({ x: 1750, y: 1175 });
  });

  test('keeps an item that fits inside the work area', () => {
    const { center } = computePlacement(
      { height: 500, width: 600, x: 0, y: 0 },
      { height: 2000, width: 3000, x: 2500, y: 0 },
      bed,
      null,
    );

    expect(center.x).toBe(2700);
  });

  test('aligns an item larger than the work area to its left and top edges', () => {
    const { center } = computePlacement(
      { height: 3000, width: 4000, x: 0, y: 0 },
      { height: 1000, width: 1000, x: 1000, y: 500 },
      bed,
      null,
    );

    expect(center).toEqual({ x: 2000, y: 1500 });
  });

  test('steps 5 mm right and down, and turns back at the edge', () => {
    const view = { height: 2100, width: 600, x: 2400, y: 0 };
    const first = computePlacement(item, view, bed, null);

    expect(first.center).toEqual({ x: 2700, y: 1050 });

    const second = computePlacement(item, view, bed, first);

    expect(second.center).toEqual({ x: 2750, y: 1050 + CASCADE_STEP });

    const third = computePlacement(item, view, bed, second);

    // the step is cut short at the edge, and the next one goes the other way
    expect(third.center).toEqual({ x: 2750, y: 1050 + 2 * CASCADE_STEP });
    expect(third.direction).toEqual({ x: -1, y: 1 });
    expect(computePlacement(item, view, bed, third).center.x).toBe(2700);
  });

  test('holds an axis the item fills', () => {
    const view = { height: 400, width: 3000, x: 0, y: 1000 };
    const first = computePlacement(item, view, bed, null);
    const second = computePlacement(item, view, bed, first);

    expect(second.center.y).toBe(first.center.y);
    expect(second.center.x).toBe(first.center.x + CASCADE_STEP);
  });

  test('without the work area in view, takes the legal position nearest the view centre', () => {
    const result = computePlacement(item, { height: 1000, width: 1000, x: 5000, y: 500 }, bed, null);

    expect(result.exposed).toBeNull();
    expect(result.center).toEqual({ x: 2750, y: 1000 });
  });
});

describe('placeNewContent', () => {
  let workarea: HTMLDivElement;
  let svgcontent: SVGSVGElement;
  let elem: SVGGraphicsElement;
  // scene (0, 0) shows at client (-100, -50), 0.2 px per scene unit
  const matrix = { a: 0.2, b: 0, c: 0, d: 0.2, e: -100, f: -50 };
  const newBatch = () => {
    const batch = new BatchCommand();

    jest.spyOn(batch, 'addSubCommand');

    return batch;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    resetPlacementSequence();
    mockShowRulers = false;
    document.body.innerHTML = '<div id="workarea"></div><svg id="svgcontent"></svg>';
    workarea = document.getElementById('workarea') as HTMLDivElement;
    svgcontent = document.getElementById('svgcontent') as unknown as SVGSVGElement;
    Object.defineProperty(workarea, 'clientWidth', { configurable: true, value: 600 });
    Object.defineProperty(workarea, 'clientHeight', { configurable: true, value: 400 });
    workarea.getBoundingClientRect = () => ({ bottom: 400, left: 0, right: 600, top: 0 }) as DOMRect;
    (svgcontent as any).getScreenCTM = () => matrix;
    elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect') as SVGGraphicsElement;
    mockGetBBoxFromElements.mockReturnValue({ height: 500, width: 500, x: 0, y: 0 });
    mockGetRevision.mockReturnValue(7);
    mockGetLastCommand.mockReturnValue(null);
  });

  test('moves the content to the middle of the visible work area inside the insert command', () => {
    const batch = newBatch();

    placeNewContent([elem], batch);

    // visible scene x 500..3500, y 250..2250; work area clips to x 500..3000, y 250..2100
    expect(mockMoveElements).toHaveBeenCalledTimes(1);
    expect(mockMoveElements).toHaveBeenCalledWith([1500], [925], [elem], false);
    expect(batch.addSubCommand).toHaveBeenCalledWith(mockMoveCmd);
  });

  test('leaves out the rulers and a panel that stays open over the canvas', () => {
    const drawer = document.createElement('div');

    drawer.getBoundingClientRect = () => ({ bottom: 400, left: 0, right: 300, top: 0 }) as DOMRect;
    mockShowRulers = true;

    placeNewContent([elem], newBatch(), { coveredBy: drawer });

    // visible client x 300..600 -> scene 2000..3000; y 15..400 -> scene 325..2100
    expect(mockMoveElements).toHaveBeenCalledWith([2500 - 250], [1212.5 - 250], [elem], false);
  });

  test('continues the cascade while nothing else happened', () => {
    const first = newBatch();

    placeNewContent([elem], first);
    mockGetLastCommand.mockReturnValue(first);
    mockGetRevision.mockReturnValue(8);
    placeNewContent([elem], newBatch());

    expect(mockMoveElements).toHaveBeenLastCalledWith([1500 + CASCADE_STEP], [925 + CASCADE_STEP], [elem], false);
  });

  test('starts over after another edit, an undo or a redo', () => {
    const first = newBatch();

    placeNewContent([elem], first);
    mockGetLastCommand.mockReturnValue(first);
    // undo then redo: the same command is last again, but the history moved
    mockGetRevision.mockReturnValue(10);
    placeNewContent([elem], newBatch());

    expect(mockMoveElements).toHaveBeenLastCalledWith([1500], [925], [elem], false);
  });

  test('starts over when another command is the latest', () => {
    placeNewContent([elem], newBatch());
    mockGetLastCommand.mockReturnValue(newBatch());
    mockGetRevision.mockReturnValue(8);
    placeNewContent([elem], newBatch());

    expect(mockMoveElements).toHaveBeenLastCalledWith([1500], [925], [elem], false);
  });

  test('starts over after panning', () => {
    const first = newBatch();

    placeNewContent([elem], first);
    mockGetLastCommand.mockReturnValue(first);
    mockGetRevision.mockReturnValue(8);
    workarea.scrollLeft = 10;
    placeNewContent([elem], newBatch());

    expect(mockMoveElements).toHaveBeenLastCalledWith([1500], [925], [elem], false);
  });

  test('scrolls the content into view when no work area is visible', () => {
    // scene (0, 0) far right of the screen: the view shows scene x < 0 only
    (svgcontent as any).getScreenCTM = () => ({ ...matrix, e: 2000 });

    placeNewContent([elem], newBatch());

    // nearest legal centre x is 250; its left edge (scene 0) sits at client 2000
    expect(mockMoveElements).toHaveBeenCalledWith([0], [expect.closeTo(1000)], [elem], false);
    expect(workarea.scrollLeft).toBe(2000 + 100 - 600);
  });

  test('does nothing without a canvas', () => {
    document.body.innerHTML = '';

    placeNewContent([elem], newBatch());

    expect(mockMoveElements).not.toHaveBeenCalled();
  });
});
