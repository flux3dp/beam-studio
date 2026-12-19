import { mat2d } from 'gl-matrix';
import { SVGPathData } from 'svg-pathdata';

import { moveElements } from '../operations/move';

import { recalculateDimensions, setStartTransform } from './recalculate';
import { getTransformList } from './transformlist';

jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('../history/undoManager', () => ({}));
jest.mock('../selection', () => ({}));
jest.mock('../selector', () => ({}));
jest.mock('../text/textedit', () => ({ isFitText: () => false }));
jest.mock('../workarea', () => ({ zoomRatio: 2 }));

// Use the canvas math and path parser. jsdom needs the matrix and transform list APIs.
const matrix = (values: mat2d = mat2d.create()): DOMMatrix => {
  const result = new DOMMatrix(Array.from(values));

  result.inverse = () => matrix(mat2d.invert(mat2d.create(), values));
  result.multiply = (other: DOMMatrix) => {
    const rhs = mat2d.fromValues(other.a, other.b, other.c, other.d, other.e, other.f);

    return matrix(mat2d.multiply(mat2d.create(), values, rhs));
  };

  return result;
};

const setRotate = jest.fn();
const measure = jest.fn(() => ({ height: 10, width: 10, x: 5, y: 15 }));

function attachList(element: Element, ...items: Array<{ angle?: number; matrix: DOMMatrix; type: number }>) {
  const baseVal = {
    appendItem: (item: SVGTransform) => items.push(item),
    clear: () => items.splice(0),
    getItem: (i: number) => items[i],
    insertItemBefore: (item: SVGTransform, i: number) => items.splice(i, 0, item),
    get numberOfItems() {
      return items.length;
    },
    removeItem: (i: number) => items.splice(i, 1),
  };

  Object.assign(element, { getBBox: measure, transform: { baseVal } });
}

beforeAll(() => {
  Object.defineProperty(window, 'SVGPathElement', { configurable: true, value: SVGElement });
  Object.defineProperty(window, 'SVGTransform', { configurable: true, value: { SVG_TRANSFORM_ROTATE: 4 } });
  Object.assign(SVGSVGElement.prototype, {
    createSVGMatrix: () => matrix(),
    createSVGTransform: () => ({
      setRotate,
      setTranslate(x: number, y: number) {
        Object.assign(this, { matrix: matrix([1, 0, 0, 1, x, y]), type: 2 });
      },
    }),
    createSVGTransformFromMatrix: (value: DOMMatrix) => ({ matrix: value, type: 1 }),
  });
  require('../../../../../public/js/lib/svgeditor/math.js');
  require('../../../../../public/js/lib/svgeditor/pathseg.js');

  const edit = window.svgedit;

  edit.browser.isWebkit = () => true;
  edit.transformlist = { getTransformList, removeElementFromListMap: jest.fn() };
  edit.units = { convertToNum: (_name: string, value: string) => Number(value) };
  edit.utilities = {
    assignAttributes: (el: Element, attrs: Record<string, string>) => {
      for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    },
    getRotationAngleFromTransformList: () => 0,
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  setStartTransform(null);
  document.body.innerHTML = '<svg id="svgroot"></svg>';
});

test('a temporary group moves mixed paths without measuring each child and preserves undo and redo', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML = `
    <g data-tempgroup="true">
      <path data-original-layer="Cut" data-group-ids="xg" d="M1 2C3 4 5 6 7 8l9 10"/>
      <path data-original-layer="Mark" data-group-ids="xg" d="M5 6A4 2 15 0 1 8 9Z"/>
    </g>`;

  const group = svg.querySelector('g')!;
  const [curve, arc] = Array.from(group.querySelectorAll('path'));

  for (const element of [group, curve, arc]) attachList(element);

  const original = group.outerHTML;
  const command = moveElements(8, -4, [group], false, true)!;

  expect(measure.mock.contexts).toEqual([group]);
  expect(curve).toHaveAttribute('d', 'M5,0 C7,2 9,4 11,6 l9,10 ');
  expect(arc).toHaveAttribute('d', 'M9,4 A4,2 15 0 1 12,7 z');

  const moved = group.outerHTML;

  command.unapply(undefined);
  expect(group.outerHTML).toBe(original);
  command.apply(undefined);
  expect(group.outerHTML).toBe(moved);
});

test('individual offsets move text, spans and bitmap instances without layout', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML = `
    <text x="3" y="6"><tspan x="3 5" y="7">ab</tspan></text>
    <use data-bitmap="1" x="1" y="2" width="9" height="8"/>`;

  const text = svg.querySelector('text')!;
  const use = svg.querySelector('use')!;

  attachList(text);
  attachList(text.firstElementChild!);
  attachList(use);
  moveElements([2, 8], [-1, 5], [text, use], false, true);

  expect(measure).not.toHaveBeenCalled();
  expect(text).toHaveAttribute('y', '5');
  expect(text.firstElementChild).toHaveAttribute('x', '5 7');
  expect(use).toHaveAttribute('x', '9');
  expect(use).toHaveAttribute('width', '9');
});

