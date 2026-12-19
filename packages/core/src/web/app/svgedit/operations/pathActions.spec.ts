import { SVGPathData } from 'svg-pathdata';

import type { BaseHistoryCommand } from '@core/app/svgedit/history/history';
import type Path from '@core/app/svgedit/path/Path';

// The Paper scope exposes Project via its prototype, which the test transpiler skips.
jest.mock('paper', () => ({ Project: jest.requireActual('paper').Project }));

// Use the same segment-list and grip APIs as Beam Studio. jsdom represents paths as SVGElement.
Object.defineProperty(window, 'SVGPathElement', { configurable: true, value: SVGElement });
require('../../../../../public/js/lib/svgeditor/pathseg.js');
require('../../../../../public/js/lib/svgeditor/path.js');

window.svgedit.utilities = { convertPath: (el: Element) => el.getAttribute('d') };

const mockAddHistory = jest.fn<void, [BaseHistoryCommand]>();
const mockSetStarted = jest.fn();
const mockSelectOnly = jest.fn();
const mockUnregister = jest.fn();
let mockId = 0;
let mockPathActions: ReturnType<typeof initPathActions>;

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (svg: object) => void) =>
    cb({
      Canvas: {
        addCommandToHistory: (cmd: BaseHistoryCommand) => mockAddHistory(cmd),
        call: jest.fn(),
        get pathActions() {
          return mockPathActions;
        },
        undoMgr: { addCommandToHistory: (cmd: BaseHistoryCommand) => mockAddHistory(cmd) },
      },
      Editor: { updateContextPanel: jest.fn() },
    }),
}));
jest.mock('@core/app/actions/beambox/constant', () => ({ dpmm: 10 }));
jest.mock('@core/app/actions/canvas/preview-region-indicator', () => ({ hide: jest.fn() }));
jest.mock('@core/app/actions/message-caller', () => ({ openMessage: jest.fn() }));
jest.mock('@core/app/components/beambox/RightPanel/contexts/RightPanelController', () => ({
  updatePathEditPanel: jest.fn(),
}));
jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => false }));
jest.mock('@core/app/svgedit/autoAlign', () => ({
  clearAlignLines: jest.fn(),
  collectAlignPoints: jest.fn(),
  isEnabled: () => false,
}));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerElement: () => document.getElementById('layer'),
}));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  selectOnly: (...args: unknown[]) => mockSelectOnly(...args),
}));
jest.mock('@core/app/svgedit/selector', () => ({}));
jest.mock('@core/app/svgedit/text/textactions', () => ({}));
jest.mock('@core/app/svgedit/transform/coords', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ height: 40, width: 40, x: 0, y: 0 }) }));
jest.mock('@core/app/svgedit/warp/draft', () => ({ cancelWarp: () => false, finishWarp: jest.fn() }));
jest.mock('@core/app/svgedit/canvases/canvasManager', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({ zoomRatio: 1 }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockSimplifyPathD = jest.fn((d: string, _rotation: unknown) => d);

jest.mock('@core/helpers/path/simplifyPath', () => ({
  simplifyPathD: (d: string, rotation: unknown) => mockSimplifyPathD(d, rotation),
}));

const mockUnregisterDelete = jest.fn();
const mockShortcuts: Record<string, () => void> = {};

jest.mock('@core/helpers/shortcuts', () => ({
  isFocusingOnInputs: () => false,
  isInBaseScope: () => true,
  on: (keys: string[], handler: () => void) => {
    keys.forEach((key) => {
      mockShortcuts[key] = handler;
    });

    return keys.includes('Escape') ? mockUnregister : mockUnregisterDelete;
  },
}));

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { BatchCommand, InsertElementCommand, RemoveElementCommand } from '@core/app/svgedit/history/history';
import undoManager, { UndoManager } from '@core/app/svgedit/history/undoManager';
import { redo, undo } from '@core/app/svgedit/history/utils';
import { usePenHistory } from '@core/app/svgedit/path/penHistory';
import { findPenTarget } from '@core/app/svgedit/path/penEndpoints';
import { selectedCubic, selectedDistanceMm } from '@core/app/svgedit/path/selectedPair';
import { selectedCut, selectedPosition } from '@core/app/svgedit/path/straightEdits';
import { nodeMoves, nodePosition } from '@core/app/svgedit/path/straightNodes';
import * as curveModel from '@core/app/svgedit/text/curve/model';
import { readCorners, writeCorners } from '@core/app/svgedit/vertexCorners/model';

import initPathActions from './pathActions';

const edit = window.svgedit;
const getPath = (): Path => edit.path.path;
const getLayer = () => document.querySelector<SVGGElement>('#layer')!;
const assignAttributes = (el: Element, attrs: Record<string, string>) => {
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
};
const addPath = (d: string, id = 'test') => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

  assignAttributes(path, { d, id });
  getLayer().append(path);

  return path;
};

const canvas = {
  addCommandToHistory: mockAddHistory,
  addSvgElementFromJson: ({ attr }: { attr: { d: string; id: string } }) => addPath(attr.d, attr.id),
  call: jest.fn(),
  cleanupElement: jest.fn(),
  getContainer: getLayer,
  getCurrentShape: () => ({ opacity: 1 }),
  getId: () => `id${mockId}`,
  getMouseTarget: () => getLayer().firstElementChild,
  getNextId: () => `id${++mockId}`,
  getRubberBox: () => null,
  unsafeAccess: { setStarted: mockSetStarted },
};
const actions = initPathActions(canvas);
const handler = { handleHistoryEvent: actions.handleHistoryEvent, renderText: jest.fn() };

mockPathActions = actions;
Object.assign(canvas, { pathActions: actions });

const drawPoint = (x: number, y: number) => {
  actions.mouseDown(new MouseEvent('mousedown'), getLayer(), x, y);
  actions.mouseUp(new MouseEvent('mouseup'));
};

beforeAll(() => {
  edit.units = { shortFloat: (point: number[]) => point };
  edit.browser = { supportsPathInsertItemBefore: () => true, supportsPathReplaceItem: () => true };
  edit.utilities = {
    assignAttributes,
    ...edit.utilities,
    getElem: (id: string) => document.getElementById(id),
    getRotationAngle: () => 0,
    getRotationAngleFromTransformList: () => 0,
  };
  edit.transformlist = { getTransformList: () => ({ numberOfItems: 0 }), removeElementFromListMap: jest.fn() };
  edit.path.init({ getCurrentZoom: () => 1 });
});

beforeEach(() => {
  jest.clearAllMocks();
  mockId = 0;
  document.body.innerHTML = '<svg><g id="selectorParentGroup"/><g id="layer"/></svg>';
  edit.path.path = null;
  useCanvasStore.setState({ mouseMode: 'select' });
  useGlobalPreferenceStore.setState({ continuous_drawing: false });
});

afterEach(() => {
  actions.clear();
  edit.path.clearData();
});

test('honors an explicitly unlinked corner even with symmetric handle coordinates', () => {
  const elem = addPath('M0 0C10 10 15 0 20 0C25 0 30 10 40 10');

  elem.setAttribute('data-nodeTypes', '{"1":0}');
  actions.toEditMode(elem);
  expect(getPath().nodePoints[1].linkType).toBe(0);
  elem.removeAttribute('data-nodeTypes');
  getPath().reloadGeometry();
  expect(getPath().nodePoints[1].linkType).toBe(2);
  getPath().addPtsToSelection(1);
  getPath().setSelectedNodeType(0);

  const [command] = mockAddHistory.mock.calls[0];

  command.unapply(handler);
  expect(getPath().nodePoints[1].linkType).toBe(2);
  command.apply(handler);
  expect(getPath().nodePoints[1].linkType).toBe(0);
});

test('rounds a selection of sharp nodes in a single undo step', () => {
  const elem = addPath('M0 0L20 10L30 20L40 40');

  actions.toEditMode(elem);

  const before = elem.getAttribute('d');

  getPath().addPtsToSelection([1, 2]);
  actions.setRound();

  const after = elem.getAttribute('d');

  expect(after).not.toBe(before);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);

  const [cmd] = mockAddHistory.mock.calls[0];

  cmd.unapply(handler);
  expect(elem.getAttribute('d')).toBe(before);
  cmd.apply(handler);
  expect(elem.getAttribute('d')).toBe(after);
});

test('does not straighten a cubic after its parent layer becomes locked', () => {
  const elem = addPath('M0 0C10 10 15 0 20 0L35 0');

  actions.toEditMode(elem);
  getPath().addPtsToSelection([0, 1]);

  const segment = selectedCubic(getPath())!;

  expect(segment).toBeTruthy();
  getLayer().setAttribute('data-lock', 'true');
  actions.straightenSegment(segment);
  expect(mockAddHistory).not.toHaveBeenCalled();
  expect(selectedCubic(getPath())).toBeNull();
});

test('joins coincident nodes from separate contours without a zero-length bridge', () => {
  const elem = addPath('M0 0L20 0M20 0L40 0');

  actions.toEditMode(elem);
  getPath().addPtsToSelection([1, 2]);
  actions.connectNodes();
  expect(getPath().nodePoints.map(({ x }) => x)).toEqual([0, 20, 40]);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);

  const [cmd] = mockAddHistory.mock.calls[0];

  cmd.unapply(handler);
  expect(getPath().nodePoints).toHaveLength(4);
});

test('disconnect preserves later quadratic handle ownership and node linkage through undo and redo', () => {
  const elem = addPath('M0 0L20 0L40 0Q50 20 60 0');

  assignAttributes(elem, { 'data-nodeTypes': '{"3":1}', 'data-segInfo': '{"3":1}' });
  actions.toEditMode(elem);
  getPath().addPtsToSelection([1]);

  const last = () => getPath().nodePoints.at(-1)!;

  expect(last().controlPoints).toHaveLength(1);
  actions.disconnectNode();
  expect(last().controlPoints).toHaveLength(1);
  expect(last().linkType).toBe(1);

  const [cmd] = mockAddHistory.mock.calls[0];

  cmd.unapply(handler);
  expect(last().controlPoints).toHaveLength(1);
  cmd.apply(handler);
  expect(last().controlPoints).toHaveLength(1);
  expect(last().linkType).toBe(1);
});

test('reversing a joined contour keeps its arcs and quadratic handles on the original nodes', () => {
  const elem = addPath('M0 0Q10 20 20 0A20 10 15 0 1 40 0M100 10L140 10');

  assignAttributes(elem, { 'data-segInfo': '{"1":1}' });
  actions.toEditMode(elem);
  getPath().addPtsToSelection([0, 3]);

  const css = jest.spyOn(window, 'getComputedStyle').mockReturnValue(document.body.style);

  try {
    actions.connectNodes();
  } finally {
    css.mockRestore();
  }
  expect(getPath().segs.map(({ type }) => type)).toEqual([2, 10, 8, 4, 4]);

  const { angle, r1, r2, sweepFlag } = getPath().segs[1].item;

  expect([r1, r2, angle, Boolean(sweepFlag)]).toEqual([20, 10, 15, false]);
  expect(getPath().segs[2].controlPoints[0].nodePoint?.x).toBe(20);
});

test('Done releases the edit overlay and segment cache before the next edit', () => {
  const elem = addPath('M0 0C1 1 2 2 3 3Q5 4 3 0L0 0Z'.repeat(128));
  const remove = jest.spyOn(edit.path, 'removePath');

  try {
    actions.toEditMode(elem);
    getPath().selectPt(1);
    expect(document.getElementById('ctrlpointgrip_1c2')).not.toBeNull();

    const hide = jest.spyOn(getPath(), 'hideAllNodes');

    actions.clear();
    expect(hide).not.toHaveBeenCalled();
    expect(document.getElementById('pathpointgrip_container')).toBeNull();
    expect(remove).toHaveBeenCalledWith(elem.id);
    expect(getPath()).toBeNull();
    expect(mockSelectOnly).toHaveBeenCalledWith([elem], true);

    actions.toEditMode(elem);
    expect(getPath().nodePoints).toHaveLength(384);
    expect(document.getElementById('pathpointgrip_383')?.getAttribute('display')).toBe('block');
    expect(document.getElementById('ctrlpointgrip_1c2')).toBeNull();
    expect(mockAddHistory).not.toHaveBeenCalled();
  } finally {
    remove.mockRestore();
  }
});

