import { CopiedReferences } from '@core/helpers/layer/copiedReferences';

import { prepareDividedPaths } from '../operations/import/vectorImport/preparePaths';
import { remapElement } from '../transform/coords';
import { cornerSelection } from '../vertexCorners/model';
import { vertexList } from '../vertexCorners/utils/geometry';

import { copyPreparedPath, prepareFlatPath, remapPreparedPath } from './preparedPath';

jest.mock('./getBBox', () => ({ getBBox: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));

const edit = window.svgedit;
const makePath = (d: string) => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

  path.setAttribute('d', d);

  return path;
};

beforeAll(() => {
  // Compare against the editor's actual parser, five-place formatter and WebKit copy.
  Object.defineProperty(window, 'SVGPathElement', { configurable: true, value: SVGElement });
  Object.assign(SVGElement.prototype, { getBBox: () => ({ height: 10, width: 10, x: 96 }) });
  require('../../../../../public/js/lib/svgeditor/pathseg.js');
  require('../../../../../public/js/lib/svgeditor/svgutils.js');
  require('../../../../../public/js/lib/svgeditor/units.js');
  require('../../../../../public/js/lib/svgeditor/math.js');
  edit.browser.isWebkit = () => true;
  edit.units.init({ getRoundDigits: () => 5 });
  edit.utilities.init({
    copyPreparedPath,
    createCopiedReferences: () => new CopiedReferences(),
    getDOMContainer: () => document.body,
    getDOMDocument: () => document,
    getSVGRoot: () => document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
  });
});

test('clipboard copies retain mixed text and update only internal links', () => {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  group.innerHTML =
    '<text>A<tspan>B</tspan>C</text><text clip-path="url(#cut)" filter="url(#external)"><textPath href="#line">D</textPath></text>' +
    '<defs><clipPath id="cut"><circle r="10"/></clipPath><path d="M0 0 L10 20" id="line"/></defs>';

  let id = 0;

  for (const copy of [edit.utilities.copyElem, edit.utilities.copyElemData]) {
    const clone = copy(group, () => 'copy-' + id++);

    expect(clone.firstChild.textContent).toBe('ABC');
    expect(clone.querySelector('textPath').getAttribute('href')).toBe('#' + clone.querySelector('path').id);
    expect(clone.querySelector('[clip-path]').getAttribute('clip-path')).toBe(
      'url(#' + clone.querySelector('clipPath').id + ')',
    );
    expect(clone.querySelector('[filter]').getAttribute('filter')).toBe('url(#external)');
  }
});

test('remaps stylesheet selectors and mask URLs without changing colors or external definitions', () => {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  group.innerHTML =
    '<style>#abc, #item {width:140px; fill:#abc; mask:url("#crop"); filter:url(#outside)}</style>' +
    '<defs><mask id="crop"><rect width="80" height="70"/></mask></defs><rect id="abc"/><ellipse id="item"/>';

  const before = group.innerHTML;
  let id = 0;

  for (const copy of [edit.utilities.copyElem, edit.utilities.copyElemData]) {
    const clone = copy(group, () => 'copy-' + id++);
    const css = clone.querySelector('style').textContent;

    expect(css).toContain('#' + clone.querySelector(':scope > rect').id + ', #' + clone.querySelector('ellipse').id);
    expect(css).toContain('mask:url("#' + clone.querySelector('mask').id + '")');
    expect(css).toContain('fill:#abc');
    expect(css).toContain('filter:url(#outside)');
    expect(group.innerHTML).toBe(before);
  }
});

test('matches both convertPath passes near half steps, including a move after Z', async () => {
  const d =
    'M0.000005 -0.000015C9.123455 17.234565 12.345675 -9.999995 0.000005 -0.000015ZM999999.5 12L0.000005 0.000025';
  const path = makePath(d);
  const legacy = makePath(d);

  legacy.setAttribute('d', edit.utilities.convertPath(legacy));
  await prepareFlatPath(path, () => true);
  expect(path.getAttribute('d')).toBe(edit.utilities.convertPath(legacy));
});

