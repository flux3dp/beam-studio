import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SVGPathData } from 'svg-pathdata';

import currentFileManager from '@core/app/svgedit/currentFileManager';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { vertexList } from '@core/app/svgedit/vertexCorners/utils/geometry';
import { simplifyPathD } from '@core/helpers/path/simplifyPath';
import { trySimplifyPath } from '@core/helpers/swiftray-editor/client';

import { buildPreview, type Matrix } from './geometry';
import { capturePath } from './session';
import SimplifyPreview from './SimplifyPreview';

jest.mock('@core/helpers/swiftray-editor/client', () => ({ trySimplifyPath: jest.fn(async () => null) }));
jest.mock('@core/app/actions/dialog-controller', () => ({}));
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => jest.fn());
jest.mock('@core/app/svgedit/selection', () => ({ getSelectedElements: jest.fn(), selectOnly: jest.fn() }));
jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));

const identity: Matrix = [1, 0, 0, 1, 0, 0];
const wave = Array.from({ length: 120 }, (_, i) => {
  const y = 200 + 120 * Math.cos((i * Math.PI) / 60) + (i % 2 === 0 ? -0.35 : 0.35);

  return `${i ? 'L' : 'M'}${i * 6} ${y.toFixed(2)}`;
}).join('');
const transform = 'rotate(90 100 50)';
const changed = jest.fn();
const close = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  undoManager.resetUndoStack();
  window.svgCanvas = { call: changed };
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };

  // jsdom has no path metrics. The fixtures sent through the fitter are polylines.
  Object.defineProperty(SVGElement.prototype, 'getTotalLength', {
    configurable: true,
    value(this: SVGPathElement) {
      const points = vertexList(this.getAttribute('d')!);

      return points.reduce((length, p, i) => {
        if (i === 0) return length;

        return length + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
      }, 0);
    },
  });
});

const mount = (source = wave, attributes: Record<string, string> = {}) => {
  document.body.innerHTML = `<svg id="svgcontent"><g class="layer"><path stroke="purple" d="${source}" transform="${transform}"/></g></svg>`;

  const element = document.querySelector<SVGPathElement>('#svgcontent path')!;

  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);

  element.getCTM = () => ({ a: 0, b: 1, c: -1, d: 0, e: 150, f: -50 }) as DOMMatrix;
  jest.mocked(selectionManager.getSelectedElements).mockReturnValue([element]);

  const view = render(<SimplifyPreview onClose={close} session={capturePath(element)} />);

  return { element, view };
};

const settled = () => waitFor(() => expect(screen.getByRole('dialog').querySelector('[aria-busy="true"]')).toBeNull());
const open = async (...args: Parameters<typeof mount>) => {
  const { element } = mount(...args);

  await settled();

  return element;
};

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const drawing = () => document.querySelector<SVGSVGElement>('svg[role="img"]')!;
const result = () => drawing().querySelector('path:not([stroke-dasharray])')!.getAttribute('d')!;

test('the preview reads the visible inline path instead of stale attribute geometry', async () => {
  const element = await open();
  const visible = 'M0 0H400V100H0Z';

  element.setAttribute('style', 'stroke:red');

  // jsdom does not implement the CSS d property.
  const read = element.style.getPropertyValue.bind(element.style);
  const css = jest
    .spyOn(element.style, 'getPropertyValue')
    .mockImplementation((key) => (key === 'd' ? `path("${visible}")` : read(key)));

  try {
    expect(capturePath(element)?.source).toBe(visible);
    expect(element.getAttribute('d')).toBe(wave);
  } finally {
    css.mockRestore();
  }
});

test('standard uses the existing fit and the same anchor count as the node editor', () => {
  const normal = buildPreview(wave, identity, 'standard');
  const direct = simplifyPathD(wave, { angle: 0, cx: 0, cy: 0 });

  if (typeof normal === 'string') throw new Error(normal);

  expect(new SVGPathData(normal.d).commands).toEqual(new SVGPathData(direct).commands);
  expect(normal.before).toBe(120);
  expect(normal.after).toEqual(vertexList(direct).length);
  expect(normal.after).toBeLessThan(normal.before);
});