describe('dense path grips', () => {
  const observer = window.ResizeObserver;
  const disconnect = jest.fn();
  const distant = 'M2000 2000L2100 2000'.repeat(1000);
  let area: HTMLElement;

  beforeEach(() => {
    window.ResizeObserver = jest.fn().mockImplementation(() => ({ disconnect, observe: jest.fn() }));
    area = document.createElement('div');
    area.id = 'workarea';
    document.body.append(area);
    area.getBoundingClientRect = () => ({ height: 200, width: 300, x: 0, y: 0 }) as DOMRect;
  });

  afterEach(() => {
    window.ResizeObserver = observer;
  });

  const grip = (i: number) => getPath().nodePoints[i].elem;

  test('hits hidden anchors, preserves overlap order and handles a direct tap without inserting a node', () => {
    const elem = addPath('M1 2L10 2L10 4L20 4' + distant);

    actions.toEditMode(elem);

    const layer = document.querySelector<SVGGElement>('#pathpointgrip_container g')!;

    layer.getScreenCTM = () => new DOMMatrix([1, 0, 0, 1, 30, 20]);
    expect(getPath().nodePoints).toHaveLength(2004);
    expect(layer.childElementCount).toBe(2);
    expect(grip(0)).toBeUndefined();
    expect(grip(1)).toBeUndefined();
    expect(grip(2)?.isConnected).toBe(true);

    const event = new MouseEvent('mousedown', { clientX: 31, clientY: 22 });

    elem.dispatchEvent(event);
    actions.mouseDown(event, elem, 1, 2);
    actions.mouseUp(event);
    expect(getPath().selected_pts).toEqual([0]);
    expect(grip(0)?.getAttribute('cx')).toBe('1');
    expect(grip(1)?.isConnected).toBe(true);
    expect(mockAddHistory).not.toHaveBeenCalled();

    area.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 22 }));
    expect(layer.lastElementChild).toBe(grip(2));

    // Panning works with the same input coordinates and without reloading the segment list.
    area.getBoundingClientRect = () => ({ height: 200, width: 300, x: 1970, y: 1970 }) as DOMRect;
    area.dispatchEvent(new Event('scroll'));
    expect(grip(0)?.isConnected).toBe(true);
    expect(grip(3)).toBeUndefined();
    expect(grip(2003)?.isConnected).toBe(true);

    actions.clear();
    expect(disconnect).toHaveBeenCalledTimes(1);
    area.dispatchEvent(new Event('scroll'));
    expect(document.getElementById('pathpointgrip_container')).toBeNull();
  });

  test('box selection includes every hidden point and clears them without allocating their circles', () => {
    const elem = addPath('M1 2L2 2L4 2L7 4L10 4' + distant);
    const original = canvas.getRubberBox;
    const bounds = { height: 10, width: 20, x: 0, y: 0 };

    Object.assign(canvas, { getRubberBox: () => ({ getBBox: () => bounds }) });
    try {
      actions.toEditMode(elem);
      actions.mouseMove(20, 10);
      expect(getPath().selected_pts).toEqual([0, 1, 2, 3, 4]);
      expect(getPath().nodePoints[1].isSelected).toBe(true);
      expect(grip(1)).toBeUndefined();
      expect(document.querySelectorAll('#pathpointgrip_container circle')).toHaveLength(1);
      bounds.width = 0;
      actions.mouseMove(0, 0);
      expect(getPath().selected_pts).toEqual([]);
      expect(getPath().nodePoints.some((point) => point.isSelected)).toBe(false);
    } finally {
      canvas.getRubberBox = original;
    }
  });

  test('box-selected Bézier handles follow the viewport, while shift-selection hides them', () => {
    const elem = addPath('M1 2C12 3 18 3 28 2L50 4' + distant);
    const original = canvas.getRubberBox;
    const bounds = { height: 10, width: 35, x: 0, y: 0 };
    const handles = () => document.querySelectorAll('[id^="ctrlpointgrip_"][display="block"]');

    Object.assign(canvas, { getRubberBox: () => ({ getBBox: () => bounds }) });
    try {
      actions.toEditMode(elem);
      actions.mouseMove(35, 10);
      expect(getPath().selected_pts).toEqual([0, 1]);
      expect(handles()).toHaveLength(2);

      const initial = area.getBoundingClientRect;

      area.getBoundingClientRect = () => ({ height: 200, width: 300, x: 1970, y: 1970 }) as DOMRect;
      area.dispatchEvent(new Event('scroll'));
      expect(handles()).toHaveLength(0);
      area.getBoundingClientRect = initial;
      area.dispatchEvent(new Event('scroll'));
      expect(handles()).toHaveLength(2);
      getPath().addPtsToSelection(2);
      expect(handles()).toHaveLength(0);
    } finally {
      canvas.getRubberBox = original;
    }
  });

  test('rounding a dense selection never leaves handles on hidden anchors', () => {
    const elem = addPath('M1 2L9 2L25 4L50 4' + distant);

    actions.toEditMode(elem);
    getPath().addPtsToSelection([0, 1]);
    expect(grip(0)).toBeUndefined();
    actions.setRound();
    expect(getPath().nodePoints[0].controlPoints).toHaveLength(1);
    getPath().selectPt(3);
    expect(document.querySelector('[id^="ctrlpointgrip_"][display="block"]')).toBeNull();
    expect(document.querySelector('[id^="ctrlLine_"][display="block"]')).toBeNull();

    getPath().selectPt(0);
    expect(document.getElementById('ctrlpointgrip_1c1')?.getAttribute('display')).toBe('block');
    getPath().selectPt(3);
    expect(document.getElementById('ctrlpointgrip_1c1')?.getAttribute('display')).toBe('none');
  });

  test('zoom reveals overlapping anchors, selected handles follow, and double-click still works after reload', () => {
    const elem = addPath('M1 2L4 2L7 4L10 4' + distant);

    actions.toEditMode(elem);
    expect(grip(1)).toBeUndefined();
    getPath().selectPt(1);
    grip(1)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(getPath().nodePoints[1].controlPoints).toHaveLength(2);

    const workarea = jest.requireMock('@core/app/svgedit/workarea');

    try {
      workarea.zoomRatio = 5;
      edit.path.init({ getCurrentZoom: () => 5 });
      getPath().update();
      expect(grip(1)?.getAttribute('cx')).toBe('20');
      expect(grip(3)?.getAttribute('cx')).toBe('50');

      const handle = getPath().nodePoints[1].controlPoints[0];

      expect(handle.elem?.getAttribute('cx')).toBe(String(handle.x * 5));
      getPath().addPtsToSelection([0, 2, 3]);
      expect(getPath().selected_pts).toEqual([1, 0, 2, 3]);
      expect(handle.elem?.getAttribute('display')).toBe('none');
      getPath().clearSelection();
      expect(getPath().nodePoints.some((point) => point.isSelected)).toBe(false);
      expect(grip(1)?.getAttribute('fill')).toBe('#ffffff');

      const [cmd] = mockAddHistory.mock.calls[0];

      cmd.unapply(handler);
      expect(getPath().nodePoints[1].controlPoints).toHaveLength(0);
      expect(grip(1)?.getAttribute('cx')).toBe('20');
      cmd.apply(handler);
      expect(getPath().nodePoints[1].controlPoints).toHaveLength(2);
      expect(document.querySelectorAll('#pathpointgrip_1')).toHaveLength(1);
    } finally {
      workarea.zoomRatio = 1;
      edit.path.init({ getCurrentZoom: () => 1 });
    }
  });

  test('batches connected nodes into one live write without rounding, losing handles, or opening the contour', () => {
    const source = 'M1 2C3 4 5 6 7 8Q15 10 20 5A8 4 5 1 0 1 2ZM25.123456789 0L60 0' + distant;
    const elem = addPath(source);

    actions.toEditMode(elem);

    const path = getPath();
    const writes = jest.spyOn(elem, 'setAttribute');

    path.addPtsToSelection([0, 1]);
    path.movePts(0.125, 1.5);
    path.endChanges('Move anchors');
    expect(writes.mock.calls.filter(([name]) => name === 'd')).toHaveLength(1);

    const moved = elem.getAttribute('d')!;
    const commands = new SVGPathData(moved).commands;

    expect(commands[0]).toMatchObject({ x: 1.125, y: 3.5 });
    expect(commands[1]).toMatchObject({ x: 7.125, x1: 3.125, x2: 5.125, y: 9.5, y1: 5.5, y2: 7.5 });
    expect(commands[2]).toMatchObject({ x: 20, x1: 15.125, y: 5, y1: 11.5 });
    expect(commands[3]).toMatchObject({ lArcFlag: 1, rX: 8, rY: 4, sweepFlag: 0, x: 1.125, xRot: 5, y: 3.5 });
    expect(commands[4].type).toBe(SVGPathData.CLOSE_PATH);
    expect(commands[5]).toMatchObject({ x: 25.123456789 });

    const [cmd] = mockAddHistory.mock.calls[0];

    cmd.unapply(handler);
    expect(elem.getAttribute('d')).toBe(source);
    cmd.apply(handler);
    expect(elem.getAttribute('d')).toBe(moved);
    expect(getPath().nodePoints[0].prevSeg?.item.x).toBe(1.125);
  });
});

test('a double-click edits only the current grip once after a reload or re-entry', () => {
  const elem = addPath('M0 0L20 20L40 0');

  actions.toEditMode(elem);

  const previous = document.getElementById('pathpointgrip_1')!;

  actions.clear();
  actions.toEditMode(elem);
  getPath().init().show(true).update();
  previous.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  expect(mockAddHistory).not.toHaveBeenCalled();
  document.getElementById('pathpointgrip_1')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
  expect(getPath().nodePoints[1].controlPoints).toHaveLength(2);
});