test.each(['clip-path="url(#window)"', 'style="clip-path:url(#window)"', 'style="width:30px;x:22px"'])(
  'keeps a local frame for %s during translation and undo',
  (attrs) => {
    const svg = document.querySelector('svg')!;

    svg.innerHTML = '<rect x="10" y="5" width="30" height="10" ' + attrs + ' />';

    const rect = svg.querySelector('rect')!;
    const original = rect.outerHTML;
    const command = moveElements([-14], [-7], [rect], false, true)!;

    expect(rect).toHaveAttribute('x', '10');
    expect(rect).toHaveAttribute('transform', 'translate(-14 -7)');
    command.unapply(undefined);
    expect(rect.outerHTML).toBe(original);
    expect(measure).not.toHaveBeenCalled();
  },
);

test('inline text keeps inherited axes and relative positioning after a translation', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML =
    '<text x="50" y="70">Hello <tspan font-weight="bold">Earth</tspan>!<tspan x="50" dy="1em">Again</tspan></text>';

  const text = svg.querySelector('text')!;
  const [word, line] = Array.from(text.children);

  for (const node of [text, word, line]) attachList(node);

  const original = text.outerHTML;
  const command = moveElements([-10], [-12], [text], false, true)!;

  expect(word).not.toHaveAttribute('x');
  expect(word).not.toHaveAttribute('y');
  expect(line).toHaveAttribute('x', '40');
  expect(line).not.toHaveAttribute('y');
  expect(line).toHaveAttribute('dy', '1em');
  command.unapply(undefined);
  expect(text.outerHTML).toBe(original);
  expect(measure).not.toHaveBeenCalled();
});

test('a text path keeps its position on its guide instead of absorbing a child translation', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML = '<text data-textpath="1" x="2"><textPath href="#guide">ab</textPath></text>';

  const text = svg.querySelector('text')!;

  attachList(text);
  expect(moveElements([2], [-1], [text], false, true)).toBeNull();
  expect(text).not.toHaveAttribute('x');
  expect(text).not.toHaveAttribute('transform');
  expect(text.firstElementChild).toHaveAttribute('href', '#guide');
  expect(getTransformList(text)?.numberOfItems).toBe(0);
});

test('the translated rotation pivot uses the original bounds and trailing matrix', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML = '<rect x="5" y="15" width="10" height="10"/>';

  const rect = svg.querySelector('rect')!;

  attachList(
    rect,
    { angle: 90, matrix: matrix([0, 1, -1, 0, 60, 20]), type: 4 },
    { matrix: matrix([2, 0, 0, 2, 0, 0]), type: 1 },
  );
  moveElements([8], [-4], [rect], false, true);

  expect(measure.mock.contexts).toEqual([rect]);
  expect(rect).toHaveAttribute('x', '9');
  expect(rect).toHaveAttribute('y', '13');
  expect(setRotate).toHaveBeenCalledWith(90, 28, 36);
});

test('circle remapping still measures the radius before nonuniform scaling', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML = '<circle cx="10" cy="20" r="5"/>';

  const circle = svg.querySelector('circle')!;

  attachList(circle, { matrix: matrix([2, 0, 0, 3, 0, 0]), type: 1 });
  recalculateDimensions(circle);

  expect(measure.mock.contexts).toEqual([circle]);
  expect(circle).toHaveAttribute('cx', '20');
  expect(circle).toHaveAttribute('cy', '60');
  expect(circle).toHaveAttribute('r', '10');
});

test.each(['A300 200 0 0 1 1100 900', 'a300 200 0 0 1 600 0'])(
  'preserves the top half of the ellipse after reflecting %s',
  (arc) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const original = `M500 900${arc}Z`;

    path.setAttribute('d', original);
    attachList(path, { matrix: matrix([-1, 0, 0, 1, 1600, 0]), type: 1 });

    const command = recalculateDimensions(path)!;
    const result = new SVGPathData(path.getAttribute('d')!);

    expect(result.commands[1]).toMatchObject({ rX: 300, rY: 200, sweepFlag: 0, type: SVGPathData.ARC });
    expect(result.getBounds().minY).toBeCloseTo(700);
    command.unapply();
    expect(path).toHaveAttribute('d', original);
  },
);

test('unequal scaling preserves the vertical bounds of a tilted arc', () => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

  path.setAttribute('d', 'M500 900A300 200 30 0 1 1100 900Z');
  attachList(path, { matrix: matrix([1.5, 0, 0, 1, -250, 0]), type: 1 });
  recalculateDimensions(path);

  const { maxX, maxY, minX, minY } = new SVGPathData(path.getAttribute('d')!).getBounds();

  expect(maxX).toBeCloseTo(1400);
  expect(minX).toBeCloseTo(471.599);
  expect(maxY - minY).toBeCloseTo(262.5);
});