test('counts shorthand and repeated closing points correctly and preserves every contour and open endpoint', () => {
  const source = wave.replace('M0 ', 'M0.003 ').replace('L714 ', 'L714.003 ') + 'M5 0h5v4H5V0zM10 20c1 0 2 5 9 4';
  const preview = buildPreview(source, identity, 'strong');

  if (typeof preview === 'string') throw new Error(preview);

  expect(preview.before).toBe(126);
  expect(preview.after).toBeLessThan(preview.before);
  expect(vertexList(preview.d)).toHaveLength(preview.after);
  expect(preview.d).toMatch(/^M0\.003 /);
  expect(preview.d).toContain('714.003 ');
  expect(preview.d).toMatch(/M5 0L10 0L10 4L5 4L5 0ZM10 20C11 20 12 25 19 24$/);
});

test('the line fit after a cubic starts at its endpoint and never doubles back to the initial move', () => {
  const head = 'M0 0C0 5 10 5 10 0';
  const lines = 'L11 0L12 0L13 0L14 0L500 0';
  const preview = buildPreview(head + lines, identity, 'standard');

  if (typeof preview === 'string') throw new Error(preview);

  expect(preview.d).toBe(head + 'C11.33 0 12.67 0 14 0L500 0');
});

test('mixed contours fit each straight run from the preceding curve endpoint and keep curves and arcs exact', async () => {
  const head = 'M0 0C0.1234 5 10 5 10.1234 0';
  const lines = Array.from({ length: 180 }, (_, i) => `L${11 + i} 0`).join('') + 'L191.2345 0';
  const middle = 'Q194.1234 4.4567 210 0A4.9876 5.6789 30 0 1 220.1234 0';
  const tail = 'L225.6789 0Q230.1234 10.4567 240 0Z';
  const source = head + lines + middle + tail;
  const element = await open(source);
  const isolated = buildPreview('M10.1234 0' + lines, identity, 'strong');

  if (typeof isolated === 'string') throw new Error(isolated);

  expect(isolated.after).toBeLessThan(isolated.before);
  choose('Strong');
  await settled();

  const candidate = result();

  expect(candidate).toBe(head + isolated.d.slice('M10.1234 0'.length) + middle + tail.replace('Z', 'L0 0Z'));
  expect(element).toHaveAttribute('d', source);
  click('Apply');
  expect(element).toHaveAttribute('d', candidate);
  undoManager.undo();
  expect(element).toHaveAttribute('d', source);
});