test.each([40, 60])('Done on a rotated compound path writes d at most once (new width %i)', (width) => {
  const d = 'M0 0C10.1234567 0 20 0 20 10Q20 20 0 20A10 10 15 1 1 0 0Z'.repeat(64) + 'M20 20L40 40';
  const elem = addPath(d);
  const original = 'rotate(90 20 20)';
  const matrix = new DOMMatrix([0, 1, -1, 0, 40, 0]);
  const originalMath = edit.math;
  const originalUtilities = edit.utilities;
  const setRotate = jest.fn((angle, x, y) => elem.setAttribute('transform', `rotate(${angle} ${x} ${y})`));
  const list = jest.spyOn(edit.transformlist, 'getTransformList').mockReturnValue({
    getItem: () => ({ matrix, type: 4 }),
    numberOfItems: 1,
    replaceItem: jest.fn(),
  });

  edit.path.init({ getCurrentZoom: () => 1, getSVGRoot: () => ({ createSVGTransform: () => ({ setRotate }) }) });
  edit.math = {
    getMatrix: () => Object.assign(matrix, { inverse: () => new DOMMatrix([0, -1, 1, 0, 0, 40]) }),
    transformPoint: (x: number, y: number) => ({ x: 40 - y, y: x }),
  };
  edit.utilities = {
    ...originalUtilities,
    getBBox: () => ({ height: 40, width, x: 0, y: 0 }),
    getRotationAngle: () => 90,
  };

  try {
    elem.setAttribute('transform', original);
    actions.toEditMode(elem);
    getPath().selectPt(getPath().nodePoints.length - 1);
    actions.moveNode('x', width);

    const edited = elem.getAttribute('d');
    const writes = jest.spyOn(elem, 'setAttribute');

    actions.clear();
    expect(writes.mock.calls.filter(([name]) => name === 'd')).toHaveLength(width === 40 ? 0 : 1);

    if (width === 40) {
      expect(elem.getAttribute('d')).toBe(edited);
      expect(setRotate).not.toHaveBeenCalled();
    } else {
      expect(setRotate).toHaveBeenCalledWith(90, 20, 30);

      const commands = new SVGPathData(elem.getAttribute('d')!).commands;

      expect(commands).toHaveLength(64 * 5 + 2);
      expect(commands[1]).toMatchObject({ x: 10, x1: expect.closeTo(0.1234567, 9), x2: 10, y: 20, y1: 10, y2: 10 });
      expect(commands[2]).toMatchObject({ x: -10, x1: 10, y: 30, y1: 30 });
      expect(commands[3]).toMatchObject({ lArcFlag: 1, rX: 10, rY: 10, sweepFlag: 1, x: -10, xRot: 15, y: 10 });
      expect(commands[4].type).toBe(SVGPathData.CLOSE_PATH);
      expect(commands.at(-1)).toMatchObject({ x: 50, y: 50 });
    }

    expect(mockAddHistory).toHaveBeenCalledTimes(1);

    const [command] = mockAddHistory.mock.calls[0];

    command.unapply(handler);
    expect(elem.getAttribute('d')).toBe(d);
    expect(elem.getAttribute('transform')).toBe(original);
    command.apply(handler);
    expect(elem.getAttribute('d')).toBe(edited);
    expect(elem.getAttribute('transform')).toBe(original);
  } finally {
    edit.path.init({ getCurrentZoom: () => 1 });
    edit.math = originalMath;
    edit.utilities = originalUtilities;
    list.mockRestore();
  }
});

