import { ChangeElementCommand } from '@core/app/svgedit/history/history';
import Path from '@core/app/svgedit/path/Path';
import PathNodePoint from '@core/app/svgedit/path/PathNodePoint';

jest.mock('@core/app/svgedit/history/undoManager', () => ({}));

import { applyCorners } from './apply';
import { cornerAttribute, cornerSelection, readCorners, setCorners } from './model';
import { vertexList } from './utils/geometry';

const mockAddHistory = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) =>
    callback({
      Canvas: { addCommandToHistory: (...args) => mockAddHistory(...args), call: jest.fn(), pathActions: {} },
    }),
}));
jest.mock('@core/app/svgedit/workarea', () => ({ zoomRatio: 1 }));
jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ setMouseMode: jest.fn() }));

beforeAll(() => {
  // jsdom uses SVGElement for paths. Load the same segment-list polyfill used on the canvas.
  Object.defineProperty(window, 'SVGPathElement', { configurable: true, value: SVGElement });
  require('../../../../../public/js/lib/svgeditor/pathseg.js');
  require('../../../../../public/js/lib/svgeditor/path.js');

  const edit = window.svgedit;

  edit.browser = { supportsPathInsertItemBefore: () => true, supportsPathReplaceItem: () => true };
  edit.utilities = {
    assignAttributes: (el: Element, attrs: Record<string, string>) => {
      for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    },
    convertPath: (el: Element) => el.getAttribute('d'),
    getElem: (id: string) => document.getElementById(id),
    getRotationAngle: () => 0,
  };
  edit.transformlist = { removeElementFromListMap: jest.fn() };
  edit.path.PathNodePoint = PathNodePoint;
  edit.path.ChangeElementCommand = ChangeElementCommand;
  edit.path.init({ getCurrentZoom: () => 1 });
});

beforeEach(() => {
  jest.clearAllMocks();
  document.body.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg"><g id="selectorParentGroup"/><path id="test" d="M0 0H40V30H0ZM100 0H140V30H100Z"/></svg>';
});

test('edit original grips on a second contour, regenerate while dragging and undo the gesture in one step', () => {
  const elem = document.querySelector('path')!;
  const { model } = cornerSelection(elem)!;

  applyCorners(elem, setCorners(model, [0, 5], { size: 2 }, 10));

  const original = elem.getAttribute('d');
  const path = new Path(elem);

  expect(path.nodePoints).toHaveLength(8);
  expect(path.nodePoints[5]).toMatchObject({ x: 140, y: 0 });
  path.addPtsToSelection([5]);
  path.storeD();
  path.movePts(-10, 5);
  path.movePts(-10, 5);
  expect(vertexList(readCorners(elem)!.source)[5]).toMatchObject({ x: 120, y: 10 });
  expect(elem.getAttribute('d')).toContain('A');
  expect(mockAddHistory).not.toHaveBeenCalled();
  path.update();
  path.endChanges('Move path points');
  expect(mockAddHistory).toHaveBeenCalledTimes(1);

  const [cmd] = mockAddHistory.mock.calls[0];
  const moved = elem.outerHTML;

  cmd.unapply();
  path.reloadGeometry();
  expect(elem.getAttribute('d')).toBe(original);
  expect(path.nodePoints[5].x).toBe(140);
  cmd.apply();
  path.reloadGeometry();
  expect(elem.outerHTML).toBe(moved);

  const { indices, model: updated } = cornerSelection(elem)!;

  applyCorners(elem, setCorners(updated, indices, { size: 0 }, 10));
  expect(elem.hasAttribute(cornerAttribute)).toBe(false);
  expect(vertexList(elem.getAttribute('d')!)[5]).toMatchObject({ x: 120, y: 10 });
});

test('inserting a grip in the first contour retains the corner on the second contour', () => {
  const elem = document.querySelector('path')!;

  applyCorners(elem, setCorners(cornerSelection(elem)!.model, [5], { size: 3 }, 10));

  const path = new Path(elem);

  path.storeD();
  path.addSeg(1, 0.5);
  path.init();
  path.endChanges('Add path node');
  expect(path.nodePoints).toHaveLength(9);
  expect(readCorners(elem)?.corners).toEqual({ 6: { size: 3, style: 'round' } });
});

test('an implicit close still exposes the last sharp grip after removing the last treatment', () => {
  const elem = document.querySelector('path')!;
  const original = elem.getAttribute('d');

  applyCorners(elem, setCorners(cornerSelection(elem)!.model, [3], { size: 5 }, 10));

  const path = new Path(elem);

  applyCorners(elem, setCorners(readCorners(elem)!, [3], { size: 0 }, 10));
  path.reloadGeometry();
  expect(elem.getAttribute('d')).toBe(original);
  expect(path.nodePoints).toHaveLength(8);
  expect(path.nodePoints[3]).toMatchObject({ x: 0, y: 30 });
  path.addPtsToSelection([3]);
  path.movePts(5, 0);
  path.endChanges('Move sharp vertex');
  expect(vertexList(elem.getAttribute('d')!)[3]).toMatchObject({ x: 5, y: 30 });
});

test('connecting the endpoints of a treated polyline retains the interior grip and its settings', () => {
  const elem = document.querySelector('path')!;

  elem.setAttribute('d', 'M0 0L40 0L40 30L0 30');
  applyCorners(elem, setCorners(cornerSelection(elem)!.model, [2], { size: 4 }, 10));

  const path = new Path(elem);

  path.connectNodes(0, 3);
  path.endChanges('connect');
  expect(path.nodePoints).toHaveLength(4);
  expect(cornerSelection(elem)?.indices).toEqual([0, 1, 2, 3]);
  expect(readCorners(elem)?.corners).toEqual({ 2: { size: 4, style: 'round' } });
});

test.each(['Q20 -10 40 0', 'A20 20 0 0 1 40 0'])(
  'splitting an original curve retains corners on other joins (%s)',
  (curve) => {
    const elem = document.querySelector('path')!;

    elem.setAttribute('d', `M0 0${curve}L40 30L0 30Z`);
    applyCorners(elem, setCorners(cornerSelection(elem)!.model, [2], { size: 4 }, 10));

    const path = new Path(elem);

    path.addSeg(1, 0.5);
    path.init();
    path.endChanges('Add path node');
    expect(path.nodePoints).toHaveLength(5);
    expect(path.nodePoints[1].x).toBeCloseTo(20);
    expect(path.nodePoints[1].y).toBeCloseTo(curve.startsWith('Q') ? -5 : -20);
    expect(readCorners(elem)?.corners).toEqual({ 3: { size: 4, style: 'round' } });
  },
);