test('closes after rounding, leaves open paths open and preserves style', async () => {
  const path = makePath('M1 2L3 4L1.000001 2.000001ZM2 1C3 4 5 6 7 8ZM3 3L4 4');

  path.setAttribute('fill-rule', 'evenodd');
  expect(await prepareFlatPath(path, () => true)).toBe(true);
  expect(path).toHaveAttribute('d', 'M1,2L3,4L1,2zM2,1C3,4 5,6 7,8L2,1zM3,3L4,4');
  expect(path).toHaveAttribute('fill-rule', 'evenodd');
});

test('WebKit copy, remapping and corner eligibility match a full parse across selection changes and undo', async () => {
  const path = makePath('M0 0L10 0L10 5L0 5ZM20 3C21.2345678 4.5 22.4 5.3 23 6L10 9L20 3Z');
  const matrix = { a: 2, b: 0.5, c: -0.3, d: 1.003, e: 0.0025, f: -3.7 } as DOMMatrix;

  await prepareFlatPath(path, () => true);

  const convert = jest.spyOn(edit.utilities, 'convertPath');
  const copy = edit.utilities.copyElem(path, () => 'copy') as SVGPathElement;
  const legacy = path.cloneNode(true) as SVGPathElement;

  expect(convert).not.toHaveBeenCalled();
  expect(copy.id).toBe('copy');
  remapElement(copy, {}, matrix);
  remapElement(legacy, {}, matrix);

  const mapped = copy.getAttribute('d')!;
  const indices = vertexList(mapped).flatMap((v, i) => (v.eligible ? [i] : []));

  expect(mapped).toBe(legacy.getAttribute('d'));
  expect(copy).not.toHaveProperty('_pathSegList');
  expect(cornerSelection(copy)?.indices).toEqual(indices);
  expect(cornerSelection(copy, [3, 1, 5])?.indices).toEqual([3, 1]);
  copy.setAttribute('d', 'M0 0L0 10');
  expect(cornerSelection(copy)).toBeNull();
  copy.setAttribute('d', mapped);
  expect(cornerSelection(copy)?.indices).toEqual(indices);

  path.setAttribute('d', 'M1 2l3 4');
  expect(edit.utilities.copyElem(path, () => 'updated')).toHaveAttribute('d', 'M1,2L4,6');
  expect(convert).toHaveBeenCalledTimes(1);
  expect(remapPreparedPath(path, matrix, edit.math.transformPoint)).toBe(false);
  convert.mockRestore();
});

test.each(['M1 2L3', 'M1 2Q3 4 5 6', 'M1 2L1e3 4', 'M0 0L1000000 1', 'M0 0L2 2M4 4', 'M0 0C1 2 3 4 5', 'M1 1ZL2 2'])(
  'defers unsupported or incomplete %s without publishing any partial edits',
  async (d) => {
    const path = makePath(d);

    expect(await prepareFlatPath(path, () => true)).toBe(false);
    expect(path).toHaveAttribute('d', d);
  },
);

test('only normalizes plain, complete divider paths and falls back for transforms, metadata and arcs', async () => {
  const d = 'M0 0' + 'L2.000001 3.000002'.repeat(4000);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const plain = makePath(d);
  const fallback = jest.fn();
  const special = ['transform', 'data-textpath', 'data-vertex-corners'].map((name) => {
    const path = makePath(d);

    path.setAttribute(name, name === 'transform' ? 'rotate(90)' : '1');

    return path;
  });

  special.push(makePath(d + 'A1 2 0 1 1 3 4'));
  svg.append(plain, ...special);
  await prepareDividedPaths(svg.getElementsByTagName('path'), fallback, () => true, edit.math.transformPoint);
  expect(plain).toHaveAttribute('d', 'M0,0' + 'L2,3'.repeat(4000));
  expect(fallback.mock.calls.map(([p]) => p)).toEqual(special);
  expect(special[0]).toHaveAttribute('transform', 'rotate(90)');
  expect(special[0]).toHaveAttribute('d', d);
});

test('stops during a single large path when the original canvas goes away', async () => {
  const d = 'M1 0' + 'L2.000001 3.000002'.repeat(8000);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = makePath(d);
  const fallback = jest.fn();

  svg.appendChild(path);

  const now = jest.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValue(20);

  try {
    await prepareDividedPaths(svg.getElementsByTagName('path'), fallback, () => false, edit.math.transformPoint);
    expect(fallback).not.toHaveBeenCalled();
    expect(path).toHaveAttribute('d', d);
  } finally {
    now.mockRestore();
  }
});
