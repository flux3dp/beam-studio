import { renameObject } from '@core/app/components/ObjectList/commands';
import { editDashes } from '@core/app/svgedit/dashes/edit';
import { dashedJobScene } from '@core/app/svgedit/dashes/jobScene';
import { dashArray } from '@core/app/svgedit/dashes/pattern';
import undoManager from '@core/app/svgedit/history/undoManager';
import getClipperLib from '@core/helpers/clipper/getClipperLib';

jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));

import { applyCorners } from './apply';
import { cornerAttribute, cornerSelection, readCorners, remapCorners, setCorners } from './model';
import { vertexList } from './utils/geometry';

function scene(content: string) {
  return new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`, 'image/svg+xml')
    .documentElement;
}

function apply(elem: Element, update: Parameters<typeof setCorners>[2], selected?: number[]) {
  const { indices, model } = cornerSelection(elem, selected)!;

  return applyCorners(elem, setCorners(model, indices, update, 10))!;
}

beforeEach(() => {
  jest.clearAllMocks();
  window.svgedit.transformlist = { getTransformList: () => null, removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
});

test.each(['rename', 'dash'])('undo and redo of %s keep a rotated chamfer in place', (action) => {
  window.svgedit.transformlist.getTransformList = () => ({ numberOfItems: 1 });
  window.svgedit.utilities.getRotationAngleFromTransformList = () => 90;

  const transform = 'rotate(90 100, 50)';
  const root = scene(`<path d="M0 0L100 100L200 0" transform="${transform}"/>`);
  const { path } = apply(root.firstElementChild!, { size: 20 * Math.SQRT2, style: 'chamfer' });

  // Chamfering trims the tip from y=100 to y=80, shifting the bbox center away from the pivot.
  path.getBBox = () => ({ height: 80, width: 200, x: 0, y: 0 }) as DOMRect;

  const before = path.outerHTML;
  const rename = () => {
    expect(renameObject(path, 'Front')).toBe(true);

    return jest.mocked(undoManager.addCommandToHistory).mock.calls[0][0];
  };
  const command = action === 'rename' ? rename() : editDashes([path], () => ({ [dashArray]: '20 10' }));
  const after = path.outerHTML;

  expect(after).not.toBe(before);
  command.unapply();
  expect(path.outerHTML).toBe(before);
  command.apply();
  expect(path.outerHTML).toBe(after);
});

test('first polygon edit is one reversible replacement, preserving styling, id and stack order', () => {
  const root = scene(
    '<g><polygon id="p" points="1 2, 20 2,20 30" sides="3" stroke="red" fill-rule="evenodd" transform="rotate(30 1 2)" /><circle/></g>',
  );
  const polygon = root.querySelector('polygon')!;
  const { command, path } = apply(polygon, { size: 2 });

  expect(path.id).toBe('p');
  expect(path.getAttribute('stroke')).toBe('red');
  expect(path.getAttribute('fill-rule')).toBe('evenodd');
  expect(path.nextElementSibling?.tagName).toBe('circle');
  expect(path.getAttribute('transform')).toBe(polygon.getAttribute('transform'));

  const rounded = path.outerHTML;

  command!.unapply();
  expect(root.querySelector('#p')).toBe(polygon);
  expect(polygon.getAttribute('sides')).toBe('3');
  command!.apply();
  expect(root.querySelector('#p')?.outerHTML).toBe(rounded);
  expect(apply(path, { size: 2 }).command).toBeNull();
});

test('selected edits, removal and history address the sharp vertices without drift', () => {
  const d = 'M10.123456789 0L40 0L40 40L0 40Z';
  const path = scene(`<path d="${d}"/>`).firstElementChild!;

  apply(path, { size: 7 }, [0, 2]);

  const rounded = path.getAttribute('d');
  const { command } = apply(path, { style: 'chamfer' }, [2]);

  expect(readCorners(path)?.corners).toEqual({ 0: { size: 7, style: 'round' }, 2: { size: 7, style: 'chamfer' } });
  command!.unapply();
  expect(path.getAttribute('d')).toBe(rounded);
  command!.apply();
  apply(path, { size: 0 });
  expect(path.getAttribute('d')).toBe(d);
  expect(path.hasAttribute(cornerAttribute)).toBe(false);
});

test('XML round-trip and copy followed by a nonuniform transform retain independent parameters', () => {
  const path = scene('<polyline points="0,0 40,0 40,30"/>').firstElementChild!;
  const original = apply(path, { size: 3 }).path;
  const copy = scene(new XMLSerializer().serializeToString(original)).firstElementChild!;

  window.svgedit.getReverseNS = () => ({});
  window.svgedit.browser = { isGecko: () => false };
  window.svgedit.utilities.getHref = () => null;
  window.svgedit.utilities.getUrlFromAttr = () => null;
  require('../../../../../public/js/lib/svgeditor/sanitize.js');
  window.svgedit.sanitize.sanitizeSvg(copy);
  expect(readCorners(copy)).toEqual(readCorners(original));
  expect(remapCorners(copy, { a: -2, b: 0, c: 0, d: 3, e: 100, f: 5 } as DOMMatrix)).toBe(true);
  expect(vertexList(readCorners(copy)!.source)).toEqual([
    { eligible: false, x: 100, y: 5 },
    { eligible: true, x: 20, y: 5 },
    { eligible: false, x: 20, y: 95 },
  ]);
  expect(readCorners(copy)!.corners[1].size).toBe(3);
  apply(copy, { size: 0 });
  expect(readCorners(original)?.corners[1].size).toBe(3);
});

test('a job segments the finished fillet. Clipper samples the same arc for offset and simplify', async () => {
  const root = scene('<path d="M0 0L40 0L40 40" fill="none"/>');
  const path = root.firstElementChild!;

  apply(path, { size: 10 });
  path.setAttribute(dashArray, '10 5');

  const cut = (await dashedJobScene(root)).firstElementChild!;

  expect(cut.getAttribute('d')).toContain('C');
  expect(cut.hasAttribute(cornerAttribute)).toBe(false);
  expect(readCorners(path)?.corners[1].size).toBe(10);

  const rotation = { angle: 0, cx: 0, cy: 0 };
  const clipper = getClipperLib();
  const [points] = clipper.dPathToPointPathsAndScale(path.getAttribute('d'), rotation, 1);

  expect(points.some(({ X, Y }) => X > 30 && X < 40 && Y > 0 && Y < 10)).toBe(true);
  expect(clipper.dPathToLineSegments(path.getAttribute('d'), rotation).some(({ type }) => type === 'C')).toBe(true);
});

test('invalid or stale metadata falls back to visible geometry and exclusions have no controls', () => {
  const path = scene('<path d="M0 0H20V10"/>').firstElementChild!;

  apply(path, { size: 2 });
  path.setAttribute('d', 'M0 0L1 0L1 1Z');
  expect(readCorners(path)).toBeNull();
  expect(cornerSelection(path)?.model.source).toBe(path.getAttribute('d'));
  path.setAttribute(cornerAttribute, '{');
  expect(readCorners(path)).toBeNull();
  path.setAttribute('data-np', '1');
  expect(cornerSelection(path)).toBeNull();
  expect(cornerSelection(scene('<polyline points="invalid"/>').firstElementChild!)).toBeNull();
});

test('the first corner edit retains the imported polygon name and description through replay', () => {
  const root = scene('<polygon points="0,0 100,0 0,100"><title>Door</title><desc>Front panel</desc></polygon>');
  const polygon = root.firstElementChild!;
  const { command, path } = apply(polygon, { size: 2 });

  expect(path.querySelector('title')?.textContent).toBe('Door');
  expect(path.querySelector('desc')?.textContent).toBe('Front panel');
  command!.unapply();
  expect(polygon.querySelector('title')?.textContent).toBe('Door');
  command!.apply();
  expect(root.firstElementChild!.querySelector('title')?.textContent).toBe('Door');
});

test('constructs a physical fillet after absorbing a scale and restores the source on undo', () => {
  const path = scene('<path d="M500 700H1100V1100H500Z" transform="scale(1.5)"/>').firstElementChild!;
  const matrix = { a: 1.5, b: 0, c: 0, d: 1.5, e: 0, f: 0 };

  Object.assign(path, { transform: { baseVal: { getItem: () => ({ matrix, type: 3 }), numberOfItems: 1 } } });
  Object.assign(window.svgedit, { math: { transformListToTransform: () => ({ matrix }) } });

  const result = apply(path, { size: 50 });
  const after = path.getAttribute('d');

  expect(after).toMatch(/^M800 1050/);
  expect(path.hasAttribute('transform')).toBe(false);
  result.command!.unapply();
  expect(path.getAttribute('transform')).toBe('scale(1.5)');
  expect(path.getAttribute('d')).toBe('M500 700H1100V1100H500Z');
  result.command!.apply();
  expect(path.getAttribute('d')).toBe(after);
  expect(path.hasAttribute('transform')).toBe(false);
});