test('overlay, zoom and pan are private, Apply and history use the exact selected strength and pivot', async () => {
  const element = await open(wave, {
    'data-nodeTypes': 'links',
    'data-segInfo': 'handles',
    'data-vertex-corners': 'editable',
  });
  const standard = result();
  const fitted = drawing().getAttribute('viewBox');

  expect(drawing().querySelector('g')).toHaveAttribute('transform', 'matrix(0 1 -1 0 150 -50)');
  expect(drawing().querySelectorAll('path')).toHaveLength(2);
  expect(screen.getByText(/converts editable corners/)).toBeInTheDocument();
  choose('Original');
  expect(drawing().querySelectorAll('path')).toHaveLength(1);
  expect(drawing().querySelector('path')).toHaveAttribute('d', wave);
  choose('Result');
  expect(drawing().querySelectorAll('path')).toHaveLength(1);
  expect(result()).toBe(standard);
  click('Zoom In');

  const zoomed = drawing().getAttribute('viewBox');

  expect(zoomed).not.toBe(fitted);
  fireEvent.keyDown(drawing(), { key: 'ArrowDown' });
  expect(drawing()).not.toHaveAttribute('viewBox', zoomed);
  click('Reset View');
  expect(drawing()).toHaveAttribute('viewBox', fitted);
  choose('Overlay');
  choose('Gentle');
  await settled();
  expect(vertexList(result()).length).toBeGreaterThan(vertexList(standard).length);
  choose('Strong');
  await settled();

  const candidate = result();
  const count = vertexList(candidate).length;

  expect(count).toBeLessThan(vertexList(standard).length);
  expect(screen.getByRole('status')).toHaveTextContent(`Nodes 120 → ${count}`);
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(element).toHaveAttribute('d', wave);
  expect(element).toHaveAttribute('data-vertex-corners', 'editable');
  click('Apply');
  expect(close).toHaveBeenCalledTimes(1);
  expect(changed).toHaveBeenCalledWith('changed', [element]);
  expect(undoManager.getUndoStackSize()).toBe(1);
  expect(currentFileManager.setHasUnsavedChanges).toHaveBeenCalledWith(true);
  expect(document.querySelectorAll('#svgcontent path')).toHaveLength(1);
  expect(element).toHaveAttribute('d', candidate);
  expect(element).toHaveAttribute('transform', transform);
  expect(element).toHaveAttribute('stroke', 'purple');
  expect(element).not.toHaveAttribute('data-vertex-corners');
  expect(element).not.toHaveAttribute('data-nodeTypes');
  expect(element).not.toHaveAttribute('data-segInfo');
  undoManager.undo();
  expect(element).toHaveAttribute('d', wave);
  expect(element).toHaveAttribute('data-vertex-corners', 'editable');
  expect(element).toHaveAttribute('data-nodeTypes', 'links');
  expect(element).toHaveAttribute('data-segInfo', 'handles');
  expect(element).toHaveAttribute('transform', transform);
  undoManager.redo();
  expect(element).toHaveAttribute('d', candidate);
  expect(element).toHaveAttribute('transform', transform);
});

test('undo and redo pin a standalone rotation even without editable-corner metadata', async () => {
  const element = await open();
  const candidate = result();

  click('Apply');
  expect(undoManager.undo()).toBe(true);
  expect(element).toHaveAttribute('d', wave);
  expect(element).toHaveAttribute('transform', transform);
  expect(undoManager.redo()).toBe(true);
  expect(element).toHaveAttribute('d', candidate);
  expect(element).toHaveAttribute('transform', transform);
});

test.each(['Cancel', 'Escape', 'Close'])('%s keeps the original and does not dirty the document', async (action) => {
  const element = await open();

  choose('Strong');
  await settled();

  if (action === 'Escape') fireEvent.keyDown(screen.getByRole('dialog'), { key: action, keyCode: 27 });
  else click(action);

  expect(close).toHaveBeenCalledTimes(1);
  expect(element).toHaveAttribute('d', wave);
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(currentFileManager.setHasUnsavedChanges).not.toHaveBeenCalled();
});

