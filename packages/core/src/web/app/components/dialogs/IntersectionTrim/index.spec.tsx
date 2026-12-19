import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import { useStorageStore } from '@core/app/stores/storageStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { IntersectionTrim } from './IntersectionTrim';
import { applyTrim, captureTrim } from './session';

jest.mock('@core/app/actions/dialog-controller', () => ({}));
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => jest.fn());
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));
jest.mock('@core/app/svgedit/selector', () => ({
  getSelectorManager: () => ({ releaseSelector: jest.fn(), requestSelector: () => ({ show: jest.fn() }) }),
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ height: 200, width: 400, x: 0, y: 0 }) }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (name: string) => document.getElementById(name),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (element: Element) => {
    const title = element.closest('g.layer')?.id || element.getAttribute('data-original-layer');

    return title ? { elem: document.getElementById(title), title } : null;
  },
}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const el = (id: string) => document.getElementById(id) as unknown as SVGElement;
const close = jest.fn();
const call = jest.fn();
const source = 'M1100 950H1500';
const left = 'M1200 850v200';
const right = 'M1400 850V1050';

beforeAll(() => {
  // jsdom has no SVG transform list. Supply the single matrix used by the rotated line fixture.
  Object.assign(DOMMatrix.prototype, {
    preMultiplySelf(matrix: DOMMatrix) {
      Object.assign(this, matrix);
    },
    transformPoint({ x, y }: { x: number; y: number }) {
      return { x: this.a * x + this.c * y + this.e, y: this.b * x + this.d * y + this.f };
    },
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  undoManager.resetUndoStack();
  useStorageStore.getState().set('default-units', 'mm');
  window.svgedit.transformlist = { getTransformList: () => null, removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
  window.svgCanvas = {
    addCommandToHistory: jest.fn(),
    addSvgElementFromJson: ({ attr }: { attr: Record<string, unknown> }) => {
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      for (const [key, value] of Object.entries(attr)) group.setAttribute(key, String(value));

      return group;
    },
    call,
    getNextId: jest.fn().mockReturnValueOnce('temp').mockReturnValue('tail'),
    pushGroupProperties: () => null,
  };
  selectionManager.init(window.svgCanvas as ISVGCanvas, {} as ISVGEditor);
});

afterEach(() => {
  selectionManager.clearSelection();
});

const select = (target = '<path d="M1100 950H1500"') => {
  document.body.innerHTML =
    '<svg id="svgcontent"><g id="cut" class="layer" clip-path="url(#scene_mask)">' +
    '<path id="b" fill="none" stroke="red" d="' +
    left +
    '"/>' +
    target +
    ' id="a" fill="none" stroke="blue" stroke-width="3" stroke-linecap="round"/>' +
    '<path id="c" fill="none" stroke="red" d="' +
    right +
    '"/>' +
    '</g><g id="other" class="layer" /></svg>';
  selectionManager.multiSelect([el('c'), el('b'), el('a')]);

  return selectionManager.getSelectedElements()[0];
};

const preview = () => {
  const group = select();
  const markup = group.outerHTML;

  render(<IntersectionTrim onClose={close} session={captureTrim(group)!} />);

  return { group, markup };
};

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

test('shows the exact gap and both ends in a private SVG, Cancel keeps the group and history', () => {
  const { group, markup } = preview();
  const svg = screen.getByRole('img', { name: /20\.00 mm/ });

  expect(svg.querySelector('[stroke-dasharray]')).toHaveAttribute('d', 'M1200 950L1400 950');
  expect(Array.from(svg.querySelectorAll('circle')).map((c) => c.getAttribute('cx'))).toEqual(['1200', '1400']);
  expect(svg.querySelector('path')).toHaveAttribute(
    'd',
    expect.stringContaining('M1100 950L1200 950M1400 950L1500 950'),
  );
  click('Cancel');
  expect(close).toHaveBeenCalledTimes(1);
  expect(group.outerHTML).toBe(markup);
  expect(undoManager.getUndoStackSize()).toBe(0);
});

test('Escape closes the preview in inches without ungrouping', () => {
  useStorageStore.getState().set('default-units', 'inches');

  const { group, markup } = preview();

  expect(screen.getByText(/0\.7874 in/)).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', keyCode: 27 });
  expect(close).toHaveBeenCalledTimes(1);
  expect(group.outerHTML).toBe(markup);
});

test('only the target changes, both pieces preserve paint and stack position, one undo and redo', () => {
  preview();

  const ids = () => Array.from(el('cut').children, ({ id }) => id);
  const [a, b, c] = [el('a'), el('b'), el('c')];

  click('Apply');
  expect(close).toHaveBeenCalledTimes(1);
  expect(ids()).toEqual(['b', 'a', 'tail', 'c']);
  expect(a).toHaveAttribute('d', 'M1100 950L1200 950');
  expect(el('tail')).toHaveAttribute('d', 'M1400 950L1500 950');
  expect(call).toHaveBeenCalledWith('changed', [a, el('tail')]);
  for (const piece of [a, el('tail')]) {
    expect(piece).toHaveAttribute('stroke', 'blue');
    expect(piece).toHaveAttribute('stroke-width', '3');
    expect(piece).toHaveAttribute('stroke-linecap', 'round');
    expect(piece).not.toHaveAttribute('data-next-sibling');
  }
  expect(undoManager.getUndoStackSize()).toBe(1);
  expect(window.svgCanvas.addCommandToHistory).not.toHaveBeenCalled();

  const result = el('cut').outerHTML;

  undoManager.undo();
  expect(ids()).toEqual(['b', 'a', 'c']);
  expect(el('a')).toBe(a);
  expect(a).toHaveAttribute('d', source);
  undoManager.redo();
  expect(el('cut').outerHTML).toBe(result);
  expect(el('b')).toBe(b);
  expect(el('c')).toBe(c);
  expect(b).toHaveAttribute('d', left);
  expect(c).toHaveAttribute('d', right);
});

test('keeps a reversed native line in local coordinates with its original pivot across replay', () => {
  const group = select('<line y2="400" transform="rotate(90) translate(950 -1500)"');
  const line = el('a');
  const matrix = { a: 0, b: 1, c: -1, d: 0, e: 1500, f: 950 };

  Object.defineProperty(line, 'transform', { value: { baseVal: { getItem: () => ({ matrix }), numberOfItems: 1 } } });

  const session = captureTrim(group)!;

  expect(session.plan.removed).toEqual({ end: { x: 1200, y: 950 }, start: { x: 1400, y: 950 } });
  expect(applyTrim(session)).toBe(true);
  expect(line).toHaveAttribute('y2', '100');
  expect(el('tail')).toHaveAttribute('y1', '300');
  expect(el('tail')).toHaveAttribute('y2', '400');
  expect(el('tail').localName).toBe('line');
  undoManager.undo();
  expect(line).not.toHaveAttribute('x1');
  expect(line).toHaveAttribute('y2', '400');
  undoManager.redo();
  expect(line.getAttribute('transform')).toBe('rotate(90) translate(950 -1500)');
  expect(el('tail').getAttribute('transform')).toBe(line.getAttribute('transform'));
});

test.each([
  ['triangle', 'M1100 1050L1350 850', 'M1500 1050L1250 850'],
  ['overlap', 'M1200 950H1300', right],
  ['third line touches an endpoint', left, 'M1400 850L1200 1050'],
  ['common crossing', left, 'M1100 850L1300 1050'],
  ['almost coincident', left, 'M1200.00001 850V1050'],
  ['target endpoint', left, 'M1500 850V1050'],
  ['cutter endpoint', left, 'M1400 950V1050'],
  ['infinite line only', left, 'M1400 810V900'],
  ['degenerate', left, 'M1400 900v0'],
  ['multi-segment', left, 'M1400 850V950V1050'],
  ['closed', left, 'M1400 850V1050Z'],
  ['curve', left, 'M1400 850Q1400 950 1400 1050'],
  ['malformed', left, 'M1400 850V'],
])('rejects %s', (_, b, c) => {
  const group = select();

  el('b').setAttribute('d', b);
  el('c').setAttribute('d', c);
  expect(captureTrim(group)).toBeNull();
});

test.each([
  ['a', 'fill', 'red'],
  ['b', 'stroke-dasharray', '12 12'],
  ['c', 'style', 'stroke-dasharray: 10px 5px'],
  ['a', 'data-group-ids', 'A'],
  ['a', 'data-original-layer', 'other'],
  ['b', 'data-np', '1'],
  ['c', 'data-tabs', 'true'],
  ['a', 'mask', 'url(#x)'],
  ['cut', 'clip-path', 'url(#custom)'],
  ['cut', 'visibility', 'collapse'],
  ['a', 'style', 'visibility: collapse'],
  ['cut', 'display', 'none'],
  ['cut', 'data-lock', 'true'],
  ['temp', 'transform', 'rotate(5)'],
])('rejects %s with %s', (id, field, value) => {
  const group = select();

  el(id).setAttribute(field, value);
  expect(captureTrim(group)).toBeNull();
});

test.each([
  ['different geometry', () => el('c').setAttribute('d', 'M1380 850V1050')],
  ['another object with identical markup', () => el('a').replaceWith(el('a').cloneNode(true))],
  ['history change', () => undoManager.resetUndoStack()],
  ['layer setting change', () => el('cut').setAttribute('data-speed', '42')],
  ['layer stacking change', () => el('cut').append(document.createElementNS('http://www.w3.org/2000/svg', 'path'))],
  ['locked layer', () => el('cut').setAttribute('data-lock', 'true')],
  ['extra line', () => el('temp').append(el('c').cloneNode())],
  ['selection change', () => selectionManager.clearSelection()],
])('stale preview after %s cannot change the drawing', (_, change) => {
  preview();
  change();

  const before = el('svgcontent').outerHTML;

  click('Apply');
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  expect(el('svgcontent').outerHTML).toBe(before);
  expect(undoManager.getUndoStackSize()).toBe(0);
  expect(close).not.toHaveBeenCalled();
});

test('uses resolved coordinates for an absolute unit line with two crossings', () => {
  const group = select('<line x1="825pt" y1="950" x2="1125pt" y2="950"');

  Object.assign(el('a'), { x1: { baseVal: { value: 1100 } }, x2: { baseVal: { value: 1500 } } });
  expect(captureTrim(group)).not.toBeNull();
});

test.each(['0 0', '0px, 0px', '0%'])('keeps an all-zero dash pattern %s trimmable', (value) => {
  const group = select();

  el('a').setAttribute('stroke-dasharray', value);
  expect(captureTrim(group)).not.toBeNull();
  el('a').setAttribute('stroke-dasharray', '0px 5px');
  expect(captureTrim(group)).toBeNull();
});

test('accepts a solid RGB cutter whose blue channel is zero', () => {
  const group = select();

  el('c').setAttribute('stroke', 'rgb(255, 0, 0)');
  expect(captureTrim(group)).not.toBeNull();
});

test.each(['none', 'transparent', 'rgba(255, 0, 0, 0)', '#00330000', 'color(srgb 0.4 0.3 0.6 / 0)', 'url(#pattern)'])(
  'the selection highlight cannot make %s a solid cutter',
  (paint) => {
    const group = select();
    const highlight = document.createElement('style');

    highlight.textContent = '[data-tempgroup="true"] path { stroke: blue !important; }';
    document.body.append(highlight);
    el('c').setAttribute('stroke', paint);
    expect(getComputedStyle(el('c')).stroke).toBe('blue');
    expect(captureTrim(group)).toBeNull();
  },
);

test('preserves an unselected sibling even when its imported ID is not a CSS identifier', () => {
  const group = select();
  const sibling = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  sibling.id = '1:label';
  el('cut').append(sibling);
  el('a').setAttribute('data-next-sibling', sibling.id);
  expect(applyTrim(captureTrim(group)!)).toBe(true);
  expect(el('tail').nextSibling).toBe(sibling);
  undoManager.undo();
  expect(el('a').nextSibling).toBe(sibling);
});

test('tiny but distinct gaps keep separate markers and never read as zero length', () => {
  const group = select();

  el('c').setAttribute('d', 'M1200.02 850V1050');
  render(<IntersectionTrim onClose={close} session={captureTrim(group)!} />);

  const svg = screen.getByRole('img', { name: /< 0\.01 mm/ });
  const width = Number(svg.getAttribute('viewBox')!.split(' ')[2]);

  expect(width).toBeCloseTo(0.2);
});

test('keeps descriptive metadata and respects transparent paint and restored visibility', () => {
  const group = select();
  const line = el('a');

  line.setAttribute('visibility', 'hidden');
  line.setAttribute('style', 'visibility:visible;fill:transparent');
  line.innerHTML = '<title id="original">Score</title>';

  const session = captureTrim(group);

  expect(session).not.toBeNull();
  expect(applyTrim(session!)).toBe(true);
  expect(el('tail').textContent).toBe('Score');
  expect(document.querySelectorAll('#original')).toHaveLength(1);
});