test('undoing creation exits node editing without selecting the removed path or reviving its grips on redo', () => {
  const elem = addPath('M0 0H20V20Z');
  const insert = new InsertElementCommand(elem);

  actions.toEditMode(elem);
  expect(getPath().nodePoints).toHaveLength(3);
  insert.unapply(handler);
  expect(getMouseMode()).toBe('select');
  expect(getPath()).toBeNull();
  expect(mockSelectOnly).not.toHaveBeenCalled();
  expect(document.querySelector('[id^="pathpointgrip_"][display="block"]')).toBeNull();
  insert.apply(handler);
  expect(elem.isConnected).toBe(true);
  expect(elem.getAttribute('cursor')).not.toBe('copy');
  expect(getPath()).toBeNull();
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('clearing after a tool change releases the old path even if the new scene reuses its id', () => {
  const elem = addPath('M0 0L20 0L20 20');

  actions.toEditMode(elem);
  getPath().addPtsToSelection(1);
  setMouseMode('select');
  elem.remove();

  const replacement = addPath('M0 0L5 5');

  actions.clear();
  expect(getPath()).toBeNull();
  expect(mockSelectOnly).not.toHaveBeenCalled();
  expect(replacement.getAttribute('d')).toBe('M0 0L5 5');
});

test.each(['clear', 'finishPath'] as const)('%s cannot remove or commit a replacement path with the same id', (fn) => {
  setMouseMode('path');
  drawPoint(10, 10);
  drawPoint(40, 20);
  getLayer().replaceChildren();

  const replacement = addPath('M0 0L5 5', 'id1');
  const original = replacement.outerHTML;

  actions[fn]();
  expect(replacement.isConnected).toBe(true);
  expect(replacement.outerHTML).toBe(original);
  expect(actions.hasDrawingPath()).toBe(false);
  expect(mockAddHistory).not.toHaveBeenCalled();
  expect(mockUnregister).toHaveBeenCalledTimes(1);
});

test.each([false, true])('finish a lone point without leaving grips (continuous drawing %s)', (continuous) => {
  useGlobalPreferenceStore.setState({ continuous_drawing: continuous });
  setMouseMode('path');
  drawPoint(10, 10);
  actions.finishPath(false);
  expect(getLayer().children).toHaveLength(0);
  expect(document.getElementById('drawingPoint_0')).toBeNull();
  expect(mockAddHistory).not.toHaveBeenCalled();
  expect(actions.hasDrawingPath()).toBe(false);
  expect(mockUnregister).toHaveBeenCalledTimes(1);
});

test('finish the current path after another id allocation and re-enter editing with one history step', () => {
  setMouseMode('path');
  drawPoint(10, 10);
  drawPoint(40, 20);

  const drawn = getLayer().querySelector('path')!;
  const other = addPath('M0 0L5 5', canvas.getNextId());

  actions.finishPath();
  expect(getMouseMode()).toBe('pathedit');
  expect(getPath().elem).toBe(drawn);
  expect(other.getAttribute('style')).toBeNull();
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
  expect(mockAddHistory.mock.calls[0][0].elem).toBe(drawn);
  actions.clear();
  expect(getMouseMode()).toBe('select');
  expect(mockSelectOnly).toHaveBeenCalledWith([drawn], true);
  expect(mockUnregister).toHaveBeenCalledTimes(1);
});

test('disconnecting a treated closed path preserves a rotated arc after segment indices shift', () => {
  const elem = addPath('M0 0A20 30 15 0 1 40 0L40 30L0 30Z');

  actions.toEditMode(elem);
  getPath().addPtsToSelection(3);
  actions.setVertexCorners(elem, [3], { size: 2 });

  const before = elem.outerHTML;

  getPath().clearSelection();
  getPath().addPtsToSelection(2);
  actions.disconnectNode();
  expect(readCorners(elem)?.source).toMatch(/A\s*20 30 15 0 1 40 0/);
  expect(getPath().nodePoints).toHaveLength(5);
  expect(mockAddHistory).toHaveBeenCalledTimes(2);

  const [cmd] = mockAddHistory.mock.calls[1];
  const after = elem.outerHTML;

  cmd.unapply(handler);
  expect(elem.outerHTML).toBe(before);
  expect(getPath().nodePoints).toHaveLength(4);
  cmd.apply(handler);
  expect(elem.outerHTML).toBe(after);
  expect(getPath().nodePoints).toHaveLength(5);
});

test.each([
  [0, 1],
  [1, 0],
])('straighten only the cubic between nodes %i and %i, including undo and redo', (a, b) => {
  const elem = addPath('M0 100C70 0 130 0 200 100C270 200 330.123456 200 400 100');

  elem.setAttribute('data-nodeTypes', '{"0":0,"1":2,"2":0}');
  actions.toEditMode(elem);

  const path = getPath();
  const before = elem.outerHTML;

  path.addPtsToSelection([a, b]);
  expect(selectedDistanceMm(path)).toBe(20);
  expect(path.nodePoints[1].linkType).toBe(2);

  const adjacent = path.segs[2].item._asPathString();
  const segment = selectedCubic(path)!;

  expect(segment).toBe(path.segs[1]);
  actions.straightenSegment(segment);
  expect(path.segs.map(({ type }) => type)).toEqual([2, 4, 6]);
  expect(path.selected_pts).toEqual([a, b]);
  expect(path.nodePoints.map(({ x, y }) => [x, y])).toEqual([
    [0, 100],
    [200, 100],
    [400, 100],
  ]);
  expect(path.segs[2].item._asPathString()).toBe(adjacent);
  expect(path.nodePoints[1].controlPoints).toHaveLength(1);
  expect(path.nodePoints[1].linkType).toBe(0);
  expect(selectedCubic(path)).toBeNull();
  actions.straightenSegment(segment);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);

  const after = elem.outerHTML;
  const [command] = mockAddHistory.mock.calls[0];

  command.unapply(handler);
  expect(elem.outerHTML).toBe(before);
  expect(path.nodePoints[1].controlPoints).toHaveLength(2);
  expect(path.nodePoints[1].linkType).toBe(2);
  command.apply(handler);
  expect(elem.outerHTML).toBe(after);
  expect(path.segs[2].item._asPathString()).toBe(adjacent);
});

test('straightens an explicit closing cubic in a later contour without changing the first edge', () => {
  const elem = addPath('M1 1L2 2L3 1Z M0 0C10 2 25 5 30 10L30 30C20 20 5 10 0 0Z');

  actions.toEditMode(elem);

  const path = getPath();

  path.addPtsToSelection([3, 5]);

  const segment = selectedCubic(path)!;

  expect(segment).toBe(path.segs.at(-2));
  actions.straightenSegment(segment);
  expect(path.segs.slice(-5).map(({ type }) => type)).toEqual([2, 6, 4, 4, 1]);
  expect(path.nodePoints).toHaveLength(6);
  expect(path.nodePoints[3].prevSeg?.type).toBe(4);
  expect(path.nodePoints[3].nextSeg?.type).toBe(6);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
});

test.each([
  'M0 0C10 2 20 2 30 0C20 3 10 3 0 0Z',
  'M0 0C10 2 20 2 30 0Z',
  'M0 0A10 10 0 0 1 20 0',
  'M0 0Q10 2 20 0',
  'M0 0L20 0',
  'M0 0C10 2 20 2 0 0',
])('no single-segment action for an ambiguous or unsupported pair in %s', (d) => {
  const elem = addPath(d);

  actions.toEditMode(elem);
  getPath().addPtsToSelection([0, 1]);
  expect(selectedCubic(getPath())).toBeNull();
  actions.straightenSegment(getPath().segs[1]);
  expect(elem.getAttribute('d')).toBe(d);
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('rejects an old target, a nonadjacent pair, a treated path and an externally changed path', () => {
  const elem = addPath('M0 0C20 2 40 2 60 0C80 2 110 2 120 0');

  actions.toEditMode(elem);

  const path = getPath();

  path.addPtsToSelection([0, 1]);

  const old = selectedCubic(path)!;

  path.clearSelection();
  path.addPtsToSelection([0, 2]);
  expect(selectedCubic(path)).toBeNull();
  expect(selectedDistanceMm(path)).toBe(12);
  path.clearSelection();
  path.addPtsToSelection([1, 2]);
  actions.straightenSegment(old);
  elem.setAttribute('data-vertex-corners', '{}');
  expect(selectedCubic(path)).toBeNull();
  elem.removeAttribute('data-vertex-corners');

  const current = selectedCubic(path)!;

  elem.setAttribute('d', 'M0 0L1 2');
  actions.straightenSegment(current);
  expect(elem.getAttribute('d')).toBe('M0 0L1 2');
  elem.remove();
  expect(selectedDistanceMm(path)).toBeNull();
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('Sharp on the second contour affects only the segments adjacent to the selected node', () => {
  const elem = addPath('M0 0Q10 2 20 0L20 20Z M40 0Q50 4 60 0L60 20Z');

  actions.toEditMode(elem);
  getPath().addPtsToSelection(4);
  actions.setSharp();
  expect(getPath().segs[1].type).toBe(8);
  expect(getPath().segs[6].type).toBe(4);
  expect(getPath().selected_pts).toEqual([4]);
});

// Mirror setSvgContent's detached swap and its unpublished rollback, with the real history commands.
const swapLayer = () => {
  const previous = getLayer();
  const replacement = previous.cloneNode(false) as SVGGElement;
  const batch = new BatchCommand('Set Svg Content');

  batch.addSubCommand(new RemoveElementCommand(previous, previous.nextSibling, previous.parentNode!));
  previous.replaceWith(replacement);
  addPath('M0 0L5 5', previous.firstElementChild!.id);
  batch.addSubCommand(new InsertElementCommand(replacement));
  edit.path.clearData();
  batch.onAfter = () => edit.path.clearData();

  return batch;
};

test.each(['path', 'pathedit'] as const)('a failed file swap preserves %s until a replacement is published', (mode) => {
  const history = new UndoManager();

  if (mode === 'path') {
    setMouseMode('path');
    drawPoint(10, 10);
    drawPoint(40, 10);
  } else {
    actions.toEditMode(addPath('M0 0H20V20Z'));
    getPath().addPtsToSelection(1);
  }

  // An unpublished BVG/BEAM swap may roll back without going through the history handler.
  swapLayer().unapply();
  expect(getMouseMode()).toBe(mode);
  expect(actions.hasDrawingPath()).toBe(mode === 'path');
  expect(history.getRevision()).toBe(0);

  if (mode === 'pathedit') expect(getPath().selected_pts).toEqual([1]);

  const open = swapLayer();
  const original = getLayer().innerHTML;

  history.addCommandToHistory(open);
  expect(getLayer().innerHTML).toBe(original);
  expect(actions.hasDrawingPath()).toBe(false);
  expect(getPath()).toBeNull();
  expect(getMouseMode()).not.toBe('pathedit');
  expect(mockSelectOnly).not.toHaveBeenCalled();
  expect(mockAddHistory).not.toHaveBeenCalled();
  expect(document.querySelector('#pathpointgrip_container [display="block"]')).toBeNull();
});

test('undo, redo and a second Open release the old edit even when each file reuses the path id', () => {
  const history = new UndoManager();
  const first = addPath('M0 0L20 0L20 20Z');

  history.setHandler(handler);
  actions.toEditMode(first);
  history.addCommandToHistory(swapLayer());

  const second = getLayer().firstElementChild!;

  actions.toEditMode(second);
  expect(getPath().elem).toBe(second);
  expect(history.undo()).toBe(true);
  expect(getPath()).toBeNull();
  expect(getLayer().firstElementChild).toBe(first);
  actions.toEditMode(first);
  expect(getPath().elem).toBe(first);
  expect(history.redo()).toBe(true);
  expect(getPath()).toBeNull();
  expect(getLayer().firstElementChild).toBe(second);
  actions.toEditMode(second);
  history.addCommandToHistory(swapLayer());
  expect(getPath()).toBeNull();
  expect(getLayer().firstElementChild).not.toBe(second);
  expect(getMouseMode()).toBe('select');
  expect(mockSelectOnly).not.toHaveBeenCalled();
  expect(history.getUndoStackSize()).toBe(2);
});

test('closing a continuous pen path does not hand a committed element to the canvas for a second insertion', () => {
  useGlobalPreferenceStore.setState({ continuous_drawing: true });
  setMouseMode('path');
  drawPoint(10, 10);
  drawPoint(40, 10);
  drawPoint(40, 30);
  actions.mouseDown(new MouseEvent('mousedown'), getLayer(), 10, 10);

  const result = actions.mouseUp(new MouseEvent('mouseup'));

  expect(result?.element).toBeFalsy();
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
  expect(getLayer().querySelector('path')?.getAttribute('d')).toMatch(/z$/i);
  expect(getMouseMode()).toBe('path');
  drawPoint(30, 40);
  actions.finishPath(false);
  expect(getLayer().children).toHaveLength(1);
});

test('connecting the second contour keeps the first contour in place and selects the new closing node', () => {
  const elem = addPath('M0 0H20V20Z M40 0L50 0L50 10');

  actions.toEditMode(elem);
  getPath().addPtsToSelection([3, 5]);
  actions.connectNodes();
  expect(getPath().nodePoints.map(({ x, y }) => [x, y])).toEqual([
    [0, 0],
    [20, 0],
    [20, 20],
    [40, 0],
    [50, 0],
    [50, 10],
  ]);
  expect(getPath().selected_pts).toEqual([3]);
  expect(getPath().nodePoints[3].prevSeg?.item).toMatchObject({ x: 40, y: 0 });
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
});

test('opening and closing a contour addresses the selected grip, including the closing edge', () => {
  const elem = addPath('M0 0H20V20Z M40 0L50 0L50 10');

  actions.toEditMode(elem);
  getPath().addPtsToSelection([4]);
  actions.opencloseSubPath();
  expect(getPath().nodePoints[3].prevSeg?.item).toMatchObject({ x: 40, y: 0 });
  actions.opencloseSubPath();
  expect(getPath().nodePoints[3].prevSeg).toBeFalsy();
  expect(getPath().nodePoints[0].prevSeg?.item).toMatchObject({ x: 0, y: 0 });
  expect(mockAddHistory).toHaveBeenCalledTimes(2);
});

test('redo of deleting a subpath keeps the next quadratic handle on its original endpoint', () => {
  const elem = addPath('M0 0L60 0M120 0Q180 50 240 0');

  actions.toEditMode(elem);
  getPath().selectPt(1);
  actions.setRound();
  expect(getPath().segs[3].controlPoints[0].nodePoint?.index).toBe(2);
  getPath().onDelete({ renderText: jest.fn() }, { detachText: jest.fn() });

  const [command] = mockAddHistory.mock.calls[1];

  command.unapply(handler);
  expect(getPath().segs[3].controlPoints[0].nodePoint?.index).toBe(2);
  command.apply(handler);
  expect(getPath().segs[1].controlPoints[0].nodePoint?.index).toBe(0);
});

test('undo of deleting all path nodes restores its original position among group members', () => {
  const elem = addPath('M0 0L20 0');
  const sibling = addPath('M0 0L0 40', 'sibling');

  actions.toEditMode(elem);
  getPath().addPtsToSelection([0, 1]);
  getPath().onDelete({ renderText: jest.fn() }, { detachText: jest.fn() });
  expect(elem.isConnected).toBe(false);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);

  const [batch] = mockAddHistory.mock.calls[0];

  batch.unapply(handler);
  expect(elem.nextSibling).toBe(sibling);
  expect(elem.getAttribute('d')).toBe('M0 0L20 0');
  batch.apply(handler);
  expect(elem.isConnected).toBe(false);
});

test('a translated grip stays over its vertex when the last corner is removed, undone and redone', () => {
  const elem = addPath('M0 0L40 0L40 20');
  const offset = { e: 100, inverse: () => ({ e: -100 }) };

  edit.math = {
    getMatrix: () => offset,
    transformPoint: (x: number, y: number, matrix: { e: number }) => ({ x: x + matrix.e, y }),
  };
  elem.setAttribute('transform', 'translate(100 0)');
  actions.toEditMode(elem);
  getPath().addPtsToSelection(1);
  actions.setVertexCorners(elem, [1], { size: 3 });

  const gripX = () => getPath().nodePoints[1].elem?.getAttribute('cx');

  expect(gripX()).toBe('140');
  actions.setVertexCorners(elem, [1], { size: 0 });
  expect(gripX()).toBe('140');

  const [cmd] = mockAddHistory.mock.calls[1];

  cmd.unapply(handler);
  expect(gripX()).toBe('140');
  cmd.apply(handler);
  expect(gripX()).toBe('140');
  actions.clear();
  expect(elem.getAttribute('transform')).toBe('translate(100 0)');
});

test('re-entering through the text path group restores the group once and leaves edit mode', () => {
  useGlobalPreferenceStore.setState({ continuous_drawing: true });

  const path = addPath('M0 0L30 30');
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  group.setAttribute('data-textpath-g', 'true');
  getLayer().append(group);
  group.append(path);
  actions.toEditMode(path);
  actions.toEditMode(path);
  actions.clear();
  expect(getMouseMode()).toBe('select');
  expect(getPath()).toBeNull();
  expect(mockSelectOnly).toHaveBeenCalledTimes(1);
  expect(mockSelectOnly).toHaveBeenCalledWith([group], true);
});

describe('Pen endpoint gestures', () => {
  const translation = (e: number): DOMMatrix =>
    ({
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      e,
      f: 0,
      inverse: () => translation(-e),
      multiply: (m: DOMMatrix) => translation(e + m.e),
      transformPoint: ({ x, y }: { x: number; y: number }) => ({ x: x + e, y }),
    }) as DOMMatrix;

  test.each([
    [10, 100, 'M140 10L100 10L10 10L50 10'],
    [10, 140, 'M100 10L140 10L10 10L50 10'],
    [50, 100, 'M10 10L50 10L100 10L140 10'],
    [50, 140, 'M10 10L50 10L140 10L100 10'],
  ] as const)('joins %i to %i in one undoable step', (start, end, expected) => {
    const first = addPath('M10 10H50', 'first');
    const second = addPath('M100 10H140', 'second');
    const other = addPath('M210 20H230', 'other');

    first.setAttribute('stroke', 'red');

    const original = getLayer().innerHTML;

    setMouseMode('path');
    drawPoint(start, 10);
    drawPoint(end, 10);

    expect(getLayer().children).toHaveLength(2);
    expect(first.getAttribute('d')).toBe(expected);
    expect(first.getAttribute('stroke')).toBe('red');
    expect(getPath().elem).toBe(first);
    expect(mockAddHistory).toHaveBeenCalledTimes(1);

    const [join] = mockAddHistory.mock.calls[0];

    join.unapply(handler);
    expect(first.getAttribute('d')).toBe('M10 10H50');
    expect(getLayer().innerHTML).toBe(original);
    expect(first.nextSibling).toBe(second);
    expect(second.nextSibling).toBe(other);
    join.apply(handler);
    expect(second.isConnected).toBe(false);
    expect(first.getAttribute('d')).toBe(expected);
  });

  test('keeps a fractional pen anchor at its displayed position on finish and redo', () => {
    setMouseMode('path');
    drawPoint(10.25, 10.75);
    drawPoint(40.125, 30.25);
    actions.finishPath();
    expect([getPath().nodePoints[1].x, getPath().nodePoints[1].y]).toEqual([40.125, 30.25]);

    const [cmd] = mockAddHistory.mock.calls[0];

    cmd.unapply(handler);
    cmd.apply(handler);
    expect(getLayer().querySelector('path')!.getAttribute('d')).toContain('40.125');
  });

  test('keeps a Shift-constrained anchor on its snapped axis when dragging a handle', () => {
    const previous = edit.math;

    edit.math = { snapToAngle: () => ({ x: 50, y: 10 }) };
    try {
      setMouseMode('path');
      drawPoint(10, 10);
      actions.mouseDown(new MouseEvent('mousedown', { shiftKey: true }), getLayer(), 50, 14);
      actions.mouseMove(55, 25);
      actions.mouseUp(new MouseEvent('mouseup'));
      actions.finishPath();

      const { x, x2, y, y2 } = getPath().segs[1].item;

      expect([x, y, x2, y2]).toEqual([50, 10, 45, -5]);
    } finally {
      edit.math = previous;
    }
  });

  test('preserves a dragged handle when the next anchor is tapped without a hover event', () => {
    setMouseMode('path');
    actions.mouseDown(new MouseEvent('mousedown'), getLayer(), 10, 10);
    actions.mouseMove(20, 30);
    actions.mouseUp(new MouseEvent('mouseup'));
    drawPoint(50, 10);
    actions.finishPath();

    const { x1, x2, y1, y2 } = getPath().segs[1].item;

    expect([x1, y1, x2, y2]).toEqual([20, 30, 50, 10]);
  });

  test('extends from node editing, preserving a curve and adding the dragged handle', () => {
    const line = addPath('M10 10C20 30 40 30 50 10');

    actions.toEditMode(line);
    getPath().addPtsToSelection(0);
    expect(actions.canExtend()).toBe(true);
    actions.extendPath();
    expect(getMouseMode()).toBe('path');
    actions.mouseDown(new MouseEvent('mousedown'), getLayer(), 10, 50);
    actions.mouseMove(20, 50);
    actions.mouseUp(new MouseEvent('mouseup'));
    actions.finishPath();
    expect(line.getAttribute('d')).toBe('M10 50C0 50 10 10 10 10C20 30 40 30 50 10');
    expect(getLayer().children).toHaveLength(1);
    expect(mockAddHistory).toHaveBeenCalledTimes(1);
  });

  test('does not commit an empty continuation', () => {
    const line = addPath('M10 10L50 10');
    const markup = line.outerHTML;

    setMouseMode('path');
    drawPoint(50, 10);
    actions.finishPath();
    expect(mockAddHistory).not.toHaveBeenCalled();
    expect(getLayer().innerHTML).toBe(markup);
  });

  test('joins coincident ends once and retains the rest of a compound path', () => {
    const line = addPath('M50 10H100 M0 50H30V80Z');

    addPath('M10 10H50', 'second');
    setMouseMode('path');
    drawPoint(50, 10);
    drawPoint(50, 10);
    expect(line.isConnected).toBe(false);
    expect(getPath().elem.getAttribute('d')).toBe('M10 10L50 10L100 10M0 50L30 50L30 80L0 50z');
  });

  test('can start in blank space and draw into an existing path', () => {
    const line = addPath('M50 10H100');

    setMouseMode('path');
    drawPoint(10, 10);
    drawPoint(30, 40);
    drawPoint(50, 10);
    expect(line.getAttribute('d')).toBe('M10 10L30 40L50 10L100 10');
    expect(getLayer().children).toHaveLength(1);
  });

  test('closes the active contour through a new point', () => {
    const line = addPath('M10 10H50');

    setMouseMode('path');
    drawPoint(50, 10);
    drawPoint(30, 60);
    drawPoint(10, 10);
    expect(line.getAttribute('d')).toBe('M10 10L50 10L30 60L10 10z');
    expect(getPath().nodePoints).toHaveLength(3);
  });

  test('keeps both dragged bridge handles and reverses the second curve and arc', () => {
    const line = addPath('M10 10H50');

    addPath('M100 10A20 20 10 0 1 140 10C160 30 180 30 200 10', 'second');
    setMouseMode('path');
    drawPoint(50, 10);
    actions.mouseDown(new MouseEvent('mousedown'), getLayer(), 80, 50);
    actions.mouseMove(100, 50);
    actions.mouseUp(new MouseEvent('mouseup'));
    drawPoint(200, 10);
    expect(line.getAttribute('d')).toBe(
      'M10 10L50 10C50 10 60 50 80 50C100 50 200 10 200 10C180 30 160 30 140 10A20 20 10 0 0 100 10',
    );
  });

  test('keeps editable corners and control metadata on surviving anchors', () => {
    const line = addPath('M10 10H50V60');
    const other = addPath('M150 10Q180 30 200 10', 'second');

    writeCorners(line, { corners: { 1: { size: 5, style: 'round' } }, source: line.getAttribute('d')!, version: 1 });
    other.setAttribute('data-nodeTypes', '{"1":1}');
    other.setAttribute('data-segInfo', '{"1":1}');

    const before = getLayer().innerHTML;

    setMouseMode('path');
    drawPoint(10, 10);
    drawPoint(150, 10);
    expect(readCorners(line)).toMatchObject({
      corners: { 3: { size: 5, style: 'round' } },
      source: 'M200 10Q180 30 150 10L10 10L50 10L50 60',
    });
    expect(line.getAttribute('data-nodeTypes')).toBe('{"0":1}');
    expect(line.hasAttribute('data-segInfo')).toBe(false);
    mockAddHistory.mock.calls[0][0].unapply(handler);
    expect(getLayer().innerHTML).toBe(before);
  });

  test('maps transformed artwork into the survivor’s local coordinates, keeping its transform', () => {
    const line = addPath('M10 10H50');
    const other = addPath('M20 10H60', 'second');
    const mockMatrix = jest
      .spyOn(curveModel, 'matrixToCanvas')
      .mockImplementation((elem) => translation(elem === line ? 100 : 200));

    line.setAttribute('transform', 'translate(100 0)');
    other.setAttribute('transform', 'translate(200 0)');

    try {
      useGlobalPreferenceStore.setState({ continuous_drawing: true });
      setMouseMode('path');
      drawPoint(150, 10);
      drawPoint(170, 60);
      drawPoint(220, 10);
      expect(line.getAttribute('d')).toBe('M10 10L50 10L70 60L120 10L160 10');
      expect(line.getAttribute('transform')).toBe('translate(100 0)');
      expect(getMouseMode()).toBe('path');
    } finally {
      mockMatrix.mockRestore();
    }
  });

  test('uses fixed screen-space targets and distinct extend, close and join badges', () => {
    const line = addPath('M10 10H50');

    addPath('M100 10H140', 'second');
    setMouseMode('path');

    const icon = () => document.querySelector('#pen-endpoint-target path')?.getAttribute('d');

    expect(findPenTarget(55, 10, 2, null, null)).toBeNull();
    expect(findPenTarget(53, 10, 2, null, null)?.element).toBe(line);

    const plus = icon();

    drawPoint(50, 10);
    actions.penTarget(10, 10);

    const loop = icon();

    actions.penTarget(100, 10);
    expect(new Set([plus, loop, icon()])).toHaveProperty('size', 3);
    expect(document.getElementById('pen-endpoint-target')).toHaveAttribute('pointer-events', 'none');
    actions.clear();
    drawPoint(50, 70);
    drawPoint(110, 110);
    actions.penTarget(50, 70);
    expect(icon()).toBe(loop);
  });

  test('document undo and redo operate on draft anchors until Enter commits the gesture', () => {
    const first = addPath('M0 0H30', 'first');
    const documentUndo = jest.spyOn(undoManager, 'undo');
    const documentRedo = jest.spyOn(undoManager, 'redo');

    setMouseMode('path');
    drawPoint(100, 100);
    drawPoint(130, 120);
    actions.mouseDown(new MouseEvent('mousedown'), getLayer(), 160, 130);
    actions.mouseMove(185, 135);
    actions.mouseUp(new MouseEvent('mouseup'));

    const draft = getLayer().lastElementChild!;
    const drawn = draft.getAttribute('d');

    undo();
    expect(draft.getAttribute('d')).toBe('M 100 100 L 130 120');
    expect(document.getElementById('drawingPoint_2')).toBeNull();
    expect(usePenHistory.getState().draft).toMatchObject({ canRedo: true, canUndo: true });
    redo();
    expect(draft.getAttribute('d')).toBe(drawn);
    expect(document.getElementById('drawingPoint_2')).not.toBeNull();
    mockShortcuts.Backspace();
    drawPoint(160, 160);
    expect(usePenHistory.getState().draft?.canRedo).toBe(false);
    redo();
    expect(draft.getAttribute('d')).toMatch(/L 160 160$/);
    expect(documentUndo).not.toHaveBeenCalled();
    expect(documentRedo).not.toHaveBeenCalled();
    expect(first.getAttribute('d')).toBe('M0 0H30');
    expect(mockAddHistory).not.toHaveBeenCalled();
    mockShortcuts.Enter();
    expect(usePenHistory.getState().draft).toBeNull();
    expect(mockUnregisterDelete).toHaveBeenCalledTimes(1);
    expect(mockAddHistory).toHaveBeenCalledTimes(1);
    documentUndo.mockRestore();
    documentRedo.mockRestore();
  });

  test('undo can remove the initial draft point and redo can bring it back', () => {
    setMouseMode('path');
    drawPoint(10, 10);
    undo();
    undo();
    expect(usePenHistory.getState().draft).toMatchObject({ canRedo: true, canUndo: false });
    expect(document.getElementById('drawingPoint_0')).toBeNull();
    redo();
    drawPoint(30, 50);
    undo();
    undo();
    drawPoint(80, 80);
    drawPoint(120, 120);
    actions.finishPath();
    expect(getLayer().children).toHaveLength(1);
    expect(getPath().elem.getAttribute('d')).toBe('M 80 80 L 120 120');
  });

  test('resumed-path undo stops before the original endpoint', () => {
    const original = addPath('M10 10H50');

    setMouseMode('path');
    drawPoint(50, 10);
    drawPoint(100, 50);
    undo();
    undo();
    expect(original.getAttribute('d')).toBe('M10 10H50');
    expect(usePenHistory.getState().draft).toMatchObject({ canRedo: true, canUndo: false });
    redo();
    actions.finishPath();
    expect(original.getAttribute('d')).toBe('M10 10L50 10L100 50');
    expect(mockAddHistory).toHaveBeenCalledTimes(1);
  });

  test('respects visibility overrides and skips clipped Pen targets', () => {
    const line = addPath('M10 10H50');

    setMouseMode('path');
    line.setAttribute('visibility', 'hidden');
    expect(actions.penTarget(50, 10)).toBeNull();
    line.style.visibility = 'visible';
    expect(actions.penTarget(50, 10)?.element).toBe(line);
    line.setAttribute('clip-path', 'url(#mask)');
    expect(actions.penTarget(50, 10)).toBeNull();
    line.removeAttribute('clip-path');
    line.style.clipPath = 'circle(5px)';
    expect(actions.penTarget(50, 10)).toBeNull();
  });

  test('updates cached Pen targets when an outline becomes fully transparent', () => {
    const line = addPath('M10 10H50');

    setMouseMode('path');
    expect(actions.penTarget(50, 10)?.element).toBe(line);
    line.setAttribute('opacity', '0');
    expect(actions.penTarget(50, 10)).toBeNull();
    line.style.opacity = '0.2';
    expect(actions.penTarget(50, 10)?.element).toBe(line);
    line.style.opacity = '0';
    expect(actions.penTarget(50, 10)).toBeNull();
  });

  test('extends a styled endpoint in local coordinates after cancelling viewport translation', () => {
    const line = addPath('M10 10H50');
    const parentMatrix = jest.spyOn(curveModel, 'matrixToCanvas').mockReturnValue(translation(0));

    line.style.transform = 'translateX(100px)';
    line.getScreenCTM = () => translation(130);
    getLayer().getScreenCTM = () => translation(30);
    try {
      setMouseMode('path');
      expect(actions.penTarget(50, 10)).toBeNull();
      expect(actions.penTarget(150, 10)?.element).toBe(line);
      drawPoint(150, 10);
      drawPoint(180, 60);
      actions.finishPath();
      expect(line.getAttribute('d')).toBe('M10 10L50 10L80 60');
      expect(line.style.transform).toBe('translateX(100px)');
    } finally {
      parentMatrix.mockRestore();
    }
  });

  test('freezes a fill-box percentage placement before extending and restores it on undo', () => {
    const line = addPath('M10 10H50');
    const parentMatrix = jest.spyOn(curveModel, 'matrixToCanvas').mockReturnValue(translation(0));

    line.style.transformBox = 'fill-box';
    line.style.transform = 'translateX(250%)';
    line.getScreenCTM = () => translation(130);
    getLayer().getScreenCTM = () => translation(30);

    try {
      setMouseMode('path');
      drawPoint(150, 10);
      drawPoint(180, 60);
      actions.finishPath();
      expect(line.getAttribute('d')).toBe('M10 10L50 10L80 60');
      expect(line.getAttribute('transform')).toBe('matrix(1 0 0 1 100 0)');
      expect(line.style.transformBox).toBe('');

      const [command] = mockAddHistory.mock.calls[0];

      command.unapply(handler);
      expect(line.style.transform).toBe('translateX(250%)');
      expect(line.style.transformBox).toBe('fill-box');
      command.apply(handler);
      expect(line.getAttribute('transform')).toBe('matrix(1 0 0 1 100 0)');
    } finally {
      parentMatrix.mockRestore();
    }
  });

  test('the Pen cannot extend a path protected by the editor lock class', () => {
    const locked = addPath('M10 10H50');

    locked.classList.add('lock');
    setMouseMode('path');
    expect(actions.penTarget(50, 10)).toBeNull();
    drawPoint(50, 10);
    drawPoint(100, 50);
    actions.finishPath();
    expect(locked.getAttribute('d')).toBe('M10 10H50');
  });

  test('rebuilds cached Pen targets after a path moves or is replaced on the same layer', () => {
    const path = addPath('M10 10H50');

    setMouseMode('path');
    expect(actions.penTarget(50, 10)?.element).toBe(path);
    path.setAttribute('d', 'M10 10H80');
    expect(actions.penTarget(50, 10)).toBeNull();
    expect(actions.penTarget(80, 10)?.element).toBe(path);

    const replacement = path.cloneNode(true);

    path.replaceWith(replacement);
    expect(actions.penTarget(80, 10)?.element).toBe(replacement);
  });

  test('only highlights eligible ends and removes the overlay on a tool switch', () => {
    addPath('M10 10H50V50Z', 'closed');
    addPath('M60 10H80', 'hidden').setAttribute('display', 'none');
    addPath('M90 10H110', 'locked').setAttribute('data-lock', 'true');
    addPath('M120 10H140', 'licensed').setAttribute('data-np', '1');

    const line = addPath('M150 10H180');

    setMouseMode('path');
    for (const x of [10, 60, 90, 120]) expect(actions.penTarget(x, 10)).toBeNull();
    expect(actions.penTarget(153, 10)?.element).toBe(line);
    expect(document.getElementById('pen-endpoint-target')).not.toBeNull();
    setMouseMode('select');
    expect(document.getElementById('pen-endpoint-target')).toBeNull();
  });
});

describe('straight node edits', () => {
  const arch = 'M800 1360V680H2200V1360';
  const select = (d: string, indices: number[]) => {
    const elem = addPath(d);

    assignAttributes(elem, { fill: 'none', stroke: 'black' });
    actions.toEditMode(elem);
    getPath().addPtsToSelection(indices);

    return getPath();
  };

  test.each([
    { d: 'M800 1360L800 680M2200 680L2200 1360', pair: [2, 1], types: [0, 2, 1, 0] },
    { d: 'M800 680L2200 680L2200 1360', pair: [0, 1], types: [2, 1, 0] },
    { d: 'M800 1360L800 680L2200 680', pair: [2, 3], types: [0, 2, 1] },
  ])('cuts $pair without reconnecting or orphaning nodes, including replay', ({ d, pair, types }) => {
    const path = select(arch, pair);
    const { elem } = path;

    assignAttributes(elem, { 'data-nodeTypes': '{"1":2,"2":1}', 'data-segInfo': '{"1":1}' });
    path.reloadGeometry();
    path.addPtsToSelection(pair);

    const before = elem.outerHTML;
    const cut = selectedCut(path)!;

    expect(elem.outerHTML).toBe(before);
    actions.cutSegment(cut);
    expect(getLayer().children).toHaveLength(1);
    expect(elem.getAttribute('d')).toBe(d);
    expect(path.nodePoints.map(({ linkType }) => linkType)).toEqual(types);
    expect(elem.getAttribute('data-segInfo')).toBe('{}');
    expect(path.selected_pts).toEqual([]);
    expect(mockAddHistory).toHaveBeenCalledTimes(1);

    const after = elem.outerHTML;
    const [command] = mockAddHistory.mock.calls[0];

    command.unapply(handler);
    expect(elem.outerHTML).toBe(before);
    expect(path.nodePoints).toHaveLength(4);
    command.apply(handler);
    expect(elem.outerHTML).toBe(after);
    expect(path.nodePoints.map(({ linkType }) => linkType)).toEqual(types);
  });

  test('rejects a position that collapses the last straight edge without an undo step', () => {
    const path = select('M500 700L1100 1100', [1]);
    const before = path.elem.getAttribute('d');

    actions.positionNode(selectedPosition(path)!, { x: 50, y: 70 });
    expect(path.elem.getAttribute('d')).toBe(before);
    expect(mockAddHistory).not.toHaveBeenCalled();
  });

  test('rejects an invisible color when confirming a cut', () => {
    const path = select(arch, [1, 2]);
    const cut = selectedCut(path)!;

    path.elem.setAttribute('stroke', 'rgba(0, 0, 0, 0)');
    expect(selectedCut(path)).toBeNull();
    actions.cutSegment(cut);
    expect(mockAddHistory).not.toHaveBeenCalled();
  });

  test('skips cuts of an outline with invisible zero-width stroke', () => {
    const path = select(arch, [1, 2]);
    const cut = selectedCut(path)!;

    path.elem.setAttribute('stroke-width', '0');
    actions.cutSegment(cut);
    expect(mockAddHistory).not.toHaveBeenCalled();
    expect(selectedCut(path)).toBeNull();
  });

  test('a middle cut survives leaving Edit Path and reading the serialized path into a fresh editor', () => {
    const path = select(arch, [1, 2]);

    expect(selectedDistanceMm(path)).toBe(140);
    actions.cutSegment(selectedCut(path)!);
    actions.toSelectMode();

    const xml = getLayer().innerHTML;

    getLayer().innerHTML = xml;
    actions.toEditMode(getLayer().firstElementChild!);

    const reopened = getPath();

    expect(reopened.elem).not.toBe(path.elem);
    expect(reopened.nodePoints[1].nextSeg).toBeUndefined();
    expect(reopened.nodePoints[2].prevSeg).toBeUndefined();
    reopened.addPtsToSelection(2);
    reopened.storeD();
    reopened.movePts(30, 20);
    reopened.endChanges('Move endpoint');
    expect(reopened.nodePoints.map(({ x, y }) => [x, y])).toEqual([
      [800, 1360],
      [800, 680],
      [2230, 700],
      [2200, 1360],
    ]);
  });

  test.each([
    ['M0 0L20 0', [0, 1]],
    ['M0 0L20 0L20 20Z', [0, 1]],
    ['M0 0L20 0L20 20L0 0', [0, 1]],
    ['M0 0L20 0M30 0L60 0', [1, 2]],
    ['M0 0L20 0M30 0L60 0', [0, 1]],
    ['M0 0L20 0C10 2 20 2 30 0', [0, 1]],
    ['M0 0L20 0L20 0', [1, 2]],
    ['M0 0L0 0L100 0', [1, 2]],
    ['M0 0L100 0L100 0', [0, 1]],
    ['M0 0L0 0L100 0L200 0', [1, 2]],
    ['M0 0L100 0L200 0L200 0', [1, 2]],
    [arch, [1, 3]],
  ] as const)('rejects unsupported cuts in %s', (d, indices) => {
    expect(selectedCut(select(d, [...indices]))).toBeNull();
    expect(mockAddHistory).not.toHaveBeenCalled();
  });

  test('accepts a continuous all-zero dash array when cutting an interior edge', () => {
    const path = select(arch, [1, 2]);

    path.elem.setAttribute('stroke-dasharray', '0 0');
    expect(selectedCut(path)).not.toBeNull();
    actions.cutSegment(selectedCut(path)!);
    expect(mockAddHistory).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['fill', 'blue'],
    ['stroke-dasharray', '8 4'],
    ['filter', 'url(#fx)'],
    ['clip-path', 'url(#mask)'],
    ['style', 'marker-mid: url(#arrow)'],
    ['data-tabs', '[]'],
    ['data-vertex-corners', '{}'],
    ['data-lock', 'true'],
    ['d', 'M0 0L20 0L40 0'],
  ])('rechecks %s before committing a preview', (name, value) => {
    const path = select(arch, [1, 2]);
    const cut = selectedCut(path)!;

    path.elem.setAttribute(name, value);
    expect(selectedCut(path)).toBeNull();
    actions.cutSegment(cut);
    // The alternate interior-edge command must respect the same restrictions.
    actions.removeSegment(cut.segment);
    expect(mockAddHistory).not.toHaveBeenCalled();
  });

  test('does not overwrite new metadata and restores absent attributes through Done and undo', () => {
    const path = select(arch, [1, 2]);
    const cut = selectedCut(path)!;

    path.elem.setAttribute('data-nodeTypes', '{"2":1}');
    actions.cutSegment(cut);
    expect(mockAddHistory).not.toHaveBeenCalled();
    path.elem.removeAttribute('data-nodeTypes');
    actions.cutSegment(cut);
    actions.toSelectMode();

    const [command] = mockAddHistory.mock.calls[0];

    command.unapply(handler);
    expect(path.elem.hasAttribute('data-nodeTypes')).toBe(false);
    expect(path.elem.hasAttribute('data-segInfo')).toBe(false);
    expect(path.elem.getAttribute('d')).toBe(arch);
  });

  test('a different pair, a rebuilt grip graph or another frame cannot receive the old edit', () => {
    const path = select(arch, [1, 2]);
    const cut = selectedCut(path)!;

    path.clearSelection();
    path.addPtsToSelection([2, 3]);
    actions.cutSegment(cut);
    path.reloadGeometry();
    path.addPtsToSelection([1, 2]);
    actions.cutSegment(cut);
    path.clearSelection();
    path.addPtsToSelection(0);

    const point = selectedPosition(path)!;
    const transform = jest.spyOn(curveModel, 'matrixToCanvas').mockReturnValue(new DOMMatrix([1, 0, 0, 1, 50, 0]));

    try {
      actions.positionNode(point, { x: 30, y: 20 });
      transform.mockReturnValue(new DOMMatrix([0, 0, 0, 1, 0, 0]));
      expect(selectedPosition(path)).toBeNull();
    } finally {
      transform.mockRestore();
    }

    expect(mockAddHistory).not.toHaveBeenCalled();
  });

  test('moves a cubic anchor and both attached handles, keeping adjacent anchors and other subpaths intact', () => {
    const path = select('M0 0C10 0 30 10 40 10C50 10 70 20 80 20M90 0L110 0', [1]);
    const before = path.elem.getAttribute('d');

    actions.positionNode(selectedPosition(path)!, { x: 6, y: 0 });
    expect(path.selected_pts).toEqual([1]);
    expect(path.segs.map(({ type }) => type)).toEqual([2, 6, 6, 2, 4]);
    expect(path.segs[1].item).toMatchObject({ x: 60, x1: 10, x2: 50, y: 0, y1: 0, y2: 0 });
    expect(path.segs[2].item).toMatchObject({ x: 80, x1: 70, x2: 70, y: 20, y1: 0, y2: 20 });
    expect(path.nodePoints.slice(3).map(({ x, y }) => [x, y])).toEqual([
      [90, 0],
      [110, 0],
    ]);
    expect(mockAddHistory).toHaveBeenCalledTimes(1);

    const after = path.elem.getAttribute('d');
    const [command] = mockAddHistory.mock.calls[0];

    command.unapply(handler);
    expect(path.elem.getAttribute('d')).toBe(before);
    command.apply(handler);
    expect(path.elem.getAttribute('d')).toBe(after);
  });

  test('keeps a closing curve attached and moves only the quadratic handles owned by the selected node', () => {
    const path = select('M0 0Q20 10 40 0Q40 30 0 0Z', [0]);

    path.elem.setAttribute('data-segInfo', '{"2":1}');
    path.reloadGeometry();
    path.addPtsToSelection(0);

    const target = selectedPosition(path)!;

    path.elem.setAttribute('data-segInfo', '{}');
    actions.positionNode(target, { x: 1, y: 2 });
    expect(mockAddHistory).not.toHaveBeenCalled();
    path.elem.setAttribute('data-segInfo', '{"2":1}');
    actions.positionNode(target, { x: 1, y: 2 });
    expect(path.segs.map(({ type }) => type)).toEqual([2, 8, 8, 1]);
    expect(path.segs[0].item).toMatchObject({ x: 10, y: 20 });
    expect(path.segs[1].item).toMatchObject({ x: 40, x1: 30, y: 0, y1: 30 });
    expect(path.segs[2].item).toMatchObject({ x: 10, x1: 50, y: 20, y1: 50 });

    path.clearSelection();
    path.addPtsToSelection(1);
    actions.positionNode(selectedPosition(path)!, { x: 5, y: 2 });
    expect(path.segs[1].item).toMatchObject({ x: 50, x1: 30, y: 20, y1: 30 });
    expect(path.segs[2].item).toMatchObject({ x: 10, x1: 50, y: 20, y1: 50 });
  });

  test('edits the first node and its closing edge together, preserving other nodes and selection', () => {
    const path = select('M10 20H100V140H10Z', [0]);
    const before = path.elem.getAttribute('d');
    const target = selectedPosition(path)!;

    expect(target.position).toEqual({ x: 1, y: 2 });
    actions.positionNode(target, { x: 3, y: 4 });
    expect(path.selected_pts).toEqual([0]);
    expect(path.nodePoints).toHaveLength(4);
    expect(path.segs[0].item).toMatchObject({ x: 30, y: 40 });
    expect(path.segs[4].item).toMatchObject({ x: 30, y: 40 });
    expect(path.nodePoints[1]).toMatchObject({ x: 100, y: 20 });
    expect(path.nodePoints[3]).toMatchObject({ x: 10, y: 140 });
    expect(path.segs.at(-1)?.type).toBe(1);
    expect(mockAddHistory).toHaveBeenCalledTimes(1);

    const after = path.elem.getAttribute('d');
    const [command] = mockAddHistory.mock.calls[0];

    command.unapply(handler);
    expect(path.elem.getAttribute('d')).toBe(before);
    command.apply(handler);
    expect(path.elem.getAttribute('d')).toBe(after);
  });

  test.each([
    { count: 1, e: 2250, f: -350, recenter: false, transform: 'rotate(90 1300 950)' },
    { count: 2, e: 2130, f: -160, recenter: false, transform: 'translate(30 40) rotate(90 1150 950)' },
    { count: 1, e: 2100, f: -200, recenter: true, transform: 'rotate(90 1150 950)' },
  ])('Done and replay keep canvas endpoints under $transform', ({ count, e, f, recenter, transform }) => {
    const elem = addPath('M1100 950H1200');
    const matrix = new DOMMatrix([0, 1, -1, 0, e, f]);
    const localToCanvas = (x: number, y: number) => ({ x: e - y, y: f + x });
    const endpoints = () => {
      expect(elem.getAttribute('transform')).toBe(transform);

      return new SVGPathData(elem.getAttribute('d')!)
        .toAbs()
        .normalizeHVZ()
        .commands.map((command) => {
          if ('x' in command && 'y' in command) return localToCanvas(command.x, command.y);

          throw new Error('Expected an open line');
        });
    };
    const originalMath = edit.math;
    const mockMatrix = jest.spyOn(curveModel, 'matrixToCanvas').mockReturnValue(matrix);
    const angle = jest.spyOn(edit.utilities, 'getRotationAngle').mockReturnValue(90);
    const list = jest.spyOn(edit.transformlist, 'getTransformList').mockReturnValue({
      getItem: () => ({ matrix, type: 4 }),
      numberOfItems: count,
    });
    const recalc = jest.spyOn(edit.path, 'recalcRotatedPath').mockImplementation(() => {});

    edit.math = {
      getMatrix: () => Object.assign(matrix, { inverse: () => new DOMMatrix([0, -1, 1, 0, -f, e]) }),
      transformPoint: localToCanvas,
    };

    try {
      elem.setAttribute('transform', transform);
      actions.toEditMode(elem);

      const path = getPath();

      // The test harness normally gives every path a square bbox.
      Object.assign(path, { oldbbox: { height: 0, width: 100, x: 1100, y: 950 } });
      path.addPtsToSelection(0);

      const target = selectedPosition(path)!;
      const before = [localToCanvas(1100, 950), localToCanvas(1200, 950)];
      const after = [localToCanvas(1110, 950), before[1]];

      expect(target.position).toEqual({ x: before[0].x / 10, y: before[0].y / 10 });
      actions.positionNode(target, { ...target.position, y: target.position.y + 1 });
      actions.toSelectMode(elem);
      expect(recalc).toHaveBeenCalledTimes(Number(recenter));
      expect(endpoints()).toEqual(after);
      expect(mockAddHistory).toHaveBeenCalledTimes(1);

      const [command] = mockAddHistory.mock.calls[0];

      command.unapply(handler);
      expect(endpoints()).toEqual(before);
      command.apply(handler);
      expect(endpoints()).toEqual(after);
    } finally {
      recalc.mockRestore();
      list.mockRestore();
      angle.mockRestore();
      mockMatrix.mockRestore();
      edit.math = originalMath;
    }
  });

  test('a rotated path moves down in canvas space, with a stable pivot through undo and redo', () => {
    const rotation = new DOMMatrix([0, 1, -1, 0, 200, 0]);
    const mockMatrix = jest.spyOn(curveModel, 'matrixToCanvas').mockReturnValue(rotation);
    const originalMath = edit.math;

    edit.math = {
      getMatrix: () => ({ inverse: () => ({}) }),
      transformPoint: (x: number, y: number) => ({ x: 200 - y, y: x }),
    };

    try {
      const path = select('M0 0L200 0L200 200', [1]);
      const angle = 'rotate(90 100 100)';

      path.elem.setAttribute('transform', angle);

      const target = selectedPosition(path)!;

      expect(target.position).toEqual({ x: 20, y: 20 });
      actions.positionNode(target, { x: 20, y: 22 });
      expect(path.nodePoints.map(({ x, y }) => [x, y])).toEqual([
        [0, 0],
        [220, 0],
        [200, 200],
      ]);
      expect(selectedPosition(path)?.position).toEqual({ x: 20, y: 22 });
      expect(mockAddHistory).toHaveBeenCalledTimes(1);

      const [command] = mockAddHistory.mock.calls[0];

      command.unapply(handler);
      expect(path.elem.getAttribute('transform')).toBe(angle);
      expect(path.nodePoints[1].x).toBe(200);
      command.apply(handler);
      expect(path.elem.getAttribute('transform')).toBe(angle);
      expect(path.nodePoints[1].x).toBe(220);
    } finally {
      mockMatrix.mockRestore();
      edit.math = originalMath;
    }
  });

  test('discards invalid, unchanged, disconnected or stale position edits', () => {
    const path = select(arch, [1]);
    const target = selectedPosition(path)!;

    actions.positionNode(target, target.position);
    actions.positionNode(target, { x: Number.NaN, y: 100 });
    path.clearSelection();
    path.addPtsToSelection(2);
    actions.positionNode(target, { x: 20, y: 40 });
    path.addPtsToSelection(1);
    expect(selectedPosition(path)).toBeNull();
    path.elem.remove();
    actions.positionNode(target, { x: 10, y: 30 });
    expect(mockAddHistory).not.toHaveBeenCalled();
  });
});

test.each([
  [1, 2],
  [2, 1],
])('remove the edge between nodes %i and %i and preserve both sides', (a, b) => {
  const elem = addPath('M800 1360L800 680L2200 680L2200 1360');

  assignAttributes(elem, { fill: 'none', stroke: 'black' });
  actions.toEditMode(elem);

  const path = getPath();
  const before = elem.outerHTML;

  path.addPtsToSelection([a, b]);

  const line = path.segs[2];

  actions.removeSegment(line);
  expect(path.segs.map((seg) => seg.type)).toEqual([2, 4, 2, 4]);
  expect(path.nodePoints.map(({ x, y }) => [x, y])).toEqual([
    [800, 1360],
    [800, 680],
    [2200, 680],
    [2200, 1360],
  ]);
  actions.removeSegment(line);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);

  const [cmd] = mockAddHistory.mock.calls[0];
  const after = elem.outerHTML;

  cmd.unapply(handler);
  expect(elem.outerHTML).toBe(before);
  cmd.apply(handler);
  expect(elem.outerHTML).toBe(after);
});

test.each([
  'M0 0L10 0L20 0L30 0Z',
  'M0 0L10 0L20 0',
  'M0 0L0 0L20 0L30 0',
  'M0 0L10 0L10 0L30 0',
  'M0 0L10 0L20 0C30 5 30 0 40 0',
])('skip invalid removal %s', (d) => {
  const elem = addPath(d);

  assignAttributes(elem, { fill: 'none', stroke: 'black' });
  actions.toEditMode(elem);

  const path = getPath();

  path.addPtsToSelection([1, 2]);
  actions.removeSegment(path.segs[2]);
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('removing a compound interior edge leaves the other contour intact and respects protection', () => {
  const elem = addPath('M0 0L10 0L10 20L20 20M50 0L60 0');

  assignAttributes(elem, { fill: 'none', stroke: 'black' });
  actions.toEditMode(elem);

  const path = getPath();

  path.addPtsToSelection([1, 2]);
  expect(selectedCut(path)).toBeNull();

  const edge = path.segs[2];

  elem.setAttribute('data-lock', 'true');
  actions.removeSegment(edge);
  expect(mockAddHistory).not.toHaveBeenCalled();
  elem.removeAttribute('data-lock');
  actions.removeSegment(edge);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
  expect(path.segs.map(({ type }) => type)).toEqual([2, 4, 2, 4, 2, 4]);
  expect(path.nodePoints.slice(-2).map(({ x, y }) => [x, y])).toEqual([
    [50, 0],
    [60, 0],
  ]);
});

test('an inline path supplies the grip geometry and is captured in node edit history', () => {
  const elem = addPath('M0 0L100 0');
  const style = 'stroke:red';
  const read = elem.style.getPropertyValue.bind(elem.style);

  elem.setAttribute('style', style);

  // jsdom does not implement the CSS d property.
  const css = jest
    .spyOn(elem.style, 'getPropertyValue')
    .mockImplementation((key) =>
      key === 'd' && elem.getAttribute('d') === 'M0 0L100 0' ? 'path("M0 0L150 0")' : read(key),
    );

  try {
    actions.toEditMode(elem);

    const path = getPath();

    path.addPtsToSelection([0]);
    expect(path.nodePoints[1].x).toBe(150);
    actions.setNodePosition(nodePosition(path)!, 'x', 2);
    expect(path.nodePoints.map(({ x }) => x)).toEqual([20, 150]);
    expect(elem.style.stroke).toBe('red');

    const [command] = mockAddHistory.mock.calls[0];

    command.unapply(handler);
    expect(elem.getAttribute('d')).toBe('M0 0L100 0');
  } finally {
    css.mockRestore();
  }
});

test('an endpoint edit freezes the original fill-box frame and undo restores its pivot', () => {
  const elem = addPath('M0 0L100 0');
  const matrix = { a: 2, b: 0, c: 0, d: 2, e: -50, f: 0, inverse: () => ({ a: 0.5, d: 0.5, e: 25 }) } as DOMMatrix;
  const transform = jest.spyOn(curveModel, 'matrixToCanvas').mockReturnValue(matrix);

  elem.style.transform = 'scale(2)';
  elem.style.transformOrigin = 'center';
  elem.style.transformBox = 'fill-box';
  elem.getScreenCTM = () => matrix;
  getLayer().getScreenCTM = () => ({ inverse: () => ({ multiply: () => matrix }) }) as DOMMatrix;

  try {
    actions.toEditMode(elem);

    const path = getPath();

    path.addPtsToSelection([0]);
    actions.setNodePosition(nodePosition(path)!, 'x', 1);
    expect(elem.getAttribute('transform')?.trim()).toBe('matrix(2 0 0 2 -50 0)');
    expect(path.nodePoints.map(({ x }) => x)).toEqual([30, 100]);
    expect(elem.style.transformBox).toBe('');

    const [command] = mockAddHistory.mock.calls[0];

    command.unapply(handler);
    expect(elem.style.transformOrigin).toBe('center');
    expect(elem.style.transformBox).toBe('fill-box');
  } finally {
    transform.mockRestore();
  }
});

test('single coordinate edit moves the closed start and rejects stale input', () => {
  const elem = addPath('M0 0L20 0L20 20L0 20L0 0Z');

  actions.toEditMode(elem);

  const path = getPath();

  path.addPtsToSelection([0]);

  const before = elem.outerHTML;
  const pos = nodePosition(path)!;

  actions.setNodePosition(pos, 'y', 1);
  expect(path.nodePoints.map(({ x, y }) => [x, y])).toEqual([
    [0, 10],
    [20, 0],
    [20, 20],
    [0, 20],
  ]);
  expect(path.segs[4].item.y).toBe(10);
  actions.setNodePosition(pos, 'y', 2);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);

  const [cmd] = mockAddHistory.mock.calls[0];

  cmd.unapply(handler);
  expect(elem.outerHTML).toBe(before);
  cmd.apply(handler);
  expect(path.nodePoints[0].y).toBe(10);
});

test('invert a rotated frame without changing the other canvas axis', () => {
  actions.toEditMode(addPath('M0 0L20 0L20 20'));

  const path = getPath();

  path.addPtsToSelection([1]);

  const spy = jest
    .spyOn(curveModel, 'matrixToCanvas')
    .mockReturnValue({ a: 0, b: 1, c: -1, d: 0, e: 80, f: 60 } as DOMMatrix);
  const position = nodePosition(path)!;

  expect(position).toMatchObject({ x: 8, y: 8 });
  actions.setNodePosition(position, 'x', 7);
  expect(path.nodePoints[1]).toMatchObject({ x: 20, y: 10 });
  spy.mockReturnValue({ a: 0, b: 0, c: 1, d: 1, e: 0, f: 0 } as DOMMatrix);
  expect(nodePosition(path)).toBeNull();
  spy.mockRestore();
});

describe('positioning several straight nodes', () => {
  const crown = 'M700 1360L950 760L1230 1150L1500 610L1770 1150L2050 840L2300 1360L700 1360Z';

  test.each([
    [1, 3, 5],
    [5, 3, 1],
  ])('align tips %i, %i, %i in one command and restore the selection', (...selection) => {
    const elem = addPath(crown);

    actions.toEditMode(elem);

    const path = getPath();
    const before = elem.outerHTML;

    path.addPtsToSelection(selection);

    const start = nodePosition(path)!;
    const moves = nodeMoves(start, 'y', 61)!;

    expect(start).toMatchObject({ x: null, y: null });
    expect([...moves.keys()].map(({ index }) => index).sort()).toEqual([1, 5]);
    expect(elem.outerHTML).toBe(before);
    actions.setNodePosition(start, 'y', 61);
    expect(path.nodePoints.map(({ x, y }) => [x, y])).toEqual([
      [700, 1360],
      [950, 610],
      [1230, 1150],
      [1500, 610],
      [1770, 1150],
      [2050, 610],
      [2300, 1360],
    ]);
    expect(path.segs.at(-1)?.type).toBe(1);
    expect(path.selected_pts).toEqual(selection);
    expect(nodePosition(path)).toMatchObject({ x: null, y: 61 });
    actions.setNodePosition(start, 'y', 84);
    actions.setNodePosition(nodePosition(path)!, 'y', 61);
    expect(mockAddHistory).toHaveBeenCalledTimes(1);

    const [command] = mockAddHistory.mock.calls[0];
    const after = elem.outerHTML;

    command.unapply(handler);
    expect(elem.outerHTML).toBe(before);
    expect(path.selected_pts).toEqual(selection);
    expect(nodePosition(path)?.y).toBeNull();
    command.apply(handler);
    expect(elem.outerHTML).toBe(after);
    expect(path.selected_pts).toEqual(selection);
    expect(nodePosition(path)?.y).toBe(61);
  });

  test('previews alternating tips on a 500-node line without touching the document', () => {
    const source = 'M' + Array.from({ length: 500 }, (_, i) => [i * 5, i % 2 ? 100 : 50].join(' ')).join('L');
    const elem = addPath(source);

    actions.toEditMode(elem);

    const path = getPath();

    path.addPtsToSelection(Array.from({ length: 250 }, (_, i) => i * 2));
    expect(nodeMoves(nodePosition(path)!, 'y', 3)?.size).toBe(250);
    expect(elem.getAttribute('d')).toBe(source);
    expect(mockAddHistory).not.toHaveBeenCalled();
  });

  test('edits a shared X on an open line without changing the two free ends', () => {
    actions.toEditMode(addPath('M0 0H10V20H30'));

    const path = getPath();

    path.addPtsToSelection([2, 1]);
    expect(nodePosition(path)).toMatchObject({ x: 1, y: null });
    actions.setNodePosition(nodePosition(path)!, 'x', 1.5);
    expect(path.nodePoints.map(({ x, y }) => [x, y])).toEqual([
      [0, 0],
      [15, 0],
      [15, 20],
      [30, 20],
    ]);
    expect(path.segs.map(({ type }) => type)).toEqual([2, 4, 4, 4]);
  });

  test('keeps canvas X and the closing edge together through a 30 degree rotation', () => {
    actions.toEditMode(addPath('M0 0H20V20H0Z'));

    const path = getPath();
    const cos = Math.sqrt(3) / 2;
    const matrix = jest
      .spyOn(curveModel, 'matrixToCanvas')
      .mockReturnValue({ a: cos, b: 0.5, c: -0.5, d: cos, e: 80, f: 60 } as DOMMatrix);

    try {
      path.addPtsToSelection([0, 1]);

      const start = nodePosition(path)!;

      actions.setNodePosition(start, 'y', 7);

      const after = nodePosition(path)!;

      expect(after.y).toBeCloseTo(7);
      after.nodes.forEach(({ x }, i) => expect(x).toBeCloseTo(start.nodes[i].x, 9));
      expect(path.segs[4].item.x).toBe(path.segs[0].item.x);
      expect(path.segs[4].item.y).toBe(path.segs[0].item.y);
      expect(path.nodePoints).toHaveLength(4);
      expect(mockAddHistory).toHaveBeenCalledTimes(1);
    } finally {
      matrix.mockRestore();
    }
  });

  test.each([
    { d: 'M0 0L10 10L10 20L30 20', points: [1, 2], y: 8 },
    { d: 'M0 0H20V20H0Z', points: [0, 1], y: 2 },
    { d: 'M0 0L30 10L20 20', points: [0, 1, 2], y: 1 },
    { d: 'M0 0L20 0L10 20Z', points: [0, 1, 2], y: 2 },
    { d: 'M0 0L10 10L20 0L30 10L20 40L0 40Z', points: [1, 3], y: 5 },
  ])('rejects collapsed or crossed edges on $d', ({ d, points, y }) => {
    const elem = addPath(d);

    actions.toEditMode(elem);

    const path = getPath();
    const before = elem.outerHTML;

    path.addPtsToSelection(points);

    const start = nodePosition(path)!;

    expect(nodeMoves(start, 'y', y)).toBeNull();
    actions.setNodePosition(start, 'y', y);
    expect(elem.outerHTML).toBe(before);
    expect(mockAddHistory).not.toHaveBeenCalled();
  });

  test('a changed transform that fixes both selected tips still invalidates the shared-axis draft', () => {
    const elem = addPath('M0 0L100 0L100 100L0 100Z');

    actions.toEditMode(elem);

    const path = getPath();

    path.addPtsToSelection([0, 1]);

    const start = nodePosition(path)!;
    const transform = jest.spyOn(curveModel, 'matrixToCanvas').mockReturnValue(new DOMMatrix([1, 0, 0, 2, 0, 0]));

    try {
      actions.setNodePosition(start, 'y', 1);
      expect(mockAddHistory).not.toHaveBeenCalled();
    } finally {
      transform.mockRestore();
    }
  });

  test('ignores stale input when a different tip replaces a selection member or the path is locked', () => {
    const elem = addPath(crown);

    actions.toEditMode(elem);

    const path = getPath();

    path.addPtsToSelection([1, 3]);

    const start = nodePosition(path)!;

    path.removePtFromSelection(3);
    path.addPtsToSelection(5);
    actions.setNodePosition(start, 'y', 61);

    const current = nodePosition(path)!;

    actions.setNodePosition(current, 'y', Number.NaN);
    elem.setAttribute('data-lock', 'true');
    actions.setNodePosition(current, 'y', 61);
    expect(elem.getAttribute('d')).toBe(crown);
    expect(mockAddHistory).not.toHaveBeenCalled();
  });

  test.each(['M0 0L10 10L30 20C30 30 40 30 40 20', 'M0 0L10 10M20 20L30 30'])(
    'only offers a single coordinate on a mixed path %s',
    (d) => {
      actions.toEditMode(addPath(d));

      const path = getPath();

      path.addPtsToSelection(0);

      const single = nodePosition(path)!;

      expect(single).not.toBeNull();
      path.elem.setAttribute('data-tabs', '[]');
      expect(nodePosition(path)).toBeNull();
      actions.setNodePosition(single, 'x', 7);
      expect(mockAddHistory).not.toHaveBeenCalled();
      path.elem.removeAttribute('data-tabs');
      path.addPtsToSelection(1);
      expect(nodePosition(path)).toBeNull();
    },
  );
});

it('simplifies in path coordinates without applying the SVG rotation twice', () => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

  path.setAttribute('d', 'M0 0L20 10');
  path.setAttribute('transform', 'rotate(45 10 5)');
  actions.simplifyPath(path);
  expect(mockSimplifyPathD).toHaveBeenCalledWith('M0 0L20 10', { angle: 0, cx: 0, cy: 0 });
  expect(path.getAttribute('transform')).toBe('rotate(45 10 5)');
});

test.each([0, 1])('deleting grip %i cannot leave a closed two-arc path with zero length', (index) => {
  const d = 'M0 0A30 20 30 0 1 60 0A30 20 30 0 1 0 0Z';
  const elem = addPath(d);

  actions.toEditMode(elem);
  getPath().selectPt(index);
  getPath().onDelete({ renderText: jest.fn() }, { detachText: jest.fn() });
  expect(elem.getAttribute('d')).toBe(d);
  expect(getPath().nodePoints).toHaveLength(2);
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('the node deletion command owns its reindexed handle settings through replay', () => {
  const elem = addPath('M0 0C10 10 15 0 20 0C25 0 30 10 40 10');

  elem.setAttribute('data-nodeTypes', '{"0":0,"1":2,"2":0}');
  actions.toEditMode(elem);
  getPath().selectPt(1);
  getPath().onDelete({ renderText: jest.fn() }, { detachText: jest.fn() });
  expect(elem.getAttribute('data-nodeTypes')).toBe('{"0":0,"1":0}');

  const [command] = mockAddHistory.mock.calls[0];

  command.unapply(handler);
  expect(getPath().nodePoints.map(({ linkType }) => linkType)).toEqual([0, 2, 0]);
  command.apply(handler);
  expect(getPath().nodePoints.map(({ linkType }) => linkType)).toEqual([0, 0]);
});

test('splitting earlier edges keeps later anchor types and quadratic handle ownership', () => {
  const elem = addPath('M0 0L10 0L20 0L0 0Z M30 0C35 0 38 0 40 0C42 0 45 5 50 10Q55 20 60 0');

  assignAttributes(elem, { 'data-nodeTypes': '{"4":2}', 'data-segInfo': '{"8":1}' });
  actions.toEditMode(elem);

  const path = getPath();

  path.addSeg(6, 0.25);
  path.addSeg(3, 0.5);
  path.init();
  path.endChanges('Insert grips');
  expect(path.nodePoints[6]).toMatchObject({ linkType: 2, x: 40 });
  expect(path.segs[10].controlPoints[0].nodePoint?.index).toBe(8);

  const [command] = mockAddHistory.mock.calls[0];

  command.unapply(handler);
  expect(path.nodePoints[4]).toMatchObject({ linkType: 2, x: 40 });
  command.apply(handler);
  expect(path.nodePoints[6]).toMatchObject({ linkType: 2, x: 40 });
  expect(path.segs[10].controlPoints[0].nodePoint?.index).toBe(8);
});