test.each([
  ['selection', () => jest.mocked(selectionManager.getSelectedElements).mockReturnValue([])],
  ['geometry', (element: SVGPathElement) => element.setAttribute('d', 'M1 2L3 4')],
  ['transform', (element: SVGPathElement) => element.removeAttribute('transform')],
  [
    'ancestor',
    (element: SVGPathElement) => {
      element.getCTM = () => null;
    },
  ],
  ['document', () => undoManager.resetUndoStack()],
  ['hidden layer', (element: SVGPathElement) => element.parentElement!.setAttribute('display', 'none')],
  ['lock', (element: SVGPathElement) => element.parentElement!.classList.add('lock')],
  ['removal', (element: SVGPathElement) => element.remove()],
] as const)('rejects a stale %s', async (_, change) => {
  const element = await open();

  change(element);

  const current = element.outerHTML;

  click('Apply');
  expect(screen.getByText(/drawing or selection changed/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  expect(element.outerHTML).toBe(current);
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(changed).not.toHaveBeenCalled();
});

test.each([
  ['M0 0H5', /No nodes were removed/],
  ['M0 0L', /cannot be previewed/],
  ['M0 0' + 'l1 0'.repeat(12000), /too large/],
] as const)('prevents no-op or unsupported edits %#', async (d, message) => {
  await open(d);
  expect(screen.getByText(message)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
});

test('fits beyond the old limits in the worker and commits the exact returned geometry', async () => {
  const d = 'M0 0' + 'l1 0'.repeat(125000);
  const reduced = {
    after: 2,
    before: 125001,
    box: { height: 10, width: 125010, x: -5, y: -5 },
    d: 'M0 0L125000 0',
  };

  jest.mocked(trySimplifyPath).mockResolvedValueOnce(reduced);

  const element = await open(d);

  expect(trySimplifyPath).toHaveBeenCalledWith(d, [0, 1, -1, 0, 150, -50], 1, expect.any(AbortSignal));
  expect(result()).toBe(reduced.d);
  expect(element).toHaveAttribute('d', d);
  click('Apply');
  expect(element).toHaveAttribute('d', reduced.d);
  undoManager.undo();
  expect(element).toHaveAttribute('d', d);
});

test('changing strength aborts stale work, disables Apply immediately and keeps the current zoom', async () => {
  const element = await open();
  const slow = Promise.withResolvers<null>();
  const fast = Promise.withResolvers<null>();

  jest.mocked(trySimplifyPath).mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise);
  click('Zoom In');

  const zoomed = drawing().getAttribute('viewBox');

  choose('Gentle');
  expect(trySimplifyPath).toHaveBeenLastCalledWith(wave, expect.any(Array), 0.5, expect.any(AbortSignal));
  expect(drawing()).toHaveAttribute('viewBox', zoomed);
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  choose('Strong');
  expect(jest.mocked(trySimplifyPath).mock.calls[1][3]?.aborted).toBe(true);
  expect(trySimplifyPath).toHaveBeenLastCalledWith(wave, expect.any(Array), 3, expect.any(AbortSignal));
  await act(async () => fast.resolve(null));

  const latest = result();

  await act(async () => slow.resolve(null));
  expect(result()).toBe(latest);
  click('Apply');
  expect(element).toHaveAttribute('d', latest);
});

test('returning to a completed strength reuses its exact path and cancels a pending fit', async () => {
  await open();

  const standard = result();
  const slow = Promise.withResolvers<null>();

  jest.mocked(trySimplifyPath).mockReturnValueOnce(slow.promise);
  choose('Strong');
  choose('Standard');
  expect(jest.mocked(trySimplifyPath).mock.calls[1][3]?.aborted).toBe(true);
  expect(screen.getByRole('button', { name: 'Apply' })).toBeEnabled();
  expect(trySimplifyPath).toHaveBeenCalledTimes(2);
  await act(async () => slow.resolve(null));
  expect(result()).toBe(standard);
});

test('can return to a successful strength after a later worker rejects the path', async () => {
  const element = await open();
  const standard = result();

  jest.mocked(trySimplifyPath).mockResolvedValueOnce('too_large');
  choose('Strong');
  await settled();
  expect(screen.getByText(/too large/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  choose('Standard');
  expect(result()).toBe(standard);
  expect(trySimplifyPath).toHaveBeenCalledTimes(2);
  click('Apply');
  expect(element).toHaveAttribute('d', standard);
});

test('closing before a reply aborts the job without touching the document or history', async () => {
  const slow = Promise.withResolvers<null>();

  jest.mocked(trySimplifyPath).mockReturnValueOnce(slow.promise);

  const { element, view } = mount();

  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  click('Cancel');
  view.unmount();
  expect(jest.mocked(trySimplifyPath).mock.calls[0][3]?.aborted).toBe(true);
  await act(async () => slow.resolve(null));
  expect(element).toHaveAttribute('d', wave);
  expect(undoManager.getUndoStackSize()).toBe(0);
});

test('does not retry a worker-rejected input on the main thread', async () => {
  jest.mocked(trySimplifyPath).mockResolvedValueOnce('unavailable');
  await open();
  expect(screen.getByText(/cannot be previewed/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
});
