import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { SVGPathData } from 'svg-pathdata';

import currentFileManager from '@core/app/svgedit/currentFileManager';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { vertexList } from '@core/app/svgedit/vertexCorners/utils/geometry';
import { simplifyPathD } from '@core/helpers/path/simplifyPath';

import { buildPreview, type Matrix } from './geometry';
import { capturePath } from './session';
import SimplifyPreview from './SimplifyPreview';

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

const open = (source = wave, attributes: Record<string, string> = {}) => {
  document.body.innerHTML = `<svg id="svgcontent"><g class="layer"><path stroke="purple" d="${source}" transform="${transform}"/></g></svg>`;

  const element = document.querySelector<SVGPathElement>('#svgcontent path')!;

  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);

  element.getCTM = () => ({ a: 0, b: 1, c: -1, d: 0, e: 150, f: -50 }) as DOMMatrix;
  jest.mocked(selectionManager.getSelectedElements).mockReturnValue([element]);
  render(<SimplifyPreview onClose={close} session={capturePath(element)} />);

  return element;
};

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const drawing = () => document.querySelector<SVGSVGElement>('svg[role="img"]')!;
const result = () => drawing().querySelector('path:not([stroke-dasharray])')!.getAttribute('d')!;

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

test('mixed contours fit each straight run from the preceding curve endpoint and keep curves and arcs exact', () => {
  const head = 'M0 0C0.1234 5 10 5 10.1234 0';
  const lines = Array.from({ length: 180 }, (_, i) => `L${11 + i} 0`).join('') + 'L191.2345 0';
  const middle = 'Q194.1234 4.4567 210 0A4.9876 5.6789 30 0 1 220.1234 0';
  const tail = 'L225.6789 0Q230.1234 10.4567 240 0Z';
  const source = head + lines + middle + tail;
  const element = open(source);
  const isolated = buildPreview('M10.1234 0' + lines, identity, 'strong');

  if (typeof isolated === 'string') throw new Error(isolated);

  expect(isolated.after).toBeLessThan(isolated.before);
  choose('Strong');

  const candidate = result();

  expect(candidate).toBe(head + isolated.d.slice('M10.1234 0'.length) + middle + tail.replace('Z', 'L0 0Z'));
  expect(element).toHaveAttribute('d', source);
  click('Apply');
  expect(element).toHaveAttribute('d', candidate);
  undoManager.undo();
  expect(element).toHaveAttribute('d', source);
});

test('overlay, zoom and pan are private, Apply and history use the exact selected strength and pivot', () => {
  const element = open(wave, {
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
  expect(vertexList(result()).length).toBeGreaterThan(vertexList(standard).length);
  choose('Strong');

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

test('undo and redo pin a standalone rotation even without editable-corner metadata', () => {
  const element = open();
  const candidate = result();

  click('Apply');
  expect(undoManager.undo()).toBe(true);
  expect(element).toHaveAttribute('d', wave);
  expect(element).toHaveAttribute('transform', transform);
  expect(undoManager.redo()).toBe(true);
  expect(element).toHaveAttribute('d', candidate);
  expect(element).toHaveAttribute('transform', transform);
});

test.each(['Cancel', 'Escape', 'Close'])('%s keeps the original and does not dirty the document', (action) => {
  const element = open();

  choose('Strong');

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
  ['lock', (element: SVGPathElement) => element.parentElement!.classList.add('lock')],
  ['removal', (element: SVGPathElement) => element.remove()],
] as const)('rejects a stale %s', (_, change) => {
  const element = open();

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
] as const)('prevents no-op or unsupported edits %#', (d, message) => {
  open(d);
  expect(screen.getByText(message)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
});