test('scaling a rounded rectangle applies both radii and undo restores the implicit one', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML = '<rect x="5" y="15" width="80" height="40" rx="5"/>';

  const rect = svg.querySelector('rect')!;

  attachList(rect, { matrix: matrix([2, 0, 0, 3, 0, 0]), type: 1 });

  const command = recalculateDimensions(rect)!;

  expect(rect).toHaveAttribute('rx', '10');
  expect(rect).toHaveAttribute('ry', '15');
  command.unapply();
  expect(rect).toHaveAttribute('rx', '5');
  expect(rect).not.toHaveAttribute('ry');
  command.apply();
  expect(rect).toHaveAttribute('ry', '15');
});

test('moving a rounded rectangle preserves the omitted vertical radius', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML = '<rect x="5" y="15" width="80" height="40" rx="5"/>';

  const rect = svg.querySelector('rect')!;

  attachList(rect, { matrix: matrix([1, 0, 0, 1, 10, -10]), type: 2 });
  recalculateDimensions(rect);
  expect(rect).toHaveAttribute('x', '15');
  expect(rect).toHaveAttribute('rx', '5');
  expect(rect).not.toHaveAttribute('ry');
});

test('a polygon center on an axis travels with its vertices', () => {
  const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
  const points = [
    { x: 20, y: 10 },
    { x: 0, y: 30 },
    { x: -20, y: 10 },
    { x: 0, y: -10 },
  ];

  Object.assign(polygon, { points: { getItem: (i: number) => points[i], numberOfItems: points.length } });
  polygon.setAttribute('cx', '0');
  polygon.setAttribute('cy', '10');
  polygon.setAttribute('points', '20,10 0,30 -20,10 0,-10');
  attachList(polygon, { matrix: matrix([1, 0, 0, 1, 40, 20]), type: 2 });

  const command = recalculateDimensions(polygon)!;

  expect(polygon).toHaveAttribute('cx', '40');
  expect(polygon).toHaveAttribute('cy', '30');
  command.unapply();
  expect(polygon).toHaveAttribute('cx', '0');
});

test('a translation keeps the displacement of an off-center rotation when moving into a symbol', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML = '<rect x="5" y="15" width="10" height="10" transform="rotate(90)"/>';

  const rect = svg.querySelector('rect')!;

  // Around the origin (10,20) becomes (-20,10). Move this visible center to (0,0).
  attachList(rect, { angle: 90, matrix: matrix([0, 1, -1, 0, 0, 0]), type: 4 });

  const command = moveElements([20], [-10], [rect], false, true)!;

  expect(setRotate).toHaveBeenCalledWith(90, 0, 0);
  expect(rect.getAttribute('x')).toBe('-5');
  expect(rect.getAttribute('y')).toBe('-5');
  command.unapply();
  expect(rect.getAttribute('x')).toBe('5');
  expect(rect.getAttribute('y')).toBe('15');
  command.apply();
  expect(rect.getAttribute('x')).toBe('-5');
  expect(rect.getAttribute('y')).toBe('-5');
});

test('moves a rotation with trailing translation in canvas coordinates without extra layout', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML = '<rect x="5" y="15" width="10" height="10" transform="rotate(90 10 20) translate(5 10)"/>';

  const rect = svg.querySelector('rect')!;

  attachList(
    rect,
    { angle: 90, matrix: matrix([0, 1, -1, 0, 30, 10]), type: 4 },
    { matrix: matrix([1, 0, 0, 1, 5, 10]), type: 2 },
  );
  moveElements([1], [0], [rect], false, true);

  // The original visible center is (0,25). Only X should change.
  expect(measure).toHaveBeenCalledTimes(1);
  expect(setRotate).toHaveBeenCalledWith(90, 1, 25);
  expect(rect.getAttribute('x')).toBe('-9');
  expect(rect.getAttribute('y')).toBe('10');
});

test('moving a group keeps an imported translation ahead of the shifted rotation', () => {
  const svg = document.querySelector('svg')!;

  svg.innerHTML = '<g><rect x="0" y="0" width="10" height="10"/></g>';

  const group = svg.querySelector('g')!;
  const child = svg.querySelector('rect')!;
  const translation = { matrix: matrix([1, 0, 0, 1, 150, 100]), type: 2 };

  attachList(group, translation, { angle: 90, matrix: matrix([0, 1, -1, 0, 30, 10]), type: 4 });
  attachList(child);
  moveElements([10], [0], [group], false, true);

  const transforms = getTransformList(group)!;

  expect(transforms.numberOfItems).toBe(2);
  expect(transforms.getItem(0)).toBe(translation);
  expect(setRotate).toHaveBeenCalledWith(90, expect.closeTo(20, 8), expect.closeTo(20, 8));
  expect(child).toHaveAttribute('x', '10');
  expect(child).toHaveAttribute('y', '0');
});
