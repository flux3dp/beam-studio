import type { BaseHistoryCommand } from '@core/app/svgedit/history/history';
import type Path from '@core/app/svgedit/path/Path';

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

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (svg: object) => void) =>
    cb({
      Canvas: {
        addCommandToHistory: (cmd: BaseHistoryCommand) => mockAddHistory(cmd),
        call: jest.fn(),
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
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  selectOnly: (...args: unknown[]) => mockSelectOnly(...args),
}));
jest.mock('@core/app/svgedit/selector', () => ({}));
jest.mock('@core/app/svgedit/text/textactions', () => ({}));
jest.mock('@core/app/svgedit/transform/coords', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ height: 40, width: 40, x: 0, y: 0 }) }));
jest.mock('@core/app/svgedit/warp/draft', () => ({ finishWarp: jest.fn() }));
jest.mock('@core/app/svgedit/workarea', () => ({ zoomRatio: 1 }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/path/simplifyPath', () => ({}));
jest.mock('@core/helpers/shortcuts', () => ({ on: () => mockUnregister }));

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { BatchCommand, InsertElementCommand, RemoveElementCommand } from '@core/app/svgedit/history/history';
import { UndoManager } from '@core/app/svgedit/history/undoManager';
import { readCorners } from '@core/app/svgedit/vertexCorners/model';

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

Object.assign(canvas, { pathActions: actions });

const drawPoint = (x: number, y: number) => {
  actions.mouseDown(new MouseEvent('mousedown'), getLayer(), x, y);
  actions.mouseUp(new MouseEvent('mouseup'));
};

beforeAll(() => {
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
